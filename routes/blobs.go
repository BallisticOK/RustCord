package routes

import (
	"time"

	"github.com/gofiber/fiber/v2"
	"github.com/redis/go-redis/v9"

	g "github.com/ballisticok/rustcord-cloud/globals"
	"github.com/ballisticok/rustcord-cloud/util"
)

// Private per-user blobs that work like settings sync: a full backup ("backup") and synced message
// drafts ("drafts"). The client compresses them; the server only stores bytes and a timestamp.

var BlobKinds = []string{"backup", "drafts"}

func blobKey(kind, userId string) string {
	return kind + ":" + util.Hash(g.PEPPER_SETTINGS+kind+userId)
}

func HEADBlob(kind string) fiber.Handler {
	return func(c *fiber.Ctx) error {
		userId := c.Context().UserValue("userId").(string)

		written, err := g.RDB.HGet(c.Context(), blobKey(kind, userId), "written").Result()
		if err == redis.Nil {
			return c.Status(404).Send(nil)
		} else if err != nil {
			panic(err)
		}

		c.Set("ETag", written)
		return c.SendStatus(204)
	}
}

func GETBlob(kind string) fiber.Handler {
	return func(c *fiber.Ctx) error {
		userId := c.Context().UserValue("userId").(string)

		values, err := g.RDB.HMGet(c.Context(), blobKey(kind, userId), "value", "written").Result()
		if err != nil {
			panic(err)
		}
		if values[0] == nil {
			return c.Status(404).Send(nil)
		}

		written := values[1].(string)
		if c.Get("if-none-match") == written {
			return c.SendStatus(304)
		}

		c.Set("Content-Type", "application/octet-stream")
		c.Set("ETag", written)
		return c.Send([]byte(values[0].(string)))
	}
}

func PUTBlob(kind string, limit func() int) fiber.Handler {
	return func(c *fiber.Ctx) error {
		if c.Get("Content-Type") != "application/octet-stream" {
			return c.Status(415).JSON(&fiber.Map{"error": "Content type must be application/octet-stream"})
		}
		if len(c.Body()) > limit() {
			return c.Status(413).JSON(&fiber.Map{"error": "Too large"})
		}

		userId := c.Context().UserValue("userId").(string)
		now := time.Now().UnixMilli()

		if err := g.RDB.HSet(c.Context(), blobKey(kind, userId), map[string]interface{}{
			"value":   c.Body(),
			"written": now,
		}).Err(); err != nil {
			panic(err)
		}

		return c.JSON(&fiber.Map{"written": now})
	}
}

func DELETEBlob(kind string) fiber.Handler {
	return func(c *fiber.Ctx) error {
		userId := c.Context().UserValue("userId").(string)
		g.RDB.Del(c.Context(), blobKey(kind, userId))
		return c.SendStatus(204)
	}
}
