package routes

// The RustCord plugin and theme store.
//
// People sign in on rustcord.site with Discord and submit a plugin (.plugin.js) or theme (.css).
// The owner reviews submissions on an admin page. Approving one signs it with the store's Ed25519
// key, and RustCord only installs store plugins whose signature checks out, so nothing reaches
// users without being reviewed first.

import (
	"crypto/ed25519"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"os"
	"regexp"
	"sort"
	"strings"
	"sync"
	"time"

	"github.com/gofiber/fiber/v2"
	"github.com/imroc/req/v3"
	"github.com/redis/go-redis/v9"

	g "github.com/ballisticok/rustcord-cloud/globals"
)

var (
	storeOwnerId     = os.Getenv("STORE_OWNER_ID")
	storeRedirectUri = envOr("STORE_REDIRECT_URI", "https://rustcord.site/auth/callback")
	storeSiteUrl     = envOr("STORE_SITE_URL", "https://rustcord.site")
	storeBotToken    = os.Getenv("BOT_TOKEN")
	storeReviewChan  = os.Getenv("STORE_REVIEW_CHANNEL")
	storePluginForum = os.Getenv("STORE_PLUGIN_FORUM")
	storeThemeForum  = os.Getenv("STORE_THEME_FORUM")
	storeSigningKey  ed25519.PrivateKey
)

func envOr(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}

func init() {
	raw := os.Getenv("STORE_SIGNING_KEY")
	if raw == "" {
		return
	}
	seed, err := base64.StdEncoding.DecodeString(raw)
	if err != nil || len(seed) != ed25519.SeedSize {
		fmt.Println("STORE_SIGNING_KEY must be 32 random bytes in base64; store approvals are off")
		return
	}
	storeSigningKey = ed25519.NewKeyFromSeed(seed)
}

const (
	storeItemsKey    = "store:items"
	storeInstallsKey = "store:installs"
	storeMaxCodeSize = 512 * 1024
	storeSessionTTL  = 30 * 24 * time.Hour
)

type storeUser struct {
	Id     string `json:"id"`
	Name   string `json:"name"`
	Avatar string `json:"avatar"`
}

type storeMeta struct {
	Name        string   `json:"name"`
	Description string   `json:"description"`
	Version     string   `json:"version"`
	Website     string   `json:"website,omitempty"`
	Permissions []string `json:"permissions"`
	Network     []string `json:"network"`
}

type storeRelease struct {
	Meta      storeMeta `json:"meta"`
	Sha256    string    `json:"sha256"`
	Size      int       `json:"size"`
	Signature string    `json:"signature,omitempty"`
	Notes     string    `json:"notes,omitempty"`
	At        int64     `json:"at"`
}

type storeItem struct {
	Id     string    `json:"id"`
	Kind   string    `json:"kind"`
	Author storeUser `json:"author"`
	// Live is what users install. Pending is a submission waiting for review.
	Live    *storeRelease `json:"live"`
	Pending *storeRelease `json:"pending"`
	// "pending", "live", "rejected" or "removed": the outcome of the latest review
	Status     string `json:"status"`
	ReviewNote string `json:"reviewNote,omitempty"`
	CreatedAt  int64  `json:"createdAt"`
	UpdatedAt  int64  `json:"updatedAt"`
}

// What the public index shows for each approved item
type storeListing struct {
	Id          string    `json:"id"`
	Kind        string    `json:"kind"`
	Author      storeUser `json:"author"`
	Name        string    `json:"name"`
	Description string    `json:"description"`
	Version     string    `json:"version"`
	Website     string    `json:"website,omitempty"`
	Permissions []string  `json:"permissions"`
	Network     []string  `json:"network"`
	Sha256      string    `json:"sha256"`
	Signature   string    `json:"signature"`
	Size        int       `json:"size"`
	Updated     int64     `json:"updated"`
	Installs    int64     `json:"installs"`
}

