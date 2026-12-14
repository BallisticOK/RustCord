package routes

// The owner's admin panel (rustcord.site/admin): overview numbers, user lookup and bans, custom
// badges, announcements shown inside RustCord, remote kill switches for broken plugins, and posting
// to the Discord server. Every /v1/admin route needs a store session from the owner's account.

import (
	"context"
	"encoding/json"
	"fmt"
	"os"
	"regexp"
	"strings"
	"sync"
	"time"

	"github.com/gofiber/fiber/v2"
	"github.com/redis/go-redis/v9"

	g "github.com/ballisticok/rustcord-cloud/globals"
	"github.com/ballisticok/rustcord-cloud/util"
)

const (
	bansKey       = "admin:bans"
	noticesKey    = "admin:notices"
	killSwitchKey = "admin:killswitch"
	customBadges  = "admin:badges"
)

var (
	snowflakeRe = regexp.MustCompile(`^\d{15,21}$`)
	adminIdRe   = regexp.MustCompile(`^[a-z0-9-]{1,40}$`)
	pluginRe    = regexp.MustCompile(`^[A-Za-z0-9_.\- ]{1,64}$`)
)

// "name:id,name:id" lists from the environment, e.g. ADMIN_DISCORD_CHANNELS=announcements:123,updates:456
func envPairs(key string) map[string]string {
	out := map[string]string{}
	for _, part := range strings.Split(os.Getenv(key), ",") {
		name, id, ok := strings.Cut(strings.TrimSpace(part), ":")
		if ok && snowflakeRe.MatchString(id) {
			out[name] = id
		}
	}
	return out
}

var (
	adminChannels = envPairs("ADMIN_DISCORD_CHANNELS")
	adminPings    = envPairs("ADMIN_PING_ROLES")
)

// #region bans

type banEntry struct {
	Reason string `json:"reason"`
	At     int64  `json:"at"`
}

// IsBanned is checked by Cloud sign-in, the store and the badge list
func IsBanned(ctx context.Context, userId string) bool {
	banned, err := g.RDB.HExists(ctx, bansKey, userId).Result()
	return err == nil && banned
}

func bannedSet(ctx context.Context) map[string]bool {
	ids, _ := g.RDB.HKeys(ctx, bansKey).Result()
	set := make(map[string]bool, len(ids))
	for _, id := range ids {
		set[id] = true
	}
	return set
}

// #endregion

// #region json documents (notices, kill switch, custom badges)

type notice struct {
	Id    string `json:"id"`
	Title string `json:"title"`
	Body  string `json:"body"`
	Link  string `json:"link,omitempty"`
	// "info" shows a notification, "important" a pop-up
	Level  string `json:"level"`
	Active bool   `json:"active"`
	// Unix ms; 0 means it doesn't expire
	Until int64 `json:"until,omitempty"`
}

type killSwitch struct {
	// Built-in plugin name -> reason shown to users
	Plugins map[string]string `json:"plugins"`
	// Store item id -> reason
	Store map[string]string `json:"store"`
}

type customBadge struct {
	Id    string   `json:"id"`
	Label string   `json:"label"`
	Image string   `json:"image"`
	Users []string `json:"users"`
}

func loadDoc(ctx context.Context, key string, out any) {
	raw, err := g.RDB.Get(ctx, key).Result()
	if err == nil {
		json.Unmarshal([]byte(raw), out)
	} else if err != redis.Nil {
		panic(err)
	}
}

func saveDoc(ctx context.Context, key string, v any) {
	raw, _ := json.Marshal(v)
	if err := g.RDB.Set(ctx, key, raw, 0).Err(); err != nil {
		panic(err)
	}
	invalidateClientConfig()
	invalidateBadgeCache()
}

func getNotices(ctx context.Context) []notice {
	list := []notice{}
	loadDoc(ctx, noticesKey, &list)
	return list
}

func getKillSwitch(ctx context.Context) killSwitch {
	ks := killSwitch{Plugins: map[string]string{}, Store: map[string]string{}}
	loadDoc(ctx, killSwitchKey, &ks)
	if ks.Plugins == nil {
		ks.Plugins = map[string]string{}
	}
	if ks.Store == nil {
		ks.Store = map[string]string{}
	}
	return ks
}

func getCustomBadges(ctx context.Context) []customBadge {
	list := []customBadge{}
	loadDoc(ctx, customBadges, &list)
	return list
}

// #endregion

// #region public client config

var (
	clientConfigCache     []byte
	clientConfigCacheTime time.Time
	clientConfigLock      sync.Mutex
)

func invalidateClientConfig() {
	clientConfigLock.Lock()
	clientConfigCache = nil
	clientConfigLock.Unlock()
}

