package routes

// More for the admin dashboard: daily history for charts, an audit log of admin actions, a user
// directory, system health and feature switches.
//
// Privacy: Cloud stores client accounts under hashed ids on purpose, so the user directory only
// lists people whose Discord id is already known in plain form: badge holders, website sign-ins
// (store and admin), store authors, custom badge holders and bans.

import (
	"context"
	"encoding/json"
	"os"
	"runtime"
	"sort"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/gofiber/fiber/v2"

	g "github.com/ballisticok/rustcord-cloud/globals"
)

const (
	historyKey   = "admin:history"
	auditKey     = "admin:audit"
	directoryKey = "admin:directory"
	flagsKey     = "admin:flags"
	historyDays  = 120
	auditLength  = 500
)

var startedAt = time.Now()

// #region feature switches

// Zero values mean "on", so a missing document changes nothing
type featureFlags struct {
	PauseSubmissions bool   `json:"pauseSubmissions"`
	PauseBadges      bool   `json:"pauseBadges"`
	PauseStats       bool   `json:"pauseStats"`
	PauseNote        string `json:"pauseNote"`
}

var (
	flagsCache     featureFlags
	flagsCacheTime time.Time
	flagsLock      sync.Mutex
)

func getFlags(ctx context.Context) featureFlags {
	flagsLock.Lock()
	defer flagsLock.Unlock()
	if time.Since(flagsCacheTime) > 30*time.Second {
		f := featureFlags{}
		loadDoc(ctx, flagsKey, &f)
		flagsCache, flagsCacheTime = f, time.Now()
	}
	return flagsCache
}

func pausedMessage(f featureFlags, what string) fiber.Map {
	msg := what + " is paused for now. Try again later."
	if f.PauseNote != "" {
		msg = what + " is paused: " + f.PauseNote
	}
	return fiber.Map{"error": msg}
}

// SubmissionsPaused etc. are checked by the store, badges and stats routes
func SubmissionsPaused(c *fiber.Ctx) error {
	if f := getFlags(c.Context()); f.PauseSubmissions {
		return c.Status(503).JSON(pausedMessage(f, "Submitting to the store"))
	}
	return c.Next()
}

func BadgesPaused(c *fiber.Ctx) error {
	if f := getFlags(c.Context()); f.PauseBadges && c.Method() == fiber.MethodPut {
		return c.Status(503).JSON(pausedMessage(f, "Getting a badge"))
	}
	return c.Next()
}

func StatsPaused(c *fiber.Ctx) error {
	if getFlags(c.Context()).PauseStats && c.Method() == fiber.MethodPost {
		return c.SendStatus(204)
	}
	return c.Next()
}

// GET /v1/admin/flags
func GETAdminFlags(c *fiber.Ctx) error {
	f := featureFlags{}
	loadDoc(c.Context(), flagsKey, &f)
	return c.JSON(f)
}

// PUT /v1/admin/flags
func PUTAdminFlags(c *fiber.Ctx) error {
	var f featureFlags
	if err := json.Unmarshal(c.Body(), &f); err != nil {
		return c.Status(400).JSON(fiber.Map{"error": "Invalid switches"})
	}
	f.PauseNote = clip(strings.TrimSpace(f.PauseNote), 200)
	saveDoc(c.Context(), flagsKey, f)
	flagsLock.Lock()
	flagsCacheTime = time.Time{}
	flagsLock.Unlock()
	return c.JSON(f)
}

// #endregion

// #region audit log

type auditEntry struct {
	At     int64  `json:"at"`
	By     string `json:"by"`
	Method string `json:"method"`
	Path   string `json:"path"`
	Status int    `json:"status"`
	Detail string `json:"detail,omitempty"`
}