// Must match PERMISSIONS in the client's src/api/CustomPlugins/meta.ts
var storePermissions = map[string]bool{
	"notifications": true, "styles": true, "commands": true, "ui.buttons": true, "ui.modals": true,
	"users.read": true, "channels.read": true, "messages.read": true, "ui.messages": true,
	"messages.intercept": true, "messages.send": true, "network": true,
}

var (
	headerRe  = regexp.MustCompile(`^\s*/\*\*([\s\S]*?)\*/`)
	tagRe     = regexp.MustCompile(`(?m)^\s*\*?\s*@(\w+)[ \t]+(.+?)\s*$`)
	hostRe    = regexp.MustCompile(`(?i)^(\*\.)?[a-z0-9-]+(\.[a-z0-9-]+)+$`)
	versionRe = regexp.MustCompile(`^[0-9A-Za-z.+-]{1,32}$`)
	slugRe    = regexp.MustCompile(`[^a-z0-9]+`)
	listSplit = regexp.MustCompile(`[\s,]+`)
)

func splitList(s string) []string {
	out := []string{}
	for _, v := range listSplit.Split(s, -1) {
		if v = strings.TrimSpace(v); v != "" {
			out = append(out, v)
		}
	}
	return out
}

func clip(s string, n int) string {
	r := []rune(s)
	if len(r) > n {
		return string(r[:n-1]) + "…"
	}
	return s
}

// Reads the /** @name ... */ header, the same format the client and BetterDiscord use
func parseStoreMeta(code string) (storeMeta, error) {
	m := headerRe.FindStringSubmatch(code)
	if m == nil {
		return storeMeta{}, fmt.Errorf("the file has to start with a /** @name ... */ header")
	}
	tags := map[string]string{}
	for _, t := range tagRe.FindAllStringSubmatch(m[1], -1) {
		tags[strings.ToLower(t[1])] = t[2]
	}

	meta := storeMeta{
		Name:        clip(strings.TrimSpace(tags["name"]), 48),
		Description: clip(strings.TrimSpace(tags["description"]), 300),
		Version:     strings.TrimSpace(tags["version"]),
		Website:     strings.TrimSpace(tags["website"]),
		Permissions: []string{},
		Network:     []string{},
	}
	if meta.Name == "" || meta.Description == "" || meta.Version == "" {
		return meta, fmt.Errorf("the header needs @name, @description and @version")
	}
	if !versionRe.MatchString(meta.Version) {
		return meta, fmt.Errorf("@version can only use letters, numbers and . + -")
	}
	if meta.Website != "" && !strings.HasPrefix(meta.Website, "https://") {
		meta.Website = ""
	}
	for _, p := range splitList(tags["permissions"]) {
		if !storePermissions[p] {
			return meta, fmt.Errorf("unknown permission %q", p)
		}
		meta.Permissions = append(meta.Permissions, p)
	}
	for _, h := range splitList(tags["network"]) {
		h = strings.ToLower(h)
		if !hostRe.MatchString(h) {
			return meta, fmt.Errorf("%q in @network isn't a host name like api.example.com", h)
		}
		meta.Network = append(meta.Network, h)
	}
	return meta, nil
}

func storeSlug(name string) string {
	s := strings.Trim(slugRe.ReplaceAllString(strings.ToLower(name), "-"), "-")
	if len(s) > 40 {
		s = strings.Trim(s[:40], "-")
	}
	return s
}

// What the store key signs. The client checks exactly this string.
func storeSignedMessage(id, kind, version, sha string) string {
	return fmt.Sprintf("rustcord-store:v1:%s:%s:%s:%s", id, kind, version, sha)
}

func getStoreItem(c *fiber.Ctx, id string) (*storeItem, error) {
	raw, err := g.RDB.HGet(c.Context(), storeItemsKey, id).Result()
	if err == redis.Nil {
		return nil, nil
	} else if err != nil {
		return nil, err
	}
	var item storeItem
	if err := json.Unmarshal([]byte(raw), &item); err != nil {
		return nil, err
	}
	return &item, nil
}

