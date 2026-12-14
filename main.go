// RustCord Cloud, the API for the RustCord client mod
// Copyright (C) 2023 Vendicated and contributors
//
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.
//
// This program is distributed in the hope that it will be useful,
// but WITHOUT ANY WARRANTY; without even the implied warranty of
// MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
// GNU Affero General Public License for more details.
//
// You should have received a copy of the GNU Affero General Public License
// along with this program.  If not, see <https://www.gnu.org/licenses/>.

package main

import (
	"context"
	"encoding/base64"
	"os"
	"strconv"
	"strings"
	"time"

	"github.com/ansrivas/fiberprometheus/v2"
	"github.com/gofiber/fiber/v2"
	"github.com/gofiber/fiber/v2/middleware/cors"
	"github.com/gofiber/fiber/v2/middleware/logger"
	"github.com/prometheus/client_golang/prometheus"
	"github.com/prometheus/client_golang/prometheus/promauto"
	"github.com/redis/go-redis/v9"

	g "github.com/ballisticok/rustcord-cloud/globals"
	"github.com/ballisticok/rustcord-cloud/routes"
	"github.com/ballisticok/rustcord-cloud/util"
)

func requireAuth(c *fiber.Ctx) error {
	authToken := c.Get("Authorization")

	if authToken == "" {
		return c.Status(401).JSON(&fiber.Map{
			"error": "Missing authorization",
		})
	}

	// decode base64 token and split by:
	// token[0] = secret
	// token[1] = user id
	token, err := base64.StdEncoding.DecodeString(authToken)

	if err != nil {
		return c.Status(401).JSON(&fiber.Map{
			"error": "Invalid authorization",
		})
	}

	tokenStr := string(token)
	tokenSplit := strings.Split(tokenStr, ":")

	if len(tokenSplit) != 2 {
		return c.Status(401).JSON(&fiber.Map{
			"error": "Invalid authorization",
		})
	}

	secret := tokenSplit[0]
	userId := tokenSplit[1]

	if g.ALLOWED_USERS != nil && c.Path() != "/v1" && c.Method() != "DELETE" && !g.ALLOWED_USERS[userId] {
		return c.Status(403).JSON(&fiber.Map{
			"error": "User is not whitelisted",
		})
	}

	storedSecret, err := g.RDB.Get(c.Context(), "secrets:"+util.Hash(g.PEPPER_SECRETS+userId)).Result()

	if err == redis.Nil {
		return c.Status(401).JSON(&fiber.Map{
			"error": "Invalid authorization",
		})
	} else if err != nil {
		panic(err)
	}

	if storedSecret != secret {
		return c.Status(401).JSON(&fiber.Map{
			"error": "Invalid authorization",
		})
	}

	// Banned people can still erase their own data, but nothing else
	if c.Method() != "DELETE" && routes.IsBanned(c.Context(), userId) {
		return c.Status(403).JSON(&fiber.Map{
			"error": "This account is banned from RustCord Cloud",
		})
	}

	c.Context().SetUserValue("userId", userId)

	return c.Next()
}