// AdminAudit records every change made through the admin routes
func AdminAudit(c *fiber.Ctx) error {
	err := c.Next()
	if c.Method() == fiber.MethodGet || c.Method() == fiber.MethodOptions {
		return err
	}
	by := ""
	if u := currentStoreUser(c); u != nil {
		by = u.Name
	}
	detail := ""
	if body := c.Body(); len(body) > 0 && len(body) < 600 && c.Method() != fiber.MethodPut {
		detail = string(body)
	}
	raw, _ := json.Marshal(auditEntry{
		At:     time.Now().UnixMilli(),
		By:     by,
		Method: c.Method(),
		Path:   c.Path(),
		Status: c.Response().StatusCode(),
		Detail: detail,
	})
	ctx := context.Background()
	g.RDB.LPush(ctx, auditKey, raw)
	g.RDB.LTrim(ctx, auditKey, 0, auditLength-1)
	return err
}

// GET /v1/admin/audit
func GETAdminAudit(c *fiber.Ctx) error {
	raw, err := g.RDB.LRange(c.Context(), auditKey, 0, auditLength-1).Result()
	if err != nil {
		panic(err)
	}
	out := make([]auditEntry, 0, len(raw))
	for _, r := range raw {
		var e auditEntry
		if json.Unmarshal([]byte(r), &e) == nil {
			out = append(out, e)
		}
	}
	return c.JSON(out)
}

// #endregion

// #region user directory

type directoryEntry struct {
	Name     string `json:"name"`
	Avatar   string `json:"avatar"`
	LastSeen int64  `json:"lastSeen"`
}

// rememberUser is called on every website sign-in
func rememberUser(ctx context.Context, u storeUser) {
	raw, _ := json.Marshal(directoryEntry{Name: u.Name, Avatar: u.Avatar, LastSeen: time.Now().UnixMilli()})
	g.RDB.HSet(ctx, directoryKey, u.Id, raw)
}

// GET /v1/admin/users lists every user Cloud knows by id
func GETAdminUsers(c *fiber.Ctx) error {
	ctx := c.Context()
	type row struct {
		Id           string   `json:"id"`
		Name         string   `json:"name,omitempty"`
		Avatar       string   `json:"avatar,omitempty"`
		LastSeen     int64    `json:"lastSeen,omitempty"`
		Badge        string   `json:"badge,omitempty"`
		Banned       bool     `json:"banned"`
		BanReason    string   `json:"banReason,omitempty"`
		StoreItems   int      `json:"storeItems"`
		CustomBadges []string `json:"customBadges"`
		Owner        bool     `json:"owner"`
	}
	rows := map[string]*row{}
	get := func(id string) *row {
		if r, ok := rows[id]; ok {
			return r
		}
		r := &row{Id: id, CustomBadges: []string{}, Owner: id == storeOwnerId}
		rows[id] = r
		return r
	}

	dir, _ := g.RDB.HGetAll(ctx, directoryKey).Result()
	for id, raw := range dir {
		var d directoryEntry
		json.Unmarshal([]byte(raw), &d)
		r := get(id)
		r.Name, r.Avatar, r.LastSeen = d.Name, d.Avatar, d.LastSeen
	}
	badges, _ := g.RDB.HGetAll(ctx, badgesKey).Result()
	for id, kind := range badges {
		get(id).Badge = kind
	}
	bans, _ := g.RDB.HGetAll(ctx, bansKey).Result()
	for id, raw := range bans {
		var b banEntry
		json.Unmarshal([]byte(raw), &b)
		r := get(id)
		r.Banned, r.BanReason = true, b.Reason
	}
	items, _ := allStoreItems(c)
	for _, item := range items {
		r := get(item.Author.Id)
		r.StoreItems++
		if r.Name == "" {
			r.Name, r.Avatar = item.Author.Name, item.Author.Avatar
		}
	}
	for _, b := range getCustomBadges(ctx) {
		for _, u := range b.Users {
			r := get(u)
			r.CustomBadges = append(r.CustomBadges, b.Label)
		}
	}
	if storeOwnerId != "" {
		get(storeOwnerId)
	}

	out := make([]*row, 0, len(rows))
	for _, r := range rows {
		out = append(out, r)
	}
	sort.Slice(out, func(a, b int) bool {
		if out[a].LastSeen != out[b].LastSeen {
			return out[a].LastSeen > out[b].LastSeen
		}
		return out[a].Id < out[b].Id
	})
	return c.JSON(out)
}