// GET /v1/client-config: what every RustCord checks now and then
func GETClientConfig(c *fiber.Ctx) error {
	clientConfigLock.Lock()
	defer clientConfigLock.Unlock()

	if clientConfigCache == nil || time.Since(clientConfigCacheTime) > time.Minute {
		now := time.Now().UnixMilli()
		active := []notice{}
		for _, n := range getNotices(c.Context()) {
			if n.Active && (n.Until == 0 || n.Until > now) {
				active = append(active, n)
			}
		}
		clientConfigCache, _ = json.Marshal(fiber.Map{"notices": active, "killSwitch": getKillSwitch(c.Context())})
		clientConfigCacheTime = time.Now()
	}

	c.Set("Access-Control-Allow-Origin", "*")
	c.Set("Cache-Control", "public, max-age=60")
	c.Set("Content-Type", "application/json")
	return c.Send(clientConfigCache)
}

// #endregion

// #region overview

func countKeys(ctx context.Context, pattern string) int64 {
	var n int64
	iter := g.RDB.Scan(ctx, 0, pattern, 500).Iterator()
	for iter.Next(ctx) {
		n++
	}
	return n
}

// GET /v1/admin/overview
func GETAdminOverview(c *fiber.Ctx) error {
	ctx := c.Context()
	badges, _ := g.RDB.HGetAll(ctx, badgesKey).Result()
	vencord := 0
	for _, kind := range badges {
		if kind == badgeVencord {
			vencord++
		}
	}

	items, err := allStoreItems(c)
	if err != nil {
		panic(err)
	}
	pending, live := 0, 0
	for _, item := range items {
		if item.Pending != nil {
			pending++
		}
		if item.Live != nil {
			live++
		}
	}

	stats, _ := g.RDB.HGetAll(ctx, statsKey).Result()
	cutoff := time.Now().Add(-statsWindow).UnixMilli()
	active := 0
	versions := map[string]int{}
	for _, raw := range stats {
		var e statsEntry
		if json.Unmarshal([]byte(raw), &e) == nil && e.Seen >= cutoff {
			active++
			versions[e.Version]++
		}
	}

	bans, _ := g.RDB.HLen(ctx, bansKey).Result()
	ks := getKillSwitch(ctx)
	activeNotices := 0
	for _, n := range getNotices(ctx) {
		if n.Active {
			activeNotices++
		}
	}

	return c.JSON(fiber.Map{
		"cloudAccounts":  countKeys(ctx, "secrets:*"),
		"badgeUsers":     len(badges),
		"vencordBadges":  vencord,
		"activeInstalls": active,
		"versions":       versions,
		"store":          fiber.Map{"total": len(items), "pending": pending, "live": live},
		"bans":           bans,
		"killed":         len(ks.Plugins) + len(ks.Store),
		"activeNotices":  activeNotices,
		"botConnected":   storeBotToken != "",
		"signing":        storeSigningKey != nil,
		"channels":       keys(adminChannels),
		"pings":          keys(adminPings),
	})
}

func keys(m map[string]string) []string {
	out := []string{}
	for k := range m {
		out = append(out, k)
	}
	return out
}

// #endregion

// #region users

func validUserId(c *fiber.Ctx) (string, error) {
	id := c.Params("id")
	if !snowflakeRe.MatchString(id) {
		return "", c.Status(400).JSON(fiber.Map{"error": "That isn't a Discord user id"})
	}
	return id, nil
}

func writtenAt(ctx context.Context, key string) any {
	v, err := g.RDB.HGet(ctx, key, "written").Result()
	if err != nil {
		return nil
	}
	return v
}

// GET /v1/admin/users/:id
func GETAdminUser(c *fiber.Ctx) error {
	id, err := validUserId(c)
	if id == "" {
		return err
	}
	ctx := c.Context()

	hasAccount, _ := g.RDB.Exists(ctx, "secrets:"+util.Hash(g.PEPPER_SECRETS+id)).Result()
	badge, _ := g.RDB.HGet(ctx, badgesKey, id).Result()

	var ban *banEntry
	if raw, err := g.RDB.HGet(ctx, bansKey, id).Result(); err == nil {
		ban = &banEntry{}
		json.Unmarshal([]byte(raw), ban)
	}

	items, _ := allStoreItems(c)
	mine := []fiber.Map{}
	for _, item := range items {
		if item.Author.Id == id {
			name := item.Id
			if r := item.Live; r != nil {
				name = r.Meta.Name
			} else if r := item.Pending; r != nil {
				name = r.Meta.Name
			}
			mine = append(mine, fiber.Map{"id": item.Id, "name": name, "kind": item.Kind, "status": item.Status})
		}
	}

	custom := []string{}
	for _, b := range getCustomBadges(ctx) {
		for _, u := range b.Users {
			if u == id {
				custom = append(custom, b.Label)
			}
		}
	}

	blobs := fiber.Map{}
	for _, kind := range BlobKinds {
		blobs[kind] = writtenAt(ctx, blobKey(kind, id))
	}

	return c.JSON(fiber.Map{
		"id":              id,
		"cloudAccount":    hasAccount > 0,
		"settingsWritten": writtenAt(ctx, "settings:"+util.Hash(g.PEPPER_SETTINGS+id)),
		"blobs":           blobs,
		"badge":           badge,
		"customBadges":    custom,
		"storeItems":      mine,
		"ban":             ban,
		"owner":           id == storeOwnerId,
	})
}