func saveStoreItem(c *fiber.Ctx, item *storeItem) error {
	item.UpdatedAt = time.Now().UnixMilli()
	raw, _ := json.Marshal(item)
	invalidateStoreCache()
	return g.RDB.HSet(c.Context(), storeItemsKey, item.Id, raw).Err()
}

func allStoreItems(c *fiber.Ctx) ([]*storeItem, error) {
	all, err := g.RDB.HGetAll(c.Context(), storeItemsKey).Result()
	if err != nil {
		return nil, err
	}
	items := make([]*storeItem, 0, len(all))
	for _, raw := range all {
		var item storeItem
		if json.Unmarshal([]byte(raw), &item) == nil {
			items = append(items, &item)
		}
	}
	sort.Slice(items, func(a, b int) bool { return items[a].UpdatedAt > items[b].UpdatedAt })
	return items, nil
}

func codeKey(sha string) string { return "store:code:" + sha }

// Deletes stored code that no release points at any more
func dropCode(c *fiber.Ctx, item *storeItem, sha string) {
	if sha == "" || (item.Live != nil && item.Live.Sha256 == sha) || (item.Pending != nil && item.Pending.Sha256 == sha) {
		return
	}
	g.RDB.Del(c.Context(), codeKey(sha))
}

// #region public index

var (
	storeCache     []byte
	storeCacheTime time.Time
	storeCacheLock sync.Mutex
)

func invalidateStoreCache() {
	storeCacheLock.Lock()
	storeCache = nil
	storeCacheLock.Unlock()
}

// GET /v1/store
func GETStore(c *fiber.Ctx) error {
	storeCacheLock.Lock()
	defer storeCacheLock.Unlock()

	if storeCache == nil || time.Since(storeCacheTime) > time.Minute {
		items, err := allStoreItems(c)
		if err != nil {
			panic(err)
		}
		installs, _ := g.RDB.HGetAll(c.Context(), storeInstallsKey).Result()

		list := []storeListing{}
		for _, item := range items {
			if item.Live == nil || item.Live.Signature == "" {
				continue
			}
			var n int64
			fmt.Sscan(installs[item.Id], &n)
			l := item.Live
			list = append(list, storeListing{
				Id: item.Id, Kind: item.Kind, Author: item.Author,
				Name: l.Meta.Name, Description: l.Meta.Description, Version: l.Meta.Version, Website: l.Meta.Website,
				Permissions: l.Meta.Permissions, Network: l.Meta.Network,
				Sha256: l.Sha256, Signature: l.Signature, Size: l.Size, Updated: l.At, Installs: n,
			})
		}
		sort.SliceStable(list, func(a, b int) bool { return list[a].Installs > list[b].Installs })

		storeCache, _ = json.Marshal(fiber.Map{"items": list, "publicKey": storePublicKey()})
		storeCacheTime = time.Now()
	}

	c.Set("Access-Control-Allow-Origin", "*")
	c.Set("Cache-Control", "public, max-age=60")
	c.Set("Content-Type", "application/json")
	return c.Send(storeCache)
}

func storePublicKey() string {
	if storeSigningKey == nil {
		return ""
	}
	return base64.StdEncoding.EncodeToString(storeSigningKey.Public().(ed25519.PublicKey))
}

// GET /v1/store/key
func GETStoreKey(c *fiber.Ctx) error {
	c.Set("Access-Control-Allow-Origin", "*")
	return c.JSON(fiber.Map{"publicKey": storePublicKey()})
}

