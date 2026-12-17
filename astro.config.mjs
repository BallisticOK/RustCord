import mdx from "@astrojs/mdx";
import sitemap from "@astrojs/sitemap";
import svelte from "@astrojs/svelte";
import { defineConfig } from "astro/config";

// The Docker image builds with a placeholder and swaps in your real address when the container starts.
const site = process.env.SITE_URL || "https://rustcord-site-url.invalid";

// https://astro.build/config
export default defineConfig({
    site,
    markdown: {
        shikiConfig: {
            theme: "css-variables"
        }
    },
    integrations: [mdx(), sitemap({ filter: page => !/\/(_|theme-preview)\/$/.test(page) }), svelte()],
    output: "static",
    build: {
        format: "directory"
    }
});
