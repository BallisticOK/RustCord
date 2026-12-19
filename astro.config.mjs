import mdx from "@astrojs/mdx";
import sitemap from "@astrojs/sitemap";
import svelte from "@astrojs/svelte";
import { defineConfig } from "astro/config";

// The Docker image builds with a placeholder and swaps in your real address when the container starts.
const site = process.env.SITE_URL || "https://rustcord-site-url.invalid";

// Pages that should not show up in search results. They also have a noindex tag.
const PRIVATE_PAGES = /\/(_|theme-preview|admin|auth\/callback|store|store\/(admin|callback))\/$/;

// https://astro.build/config
export default defineConfig({
    site,
    markdown: {
        shikiConfig: {
            theme: "css-variables"
        }
    },
    integrations: [mdx(), sitemap({ filter: page => !PRIVATE_PAGES.test(page) }), svelte()],
    output: "static",
    build: {
        format: "directory"
    }
});
