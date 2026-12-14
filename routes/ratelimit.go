package routes

import (
	"sync"
	"time"

	"github.com/gofiber/fiber/v2"
)

// RateLimit allows each client address max requests per window. Kept in memory, so it resets on restart.
func RateLimit(max int, window time.Duration) fiber.Handler {
	var lock sync.Mutex
	hits := map[string][]time.Time{}
	lastSweep := time.Now()

	return func(c *fiber.Ctx) error {
		ip := c.IP()
		now := time.Now()

		lock.Lock()
		// Drop old addresses now and then so the map doesn't grow forever
		if now.Sub(lastSweep) > window {
			for key, times := range hits {
				if now.Sub(times[len(times)-1]) > window {
					delete(hits, key)
				}
			}
			lastSweep = now
		}

		recent := hits[ip][:0]
		for _, t := range hits[ip] {
			if now.Sub(t) < window {
				recent = append(recent, t)
			}
		}
		allowed := len(recent) < max
		if allowed {
			recent = append(recent, now)
		}
		hits[ip] = recent
		lock.Unlock()

		if !allowed {
			return c.Status(429).JSON(&fiber.Map{"error": "Too many requests"})
		}
		return c.Next()
	}
}