// GET /v1/store/:id/code
func GETStoreCode(c *fiber.Ctx) error {
	item, err := getStoreItem(c, c.Params("id"))
	if err != nil {
		panic(err)
	}
	if item == nil || item.Live == nil {
		return c.Status(404).JSON(fiber.Map{"error": "Not in the store"})
	}
	code, err := g.RDB.Get(c.Context(), codeKey(item.Live.Sha256)).Result()
	if err == redis.Nil {
		return c.Status(404).JSON(fiber.Map{"error": "Code missing"})
	} else if err != nil {
		panic(err)
	}

	c.Set("Access-Control-Allow-Origin", "*")
	c.Set("Cache-Control", "public, max-age=60")
	c.Set("X-Store-Version", item.Live.Meta.Version)
	if item.Kind == "theme" {
		c.Set("Content-Type", "text/css; charset=utf-8")
	} else {
		c.Set("Content-Type", "text/plain; charset=utf-8")
	}
	return c.SendString(code)
}

// POST /v1/store/:id/install counts an install, for sorting by popularity
func POSTStoreInstall(c *fiber.Ctx) error {
	ok, err := g.RDB.HExists(c.Context(), storeItemsKey, c.Params("id")).Result()
	if err != nil {
		panic(err)
	}
	if ok {
		g.RDB.HIncrBy(c.Context(), storeInstallsKey, c.Params("id"), 1)
	}
	c.Set("Access-Control-Allow-Origin", "*")
	return c.SendStatus(204)
}

// #endregion

// #region website sign-in

func sessionKey(token string) string {
	sum := sha256.Sum256([]byte(token))
	return "store:session:" + hex.EncodeToString(sum[:])
}

func isStoreOwner(u *storeUser) bool {
	return u != nil && storeOwnerId != "" && u.Id == storeOwnerId
}

// RequireStoreSession checks the Bearer token the website got from POST /v1/store/login
func RequireStoreSession(c *fiber.Ctx) error {
	token := strings.TrimPrefix(c.Get("Authorization"), "Bearer ")
	if token == "" || len(token) > 128 {
		return c.Status(401).JSON(fiber.Map{"error": "Sign in first"})
	}
	raw, err := g.RDB.Get(c.Context(), sessionKey(token)).Result()
	if err == redis.Nil {
		return c.Status(401).JSON(fiber.Map{"error": "Your sign-in expired. Sign in again."})
	} else if err != nil {
		panic(err)
	}
	var user storeUser
	if json.Unmarshal([]byte(raw), &user) != nil {
		return c.Status(401).JSON(fiber.Map{"error": "Sign in again"})
	}
	if IsBanned(c.Context(), user.Id) {
		return c.Status(403).JSON(fiber.Map{"error": "This account is banned from RustCord"})
	}
	c.Locals("storeUser", &user)
	return c.Next()
}

func RequireStoreOwner(c *fiber.Ctx) error {
	if !isStoreOwner(currentStoreUser(c)) {
		return c.Status(403).JSON(fiber.Map{"error": "Only the store owner can do that"})
	}
	return c.Next()
}

func currentStoreUser(c *fiber.Ctx) *storeUser {
	u, _ := c.Locals("storeUser").(*storeUser)
	return u
}

