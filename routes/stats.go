package routes

import (
	"encoding/json"
	"regexp"
	"sort"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/gofiber/fiber/v2"

	g "github.com/ballisticok/rustcord-cloud/globals"
)

// Anonymous, opt-in usage stats. Each install sends a random id (never a Discord id), its RustCord
// version and the names of its enabled plugins about once a day. Only installs seen in the last 30 days count.

const statsKey = "stats:installs"
const statsWindow = 30 * 24 * time.Hour

var (
	installIdRe  = regexp.MustCompile(`^[a-f0-9]{32}$`)
	pluginNameRe = regexp.MustCompile(`^[A-Za-z0-9_.\- ]{1,64}$`)
)

type statsEntry struct {
	Seen    int64    `json:"t"`
	Version string   `json:"v"`
	Plugins []string `json:"p"`
}

type pluginCount struct {
	Name  string `json:"name"`
	Users int    `json:"users"`
}

var (
	statsCache     []byte
	statsCacheTime time.Time
	statsCacheLock sync.Mutex
)

// POST /v1/stats
func POSTStats(c *fiber.Ctx) error {
	var body struct {
		Id      string   `json:"id"`
		Version string   `json:"version"`
		Plugins []string `json:"plugins"`
	}
	if err := c.BodyParser(&body); err != nil || !installIdRe.MatchString(body.Id) {
		return c.Status(400).JSON(&fiber.Map{"error": "Invalid body"})
	}

	entry := statsEntry{Seen: time.Now().UnixMilli(), Version: body.Version}
	if len(entry.Version) > 40 {
		entry.Version = entry.Version[:40]
	}
	for _, name := range body.Plugins {
		if len(entry.Plugins) >= 400 {
			break
		}
		if pluginNameRe.MatchString(name) {
			entry.Plugins = append(entry.Plugins, name)
		}
	}

	data, _ := json.Marshal(entry)
	if err := g.RDB.HSet(c.Context(), statsKey, body.Id, data).Err(); err != nil {
		panic(err)
	}
	return c.SendStatus(204)
}

// DELETE /v1/stats/:id, for when someone turns stats off
func DELETEStats(c *fiber.Ctx) error {
	id := c.Params("id")
	if !installIdRe.MatchString(id) {
		return c.Status(400).JSON(&fiber.Map{"error": "Invalid id"})
	}
	g.RDB.HDel(c.Context(), statsKey, id)
	return c.SendStatus(204)
}

// GET /v1/stats
func GETStats(c *fiber.Ctx) error {
	statsCacheLock.Lock()
	defer statsCacheLock.Unlock()

	if statsCache == nil || time.Since(statsCacheTime) > 10*time.Minute {
		all, err := g.RDB.HGetAll(c.Context(), statsKey).Result()
		if err != nil {
			panic(err)
		}

		cutoff := time.Now().Add(-statsWindow).UnixMilli()
		counts := map[string]int{}
		versions := map[string]int{}
		active := 0
		var stale []string

		for id, raw := range all {
			var entry statsEntry
			if json.Unmarshal([]byte(raw), &entry) != nil || entry.Seen < cutoff {
				stale = append(stale, id)
				continue
			}
			active++
			versions[entry.Version]++
			for _, p := range entry.Plugins {
				counts[p]++
			}
		}
		if len(stale) > 0 {
			g.RDB.HDel(c.Context(), statsKey, stale...)
		}

		plugins := make([]pluginCount, 0, len(counts))
		for name, n := range counts {
			plugins = append(plugins, pluginCount{name, n})
		}
		sort.Slice(plugins, func(i, j int) bool {
			if plugins[i].Users != plugins[j].Users {
				return plugins[i].Users > plugins[j].Users
			}
			return strings.ToLower(plugins[i].Name) < strings.ToLower(plugins[j].Name)
		})

		statsCache, _ = json.Marshal(fiber.Map{
			"activeInstalls": active,
			"windowDays":     int(statsWindow.Hours() / 24),
			"plugins":        plugins,
			"versions":       versions,
			"updated":        strconv.FormatInt(time.Now().UnixMilli(), 10),
		})
		statsCacheTime = time.Now()
	}

	c.Set("Content-Type", "application/json")
	c.Set("Cache-Control", "public, max-age=600")
	c.Set("Access-Control-Allow-Origin", "*")
	return c.Send(statsCache)
}