// #endregion

// #region history

type historyPoint struct {
	Date          string `json:"date"`
	Installs      int    `json:"installs"`
	CloudAccounts int64  `json:"cloudAccounts"`
	Badges        int64  `json:"badges"`
	StoreLive     int    `json:"storeLive"`
	StorePending  int    `json:"storePending"`
	StoreInstalls int64  `json:"storeInstalls"`
	Bans          int64  `json:"bans"`
}

func snapshot(ctx context.Context) historyPoint {
	p := historyPoint{Date: time.Now().UTC().Format("2006-01-02")}

	stats, _ := g.RDB.HGetAll(ctx, statsKey).Result()
	cutoff := time.Now().Add(-statsWindow).UnixMilli()
	for _, raw := range stats {
		var e statsEntry
		if json.Unmarshal([]byte(raw), &e) == nil && e.Seen >= cutoff {
			p.Installs++
		}
	}
	p.CloudAccounts = countKeys(ctx, "secrets:*")
	p.Badges, _ = g.RDB.HLen(ctx, badgesKey).Result()
	p.Bans, _ = g.RDB.HLen(ctx, bansKey).Result()

	all, _ := g.RDB.HGetAll(ctx, storeItemsKey).Result()
	for _, raw := range all {
		var item storeItem
		if json.Unmarshal([]byte(raw), &item) != nil {
			continue
		}
		if item.Live != nil {
			p.StoreLive++
		}
		if item.Pending != nil {
			p.StorePending++
		}
	}
	installs, _ := g.RDB.HGetAll(ctx, storeInstallsKey).Result()
	for _, n := range installs {
		v, _ := strconv.ParseInt(n, 10, 64)
		p.StoreInstalls += v
	}
	return p
}

func recordHistory() {
	ctx := context.Background()
	p := snapshot(ctx)
	raw, _ := json.Marshal(p)
	g.RDB.HSet(ctx, historyKey, p.Date, raw)

	// Drop days past the window
	dates, _ := g.RDB.HKeys(ctx, historyKey).Result()
	cutoff := time.Now().UTC().AddDate(0, 0, -historyDays).Format("2006-01-02")
	for _, d := range dates {
		if d < cutoff {
			g.RDB.HDel(ctx, historyKey, d)
		}
	}
}

// StartHistory records today's numbers now and then every hour (the last one each day sticks)
func StartHistory() {
	go func() {
		defer func() { recover() }()
		recordHistory()
		for range time.Tick(time.Hour) {
			func() {
				defer func() { recover() }()
				recordHistory()
			}()
		}
	}()
}

// GET /v1/admin/history
func GETAdminHistory(c *fiber.Ctx) error {
	all, err := g.RDB.HGetAll(c.Context(), historyKey).Result()
	if err != nil {
		panic(err)
	}
	out := make([]historyPoint, 0, len(all))
	for _, raw := range all {
		var p historyPoint
		if json.Unmarshal([]byte(raw), &p) == nil {
			out = append(out, p)
		}
	}
	// Always include a live point for today
	today := snapshot(c.Context())
	found := false
	for i := range out {
		if out[i].Date == today.Date {
			out[i], found = today, true
		}
	}
	if !found {
		out = append(out, today)
	}
	sort.Slice(out, func(a, b int) bool { return out[a].Date < out[b].Date })
	return c.JSON(out)
}

// #endregion

// #region system

var (
	discordInfoCache     fiber.Map
	discordInfoCacheTime time.Time
	discordInfoLock      sync.Mutex
)