// POST /v1/store/login swaps a Discord OAuth code for a store session
func POSTStoreLogin(c *fiber.Ctx) error {
	var body struct {
		Code string `json:"code"`
	}
	if err := c.BodyParser(&body); err != nil || body.Code == "" || len(body.Code) > 200 {
		return c.Status(400).JSON(fiber.Map{"error": "Missing code"})
	}

	var tokenRes DiscordAccessTokenResult
	res, err := req.R().SetFormData(map[string]string{
		"client_id":     g.DISCORD_CLIENT_ID,
		"client_secret": g.DISCORD_CLIENT_SECRET,
		"grant_type":    "authorization_code",
		"code":          body.Code,
		"redirect_uri":  storeRedirectUri,
	}).SetSuccessResult(&tokenRes).Post("https://discord.com/api/oauth2/token")
	if err != nil || res.IsErrorState() || tokenRes.AccessToken == "" {
		return c.Status(400).JSON(fiber.Map{"error": "Discord didn't accept the sign-in. Try again."})
	}

	var me struct {
		Id         string `json:"id"`
		Username   string `json:"username"`
		GlobalName string `json:"global_name"`
		Avatar     string `json:"avatar"`
	}
	res, err = req.R().SetHeader("Authorization", "Bearer "+tokenRes.AccessToken).SetSuccessResult(&me).Get("https://discord.com/api/users/@me")
	if err != nil || res.IsErrorState() || me.Id == "" {
		return c.Status(502).JSON(fiber.Map{"error": "Couldn't get your Discord account"})
	}

	if IsBanned(c.Context(), me.Id) {
		return c.Status(403).JSON(fiber.Map{"error": "This account is banned from RustCord"})
	}

	user := storeUser{Id: me.Id, Name: me.GlobalName, Avatar: "https://cdn.discordapp.com/embed/avatars/0.png"}
	if user.Name == "" {
		user.Name = me.Username
	}
	if me.Avatar != "" {
		user.Avatar = fmt.Sprintf("https://cdn.discordapp.com/avatars/%s/%s.png?size=128", me.Id, me.Avatar)
	}

	buf := make([]byte, 32)
	if _, err := rand.Read(buf); err != nil {
		panic(err)
	}
	token := hex.EncodeToString(buf)
	raw, _ := json.Marshal(user)
	if err := g.RDB.Set(c.Context(), sessionKey(token), raw, storeSessionTTL).Err(); err != nil {
		panic(err)
	}

	rememberUser(c.Context(), user)
	return c.JSON(fiber.Map{"token": token, "user": user, "owner": isStoreOwner(&user)})
}

// POST /v1/store/logout
func POSTStoreLogout(c *fiber.Ctx) error {
	g.RDB.Del(c.Context(), sessionKey(strings.TrimPrefix(c.Get("Authorization"), "Bearer ")))
	return c.SendStatus(204)
}

// #endregion

// #region submitting

// GET /v1/store/me lists your own submissions
func GETStoreMe(c *fiber.Ctx) error {
	user := currentStoreUser(c)
	items, err := allStoreItems(c)
	if err != nil {
		panic(err)
	}
	mine := []*storeItem{}
	for _, item := range items {
		if item.Author.Id == user.Id {
			mine = append(mine, item)
		}
	}
	return c.JSON(fiber.Map{"user": user, "owner": isStoreOwner(user), "items": mine})
}

