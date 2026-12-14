import { PLUGINS_JSON_URL, PLUGIN_READMES_JSON_URL } from "./constants";
import { fetchJson } from "./fetch";
import type { PluginData, Trait } from "./types";

export async function fetchPlugins() {
    const plugins = await fetchJson<PluginData[]>(PLUGINS_JSON_URL);
    return plugins.filter(p => !p.hidden);
}

export function fetchPluginReadmes() {
    return fetchJson<Record<string, string | undefined>>(PLUGIN_READMES_JSON_URL);
}

export async function getPluginTraits(plugin: PluginData): Promise<Trait[]> {
    const traitDefinitions = [
        {
            emoji: "🔒",
            name: "This plugin is required",
            shouldShow: plugin.required
        },
        {
            emoji: "✅",
            name: "This plugin is enabled by default",
            shouldShow: plugin.enabledByDefault
        },
        {
            emoji: "💬",
            name: "This plugin has chat commands",
            shouldShow: plugin.hasCommands
        },
        {
            emoji: "🖥️",
            name: "This plugin is desktop only",
            shouldShow: plugin.target === "desktop"
        },
        {
            emoji: "🖥️",
            name: "This plugin is discord desktop only",
            shouldShow: plugin.target === "discordDesktop"
        },
        {
            emoji: "🌐",
            name: "This plugin is web only",
            shouldShow: plugin.target === "web"
        },
        {
            emoji: "🛠️",
            name: "This plugin is development build only",
            shouldShow: plugin.target === "dev"
        }
    ];

    return traitDefinitions
        .filter(trait => trait.shouldShow)
        .map(({ emoji, name }) => ({ emoji, name, shouldShow: true }));
}
