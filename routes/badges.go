package routes

import (
	"encoding/json"
	"sync"
	"time"

	"github.com/gofiber/fiber/v2"

	g "github.com/ballisticok/rustcord-cloud/globals"
)

// Community badges: every RustCord user who signed in to Cloud can show a "RustCord User" badge,
// plus a "Switched from Vencord" one if they came from Vencord. User ids are stored in the clear on
// purpose, since the whole point is a public list other RustCord clients can read.

const badgesKey = "badges"

// Values stored per user in the badges hash
const (
	badgeRustCord = "r"
	badgeVencord  = "v"
)

type badgeList struct {
	RustCord []string `json:"rustcord"`
	Vencord  []string `json:"vencord"`
	// Badges the owner hands out from the admin panel
	Custom []customBadge `json:"custom"`
}

var (
	badgeCache     []byte
	badgeCacheTime time.Time
	badgeCacheLock sync.Mutex
)

const badgeCacheTTL = 2 * time.Minute

func invalidateBadgeCache() {
	badgeCacheLock.Lock()
	badgeCache = nil
	badgeCacheLock.Unlock()
}

// GET /v1/badges
func GETBadges(c *fiber.Ctx) error {
	badgeCacheLock.Lock()
	defer badgeCacheLock.Unlock()

	if badgeCache == nil || time.Since(badgeCacheTime) > badgeCacheTTL {
		all, err := g.RDB.HGetAll(c.Context(), badgesKey).Result()
		if err != nil {
			panic(err)
		}

		banned := bannedSet(c.Context())
		list := badgeList{RustCord: []string{}, Vencord: []string{}, Custom: getCustomBadges(c.Context())}
		for userId, kind := range all {
			if banned[userId] {
				continue
			}
			list.RustCord = append(list.RustCord, userId)
			if kind == badgeVencord {
				list.Vencord = append(list.Vencord, userId)
			}
		}

		data, err := json.Marshal(list)
		if err != nil {
			panic(err)
		}
		badgeCache = data
		badgeCacheTime = time.Now()
	}

	c.Set("Content-Type", "application/json")
	c.Set("Cache-Control", "public, max-age=120")
	// Public data, also shown on rustcord.site
	c.Set("Access-Control-Allow-Origin", "*")
	return c.Send(badgeCache)
}

// PUT /v1/badges/me
func PUTMyBadge(c *fiber.Ctx) error {
	userId := c.Context().UserValue("userId").(string)

	var body struct {
		Vencord bool `json:"vencord"`
	}
	if len(c.Body()) > 0 {
		if err := c.BodyParser(&body); err != nil {
			return c.Status(400).JSON(&fiber.Map{"error": "Invalid body"})
		}
	}

	kind := badgeRustCord
	if body.Vencord {
		kind = badgeVencord
	}

	if err := g.RDB.HSet(c.Context(), badgesKey, userId, kind).Err(); err != nil {
		panic(err)
	}
	invalidateBadgeCache()

	return c.SendStatus(204)
}

// DELETE /v1/badges/me
func DELETEMyBadge(c *fiber.Ctx) error {
	userId := c.Context().UserValue("userId").(string)
	RemoveBadge(c, userId)
	return c.SendStatus(204)
}

func RemoveBadge(c *fiber.Ctx, userId string) {
	g.RDB.HDel(c.Context(), badgesKey, userId)
	invalidateBadgeCache()
}