// POST /v1/store/submit adds a new plugin or theme, or a new version of one you own
func POSTStoreSubmit(c *fiber.Ctx) error {
	user := currentStoreUser(c)
	var body struct {
		Kind  string `json:"kind"`
		Code  string `json:"code"`
		Notes string `json:"notes"`
	}
	if err := c.BodyParser(&body); err != nil {
		return c.Status(400).JSON(fiber.Map{"error": "Invalid request"})
	}
	if body.Kind != "plugin" && body.Kind != "theme" {
		return c.Status(400).JSON(fiber.Map{"error": "Pick plugin or theme"})
	}
	if len(body.Code) == 0 || len(body.Code) > storeMaxCodeSize {
		return c.Status(400).JSON(fiber.Map{"error": "The file has to be between 1 byte and 512 KB"})
	}

	meta, err := parseStoreMeta(body.Code)
	if err != nil {
		return c.Status(400).JSON(fiber.Map{"error": err.Error()})
	}
	if body.Kind == "theme" && (len(meta.Permissions) > 0 || len(meta.Network) > 0) {
		return c.Status(400).JSON(fiber.Map{"error": "Themes can't ask for permissions"})
	}
	id := storeSlug(meta.Name)
	if len(id) < 2 {
		return c.Status(400).JSON(fiber.Map{"error": "@name needs at least two letters or numbers"})
	}

	item, err := getStoreItem(c, id)
	if err != nil {
		panic(err)
	}
	now := time.Now().UnixMilli()
	if item == nil {
		item = &storeItem{Id: id, Kind: body.Kind, Author: *user, CreatedAt: now}
	} else {
		if item.Author.Id != user.Id {
			return c.Status(409).JSON(fiber.Map{"error": "Someone else already has a " + item.Kind + " with that name. Pick another @name."})
		}
		if item.Kind != body.Kind {
			return c.Status(409).JSON(fiber.Map{"error": "You already have a " + item.Kind + " with that name"})
		}
		if item.Live != nil && item.Live.Meta.Version == meta.Version {
			return c.Status(400).JSON(fiber.Map{"error": "Version " + meta.Version + " is already in the store. Raise @version for an update."})
		}
		// Keep the author's name and avatar up to date
		item.Author = *user
	}

	sum := sha256.Sum256([]byte(body.Code))
	sha := hex.EncodeToString(sum[:])
	if err := g.RDB.Set(c.Context(), codeKey(sha), body.Code, 0).Err(); err != nil {
		panic(err)
	}

	var oldPending string
	if item.Pending != nil {
		oldPending = item.Pending.Sha256
	}
	item.Pending = &storeRelease{Meta: meta, Sha256: sha, Size: len(body.Code), Notes: clip(body.Notes, 1000), At: now}
	item.Status = "pending"
	item.ReviewNote = ""
	dropCode(c, item, oldPending)
	if err := saveStoreItem(c, item); err != nil {
		panic(err)
	}

	update := item.Live != nil
	go notifyReview(item, update)

	return c.JSON(item)
}

// DELETE /v1/store/mine/:id takes your plugin or theme out of the store
func DELETEStoreMine(c *fiber.Ctx) error {
	user := currentStoreUser(c)
	item, err := getStoreItem(c, c.Params("id"))
	if err != nil {
		panic(err)
	}
	if item == nil || item.Author.Id != user.Id {
		return c.Status(404).JSON(fiber.Map{"error": "Not found"})
	}
	deleteStoreItem(c, item)
	return c.SendStatus(204)
}

func deleteStoreItem(c *fiber.Ctx, item *storeItem) {
	live, pending := "", ""
	if item.Live != nil {
		live = item.Live.Sha256
	}
	if item.Pending != nil {
		pending = item.Pending.Sha256
	}
	item.Live, item.Pending = nil, nil
	dropCode(c, item, live)
	dropCode(c, item, pending)
	g.RDB.HDel(c.Context(), storeItemsKey, item.Id)
	g.RDB.HDel(c.Context(), storeInstallsKey, item.Id)
	invalidateStoreCache()
}

// #endregion

// #region owner review

// GET /v1/store/admin/items: everything, with the code of pending submissions
func GETStoreAdminItems(c *fiber.Ctx) error {
	items, err := allStoreItems(c)
	if err != nil {
		panic(err)
	}
	type withCode struct {
		*storeItem
		PendingCode string `json:"pendingCode,omitempty"`
		LiveCode    string `json:"liveCode,omitempty"`
	}
	out := make([]withCode, 0, len(items))
	for _, item := range items {
		w := withCode{storeItem: item}
		if item.Pending != nil {
			w.PendingCode, _ = g.RDB.Get(c.Context(), codeKey(item.Pending.Sha256)).Result()
			if item.Live != nil {
				// Lets the review page show what changed
				w.LiveCode, _ = g.RDB.Get(c.Context(), codeKey(item.Live.Sha256)).Result()
			}
		}
		out = append(out, w)
	}
	return c.JSON(fiber.Map{"items": out, "signing": storeSigningKey != nil})
}

func reviewBody(c *fiber.Ctx) (item *storeItem, note string, err error) {
	var body struct {
		Note string `json:"note"`
	}
	c.BodyParser(&body)
	item, err = getStoreItem(c, c.Params("id"))
	return item, clip(strings.TrimSpace(body.Note), 1000), err
}