func eraseCloudData(ctx context.Context, id string) {
	g.RDB.Del(ctx, "settings:"+util.Hash(g.PEPPER_SETTINGS+id))
	g.RDB.Del(ctx, "secrets:"+util.Hash(g.PEPPER_SECRETS+id))
	g.RDB.HDel(ctx, badgesKey, id)
	for _, kind := range BlobKinds {
		g.RDB.Del(ctx, blobKey(kind, id))
	}
	invalidateBadgeCache()
}

// DELETE /v1/admin/users/:id/data erases someone's Cloud account and data
func DELETEAdminUserData(c *fiber.Ctx) error {
	id, err := validUserId(c)
	if id == "" {
		return err
	}
	eraseCloudData(c.Context(), id)
	return c.SendStatus(204)
}

// DELETE /v1/admin/users/:id/badge
func DELETEAdminUserBadge(c *fiber.Ctx) error {
	id, err := validUserId(c)
	if id == "" {
		return err
	}
	RemoveBadge(c, id)
	return c.SendStatus(204)
}

// GET /v1/admin/bans
func GETAdminBans(c *fiber.Ctx) error {
	all, err := g.RDB.HGetAll(c.Context(), bansKey).Result()
	if err != nil {
		panic(err)
	}
	out := []fiber.Map{}
	for id, raw := range all {
		var b banEntry
		json.Unmarshal([]byte(raw), &b)
		out = append(out, fiber.Map{"id": id, "reason": b.Reason, "at": b.At})
	}
	return c.JSON(out)
}

// PUT /v1/admin/bans/:id bans someone from Cloud, the store and badges
func PUTAdminBan(c *fiber.Ctx) error {
	id, err := validUserId(c)
	if id == "" {
		return err
	}
	if id == storeOwnerId {
		return c.Status(400).JSON(fiber.Map{"error": "You can't ban yourself"})
	}
	var body struct {
		Reason     string `json:"reason"`
		EraseData  bool   `json:"eraseData"`
		TakeDown   bool   `json:"takeDown"`
	}
	c.BodyParser(&body)

	raw, _ := json.Marshal(banEntry{Reason: clip(strings.TrimSpace(body.Reason), 300), At: time.Now().UnixMilli()})
	if err := g.RDB.HSet(c.Context(), bansKey, id, raw).Err(); err != nil {
		panic(err)
	}
	RemoveBadge(c, id)
	if body.EraseData {
		eraseCloudData(c.Context(), id)
	}
	if body.TakeDown {
		items, _ := allStoreItems(c)
		for _, item := range items {
			if item.Author.Id != id {
				continue
			}
			live := ""
			if item.Live != nil {
				live = item.Live.Sha256
			}
			item.Live = nil
			item.Status = "removed"
			item.ReviewNote = "Taken down: the author was banned"
			dropCode(c, item, live)
			saveStoreItem(c, item)
		}
	}
	return c.SendStatus(204)
}

// DELETE /v1/admin/bans/:id
func DELETEAdminBan(c *fiber.Ctx) error {
	id, err := validUserId(c)
	if id == "" {
		return err
	}
	g.RDB.HDel(c.Context(), bansKey, id)
	invalidateBadgeCache()
	return c.SendStatus(204)
}

// #endregion

// #region notices, kill switch, badges

// GET /v1/admin/settings returns notices, kill switch and custom badges together
func GETAdminSettings(c *fiber.Ctx) error {
	return c.JSON(fiber.Map{
		"notices":    getNotices(c.Context()),
		"killSwitch": getKillSwitch(c.Context()),
		"badges":     getCustomBadges(c.Context()),
	})
}

func isHttps(s string) bool { return strings.HasPrefix(s, "https://") && len(s) < 500 }