func discordInfo() fiber.Map {
	discordInfoLock.Lock()
	defer discordInfoLock.Unlock()
	if discordInfoCache != nil && time.Since(discordInfoCacheTime) < 5*time.Minute {
		return discordInfoCache
	}
	info := fiber.Map{"configured": storeBotToken != ""}
	if storeBotToken != "" {
		var me struct {
			Id       string `json:"id"`
			Username string `json:"username"`
			Avatar   string `json:"avatar"`
		}
		if err := discordAPI("GET", "/users/@me", nil, &me); err == nil && me.Id != "" {
			info["bot"] = fiber.Map{"id": me.Id, "name": me.Username, "avatar": me.Avatar}
			info["online"] = true
		} else {
			info["online"] = false
			if err != nil {
				info["error"] = err.Error()
			}
		}
		if guildId := os.Getenv("ADMIN_GUILD_ID"); guildId != "" {
			var guild struct {
				Name     string `json:"name"`
				Icon     string `json:"icon"`
				Members  int    `json:"approximate_member_count"`
				Presence int    `json:"approximate_presence_count"`
				Boosts   int    `json:"premium_subscription_count"`
			}
			if discordAPI("GET", "/guilds/"+guildId+"?with_counts=true", nil, &guild) == nil && guild.Name != "" {
				info["guild"] = fiber.Map{"id": guildId, "name": guild.Name, "icon": guild.Icon, "members": guild.Members, "online": guild.Presence, "boosts": guild.Boosts}
			}
		}
	}
	discordInfoCache, discordInfoCacheTime = info, time.Now()
	return info
}

// redisInfo picks a few fields out of INFO
func redisInfo(ctx context.Context) fiber.Map {
	out := fiber.Map{}
	raw, err := g.RDB.Info(ctx, "server", "memory", "clients", "stats").Result()
	if err != nil {
		out["error"] = err.Error()
		return out
	}
	want := map[string]bool{
		"redis_version": true, "uptime_in_seconds": true, "used_memory_human": true, "used_memory_peak_human": true,
		"connected_clients": true, "total_commands_processed": true, "keyspace_hits": true, "keyspace_misses": true,
	}
	for _, line := range strings.Split(raw, "\n") {
		k, v, ok := strings.Cut(strings.TrimSpace(line), ":")
		if ok && want[k] {
			out[k] = v
		}
	}
	out["keys"], _ = g.RDB.DBSize(ctx).Result()
	return out
}

// GET /v1/admin/system
func GETAdminSystem(c *fiber.Ctx) error {
	ctx := c.Context()
	var mem runtime.MemStats
	runtime.ReadMemStats(&mem)

	sessions := countKeys(ctx, "store:session:*")
	data := fiber.Map{
		"settings": countKeys(ctx, "settings:*"),
		"accounts": countKeys(ctx, "secrets:*"),
		"sessions": sessions,
	}
	for _, kind := range BlobKinds {
		data[kind] = countKeys(ctx, kind+":*")
	}

	return c.JSON(fiber.Map{
		"cloud": fiber.Map{
			"uptime":     int64(time.Since(startedAt).Seconds()),
			"started":    startedAt.UnixMilli(),
			"go":         runtime.Version(),
			"goroutines": runtime.NumGoroutine(),
			"memory":     mem.Alloc,
			"sys":        mem.Sys,
			"commit":     os.Getenv("GIT_COMMIT"),
		},
		"redis":   redisInfo(ctx),
		"data":    data,
		"discord": discordInfo(),
		"config": fiber.Map{
			"signing":       storeSigningKey != nil,
			"oauth":         g.DISCORD_CLIENT_ID != "",
			"allowList":     g.ALLOWED_USERS != nil,
			"reviewChannel": storeReviewChan != "",
			"channels":      keys(adminChannels),
			"pings":         keys(adminPings),
			"siteUrl":       storeSiteUrl,
			"storeRedirect": storeRedirectUri,
			"sizeLimit":     g.SIZE_LIMIT,
		},
	})
}

// #endregion