// POST /v1/store/admin/:id/approve signs the pending version and makes it live
func POSTStoreApprove(c *fiber.Ctx) error {
	if storeSigningKey == nil {
		return c.Status(503).JSON(fiber.Map{"error": "STORE_SIGNING_KEY isn't set on the server"})
	}
	item, note, err := reviewBody(c)
	if err != nil {
		panic(err)
	}
	if item == nil || item.Pending == nil {
		return c.Status(404).JSON(fiber.Map{"error": "Nothing waiting for review"})
	}

	p := item.Pending
	p.Signature = base64.StdEncoding.EncodeToString(ed25519.Sign(storeSigningKey, []byte(storeSignedMessage(item.Id, item.Kind, p.Meta.Version, p.Sha256))))
	p.At = time.Now().UnixMilli()

	firstRelease := item.Live == nil
	oldLive := ""
	if item.Live != nil {
		oldLive = item.Live.Sha256
	}
	item.Live, item.Pending = p, nil
	item.Status = "live"
	item.ReviewNote = note
	dropCode(c, item, oldLive)
	if err := saveStoreItem(c, item); err != nil {
		panic(err)
	}

	go notifyApproved(*item, firstRelease)
	return c.JSON(item)
}

// POST /v1/store/admin/:id/reject turns down the pending version
func POSTStoreReject(c *fiber.Ctx) error {
	item, note, err := reviewBody(c)
	if err != nil {
		panic(err)
	}
	if item == nil || item.Pending == nil {
		return c.Status(404).JSON(fiber.Map{"error": "Nothing waiting for review"})
	}
	sha := item.Pending.Sha256
	item.Pending = nil
	item.Status = "rejected"
	if item.Live != nil {
		// The update was rejected; the approved version stays in the store
		item.Status = "live"
	}
	item.ReviewNote = note
	dropCode(c, item, sha)
	if err := saveStoreItem(c, item); err != nil {
		panic(err)
	}
	return c.JSON(item)
}

// POST /v1/store/admin/:id/remove takes an approved item out of the store
func POSTStoreRemove(c *fiber.Ctx) error {
	item, note, err := reviewBody(c)
	if err != nil {
		panic(err)
	}
	if item == nil {
		return c.Status(404).JSON(fiber.Map{"error": "Not found"})
	}
	sha := ""
	if item.Live != nil {
		sha = item.Live.Sha256
	}
	item.Live = nil
	item.Status = "removed"
	item.ReviewNote = note
	dropCode(c, item, sha)
	if err := saveStoreItem(c, item); err != nil {
		panic(err)
	}
	return c.JSON(item)
}

// DELETE /v1/store/admin/:id deletes an item completely
func DELETEStoreAdmin(c *fiber.Ctx) error {
	item, err := getStoreItem(c, c.Params("id"))
	if err != nil {
		panic(err)
	}
	if item == nil {
		return c.Status(404).JSON(fiber.Map{"error": "Not found"})
	}
	deleteStoreItem(c, item)
	return c.SendStatus(204)
}

// #endregion

// #region discord posts (through the server bot, if BOT_TOKEN is set)

func discordAPI(method, path string, body any, out any) error {
	if storeBotToken == "" {
		return nil
	}
	r := req.R().SetHeader("Authorization", "Bot "+storeBotToken)
	if body != nil {
		r.SetBodyJsonMarshal(body)
	}
	if out != nil {
		r.SetSuccessResult(out)
	}
	res, err := r.Send(method, "https://discord.com/api/v10"+path)
	if err != nil {
		return err
	}
	if res.IsErrorState() {
		return fmt.Errorf("discord %s %s: %s", method, path, res.Status)
	}
	return nil
}

func permissionText(perms []string) string {
	if len(perms) == 0 {
		return "None"
	}
	return "`" + strings.Join(perms, "` `") + "`"
}