func main() {
	// environment
	slRaw, _ := strconv.ParseInt(os.Getenv("SIZE_LIMIT"), 10, 0)
	g.SIZE_LIMIT = int(slRaw)

	auRaw := os.Getenv("ALLOWED_USERS")
	if auRaw != "" {
		g.ALLOWED_USERS = make(map[string]bool)
		for _, userId := range strings.Split(auRaw, ",") {
			g.ALLOWED_USERS[userId] = true
		}
	}

	app := fiber.New(fiber.Config{
		ProxyHeader: os.Getenv("PROXY_HEADER"),
	})

	g.RDB = redis.NewClient(&redis.Options{
		Addr: g.REDIS_URI,
	})

	if os.Getenv("PROMETHEUS") == "true" {
		promauto.NewGaugeFunc(prometheus.GaugeOpts{
			Name: "rustcord_accounts_registered",
			Help: "The total number of accounts registered",
		}, func() float64 {
			iter := g.RDB.Scan(context.Background(), 0, "secrets:*", 0).Iterator()
			var count int64

			for iter.Next(context.Background()) {
				count++
			}

			if err := iter.Err(); err != nil {
				panic(err)
			}

			return float64(count)
		})

		prometheus := fiberprometheus.New("rustcord")
		prometheus.RegisterAt(app, "/metrics")
		app.Use(prometheus.Middleware)
	}

	app.Use(cors.New(cors.Config{
		ExposeHeaders: "ETag",
		AllowOrigins:  "https://rustcord.site,https://discord.com,https://ptb.discord.com,https://canary.discord.com,https://discordapp.com,https://ptb.discordapp.com,https://canary.discordapp.com",
	}))

	// Add the docker health endpoint before the logger middleware, such that
	// it doesn't spam the logs full with it
	app.Get("/v1", routes.GET)

	app.Use(logger.New())

	// #region settings
	app.All("/v1/settings", requireAuth)

	app.Head("/v1/settings", routes.HEADSettings)
	app.Get("/v1/settings", routes.GETSettings)
	app.Put("/v1/settings", routes.PUTSettings)
	app.Delete("/v1/settings", routes.DELETESettings)
	// #endregion

	// #region full backups and synced drafts
	// Fiber rejects bodies over 4MB anyway; compressed backups are usually far smaller
	backupLimit := func() int { return 4 * 1024 * 1024 }
	draftsLimit := func() int { return 256 * 1024 }
	for _, kind := range routes.BlobKinds {
		limit := draftsLimit
		if kind == "backup" {
			limit = backupLimit
		}
		path := "/v1/" + kind
		app.All(path, requireAuth)
		app.Head(path, routes.HEADBlob(kind))
		app.Get(path, routes.GETBlob(kind))
		app.Put(path, routes.PUTBlob(kind, limit))
		app.Delete(path, routes.DELETEBlob(kind))
	}
	// #endregion

	// #region anonymous usage stats
	app.Get("/v1/stats", routes.GETStats)
	// A few reports per address per hour is plenty for a once-a-day ping, and stops anyone padding the numbers
	statsLimiter := routes.RateLimit(6, time.Hour)
	app.Post("/v1/stats", statsLimiter, routes.StatsPaused, routes.POSTStats)
	app.Delete("/v1/stats/:id", statsLimiter, routes.DELETEStats)
	// #endregion

	// #region community badges
	app.Get("/v1/badges", routes.GETBadges)
	app.Put("/v1/badges/me", requireAuth, routes.BadgesPaused, routes.PUTMyBadge)
	app.Delete("/v1/badges/me", requireAuth, routes.DELETEMyBadge)
	// #endregion

	// #region plugin and theme store
	app.Get("/v1/store", routes.GETStore)
	app.Get("/v1/store/key", routes.GETStoreKey)
	app.Post("/v1/store/login", routes.RateLimit(20, time.Hour), routes.POSTStoreLogin)
	app.Post("/v1/store/logout", routes.POSTStoreLogout)
	app.Get("/v1/store/me", routes.RequireStoreSession, routes.GETStoreMe)
	app.Post("/v1/store/submit", routes.RateLimit(15, time.Hour), routes.SubmissionsPaused, routes.RequireStoreSession, routes.POSTStoreSubmit)
	app.Delete("/v1/store/mine/:id", routes.RequireStoreSession, routes.DELETEStoreMine)

	admin := app.Group("/v1/store/admin", routes.RequireStoreSession, routes.RequireStoreOwner, routes.AdminAudit)
	admin.Get("/items", routes.GETStoreAdminItems)
	admin.Post("/:id/approve", routes.POSTStoreApprove)
	admin.Post("/:id/reject", routes.POSTStoreReject)
	admin.Post("/:id/remove", routes.POSTStoreRemove)
	admin.Delete("/:id", routes.DELETEStoreAdmin)

	app.Get("/v1/store/:id/code", routes.GETStoreCode)
	app.Post("/v1/store/:id/install", routes.RateLimit(60, time.Hour), routes.POSTStoreInstall)
	// #endregion

	// #region admin panel and client config
	app.Get("/v1/client-config", routes.GETClientConfig)

	adminPanel := app.Group("/v1/admin", routes.RequireStoreSession, routes.RequireStoreOwner, routes.AdminAudit)
	adminPanel.Get("/overview", routes.GETAdminOverview)
	adminPanel.Get("/users/:id", routes.GETAdminUser)
	adminPanel.Delete("/users/:id/data", routes.DELETEAdminUserData)
	adminPanel.Delete("/users/:id/badge", routes.DELETEAdminUserBadge)
	adminPanel.Get("/bans", routes.GETAdminBans)
	adminPanel.Put("/bans/:id", routes.PUTAdminBan)
	adminPanel.Delete("/bans/:id", routes.DELETEAdminBan)
	adminPanel.Get("/settings", routes.GETAdminSettings)
	adminPanel.Put("/notices", routes.PUTAdminNotices)
	adminPanel.Put("/killswitch", routes.PUTAdminKillSwitch)
	adminPanel.Put("/badges", routes.PUTAdminBadges)
	adminPanel.Post("/discord", routes.POSTAdminDiscord)
	adminPanel.Get("/users", routes.GETAdminUsers)
	adminPanel.Get("/history", routes.GETAdminHistory)
	adminPanel.Get("/audit", routes.GETAdminAudit)
	adminPanel.Get("/system", routes.GETAdminSystem)
	adminPanel.Get("/flags", routes.GETAdminFlags)
	adminPanel.Put("/flags", routes.PUTAdminFlags)
	routes.StartHistory()
	// #endregion

	// #region discord oauth
	app.Get("/v1/oauth/callback", routes.GETOAuthCallback)
	app.Get("/v1/oauth/settings", routes.GETOAuthSettings)
	// #endregion

	// #region erase all
	app.Delete("/v1", requireAuth, routes.DELETE)
	// #endregion

	app.Get("/", func(c *fiber.Ctx) error {
		return c.Redirect(g.ROOT_REDIRECT, 303)
	})

	app.Listen(g.HOST + ":" + g.PORT)
}