// PUT /v1/admin/notices replaces the list of announcements
func PUTAdminNotices(c *fiber.Ctx) error {
	var list []notice
	if err := json.Unmarshal(c.Body(), &list); err != nil || len(list) > 50 {
		return c.Status(400).JSON(fiber.Map{"error": "Invalid notices"})
	}
	for i := range list {
		n := &list[i]
		if !adminIdRe.MatchString(n.Id) || strings.TrimSpace(n.Title) == "" {
			return c.Status(400).JSON(fiber.Map{"error": "Each announcement needs an id and a title"})
		}
		n.Title = clip(n.Title, 100)
		n.Body = clip(n.Body, 1500)
		if n.Link != "" && !isHttps(n.Link) {
			return c.Status(400).JSON(fiber.Map{"error": "Links have to start with https://"})
		}
		if n.Level != "important" {
			n.Level = "info"
		}
	}
	saveDoc(c.Context(), noticesKey, list)
	return c.JSON(list)
}

// PUT /v1/admin/killswitch replaces the kill switch lists
func PUTAdminKillSwitch(c *fiber.Ctx) error {
	var ks killSwitch
	if err := json.Unmarshal(c.Body(), &ks); err != nil {
		return c.Status(400).JSON(fiber.Map{"error": "Invalid kill switch"})
	}
	clean := killSwitch{Plugins: map[string]string{}, Store: map[string]string{}}
	for name, reason := range ks.Plugins {
		if !pluginRe.MatchString(name) {
			return c.Status(400).JSON(fiber.Map{"error": fmt.Sprintf("%q isn't a plugin name", name)})
		}
		clean.Plugins[name] = clip(reason, 300)
	}
	for id, reason := range ks.Store {
		if !adminIdRe.MatchString(id) {
			return c.Status(400).JSON(fiber.Map{"error": fmt.Sprintf("%q isn't a store id", id)})
		}
		clean.Store[id] = clip(reason, 300)
	}
	if len(clean.Plugins)+len(clean.Store) > 200 {
		return c.Status(400).JSON(fiber.Map{"error": "That's too many"})
	}
	saveDoc(c.Context(), killSwitchKey, clean)
	return c.JSON(clean)
}

// PUT /v1/admin/badges replaces the custom badges
func PUTAdminBadges(c *fiber.Ctx) error {
	var list []customBadge
	if err := json.Unmarshal(c.Body(), &list); err != nil || len(list) > 50 {
		return c.Status(400).JSON(fiber.Map{"error": "Invalid badges"})
	}
	for i := range list {
		b := &list[i]
		if !adminIdRe.MatchString(b.Id) || strings.TrimSpace(b.Label) == "" || !isHttps(b.Image) {
			return c.Status(400).JSON(fiber.Map{"error": "Each badge needs an id, a label and an https:// image"})
		}
		b.Label = clip(b.Label, 64)
		users := []string{}
		for _, u := range b.Users {
			if u = strings.TrimSpace(u); snowflakeRe.MatchString(u) {
				users = append(users, u)
			}
		}
		b.Users = users
	}
	saveDoc(c.Context(), customBadges, list)
	return c.JSON(list)
}

// #endregion

// #region discord

// POST /v1/admin/discord posts an embed to one of the configured channels through the bot
func POSTAdminDiscord(c *fiber.Ctx) error {
	if storeBotToken == "" {
		return c.Status(503).JSON(fiber.Map{"error": "BOT_TOKEN isn't set on the server"})
	}
	var body struct {
		Channel string `json:"channel"`
		Title   string `json:"title"`
		Body    string `json:"body"`
		Link    string `json:"link"`
		Ping    string `json:"ping"`
	}
	if err := c.BodyParser(&body); err != nil {
		return c.Status(400).JSON(fiber.Map{"error": "Invalid request"})
	}
	channel, ok := adminChannels[body.Channel]
	if !ok {
		return c.Status(400).JSON(fiber.Map{"error": "Unknown channel"})
	}
	if strings.TrimSpace(body.Title) == "" && strings.TrimSpace(body.Body) == "" {
		return c.Status(400).JSON(fiber.Map{"error": "Write something first"})
	}

	embed := fiber.Map{"title": clip(body.Title, 250), "description": clip(body.Body, 4000), "color": 0x8b5cf6}
	if body.Link != "" && isHttps(body.Link) {
		embed["url"] = body.Link
	}
	msg := fiber.Map{"embeds": []fiber.Map{embed}, "allowed_mentions": fiber.Map{"parse": []string{}}}
	if role, ok := adminPings[body.Ping]; ok {
		msg["content"] = "<@&" + role + ">"
		msg["allowed_mentions"] = fiber.Map{"roles": []string{role}}
	}

	var sent struct {
		Id string `json:"id"`
	}
	if err := discordAPI("POST", "/channels/"+channel+"/messages", msg, &sent); err != nil {
		return c.Status(502).JSON(fiber.Map{"error": err.Error()})
	}
	return c.JSON(fiber.Map{"id": sent.Id, "url": "https://discord.com/channels/" + os.Getenv("ADMIN_GUILD_ID") + "/" + channel + "/" + sent.Id})
}

// #endregion