func notifyReview(item *storeItem, update bool) {
	if storeReviewChan == "" {
		return
	}
	p := item.Pending
	title := "New " + item.Kind + ": " + p.Meta.Name + " v" + p.Meta.Version
	if update {
		title = "Update: " + p.Meta.Name + " " + item.Live.Meta.Version + " → " + p.Meta.Version
	}
	fields := []fiber.Map{
		{"name": "By", "value": fmt.Sprintf("<@%s> (%s)", item.Author.Id, item.Author.Name), "inline": true},
		{"name": "Size", "value": fmt.Sprintf("%.1f KB", float64(p.Size)/1024), "inline": true},
	}
	if item.Kind == "plugin" {
		fields = append(fields, fiber.Map{"name": "Permissions", "value": permissionText(p.Meta.Permissions)})
		if len(p.Meta.Network) > 0 {
			fields = append(fields, fiber.Map{"name": "Network", "value": "`" + strings.Join(p.Meta.Network, "` `") + "`"})
		}
	}
	if p.Notes != "" {
		fields = append(fields, fiber.Map{"name": "Notes", "value": clip(p.Notes, 1000)})
	}
	err := discordAPI("POST", "/channels/"+storeReviewChan+"/messages", fiber.Map{
		"embeds": []fiber.Map{{
			"title":       clip(title, 250),
			"url":         storeSiteUrl + "/store/admin#" + item.Id,
			"description": p.Meta.Description,
			"color":       0xf59e0b,
			"fields":      fields,
			"thumbnail":   fiber.Map{"url": item.Author.Avatar},
		}},
		"allowed_mentions": fiber.Map{"parse": []string{}},
	}, nil)
	if err != nil {
		fmt.Println("store review post:", err)
	}
}

func notifyApproved(item storeItem, first bool) {
	l := item.Live
	if !first {
		if storeReviewChan != "" {
			if err := discordAPI("POST", "/channels/"+storeReviewChan+"/messages", fiber.Map{
				"content":          fmt.Sprintf("✅ Approved **%s** v%s", l.Meta.Name, l.Meta.Version),
				"allowed_mentions": fiber.Map{"parse": []string{}},
			}, nil); err != nil {
				fmt.Println("store approve post:", err)
			}
		}
		return
	}

	forum := storePluginForum
	if item.Kind == "theme" {
		forum = storeThemeForum
	}
	if forum == "" {
		return
	}

	// Tag the post "In the store" if the forum has that tag
	var channel struct {
		AvailableTags []struct {
			Id   string `json:"id"`
			Name string `json:"name"`
		} `json:"available_tags"`
	}
	tags := []string{}
	if discordAPI("GET", "/channels/"+forum, nil, &channel) == nil {
		for _, t := range channel.AvailableTags {
			if t.Name == "In the store" {
				tags = append(tags, t.Id)
			}
		}
	}

	where, page := "Settings → RustCord → Plugins → Community", "/plugins/community/"
	if item.Kind == "theme" {
		where, page = "Settings → RustCord → Themes → Community", "/themes/"
	}
	err := discordAPI("POST", "/channels/"+forum+"/threads", fiber.Map{
		"name":         clip(l.Meta.Name, 90),
		"applied_tags": tags,
		"message": fiber.Map{
			"embeds": []fiber.Map{{
				"title":       l.Meta.Name + " is out",
				"url":         storeSiteUrl + page + item.Id,
				"description": l.Meta.Description + "\n\nInstall it from **" + where + "**.",
				"color":       0x8b5cf6,
				"author":      fiber.Map{"name": item.Author.Name, "icon_url": item.Author.Avatar},
				"footer":      fiber.Map{"text": "v" + l.Meta.Version + " · reviewed and signed"},
			}},
			"allowed_mentions": fiber.Map{"parse": []string{}},
		},
	}, nil)
	if err != nil {
		fmt.Println("store showcase post:", err)
	}
}

// #endregion
