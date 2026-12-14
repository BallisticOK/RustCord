/*
 * RustCord, a Discord client mod
 * Copyright (c) 2026 RustCord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

export interface CustomPluginMeta {
    name: string;
    description: string;
    version: string;
    author: string;
    website?: string;
    permissions: string[];
    network: string[];
}

export interface PermissionInfo {
    label: string;
    risk: "low" | "medium" | "high";
}

/** Everything a custom plugin can ask for. Anything not listed here doesn't exist for plugins */
export const PERMISSIONS: Record<string, PermissionInfo> = {
    "notifications": { label: "Show notifications", risk: "low" },
    "styles": { label: "Change how Discord looks with CSS", risk: "low" },
    "commands": { label: "Add slash commands", risk: "low" },
    "ui.buttons": { label: "Add buttons to the chat bar, message hover bar and right-click menus", risk: "low" },
    "ui.modals": { label: "Open pop-up windows", risk: "low" },
    "users.read": { label: "See public profile info of users, like names and avatars", risk: "medium" },
    "channels.read": { label: "See which server and channel you have open, and their names", risk: "medium" },
    "messages.read": { label: "Read messages in the channels you open", risk: "high" },
    "ui.messages": { label: "Show extra content under messages, which lets it read those messages", risk: "high" },
    "messages.intercept": { label: "Read and change your messages before they're sent", risk: "high" },
    "messages.send": { label: "Send messages as you", risk: "high" },
    "network": { label: "Connect to the internet, only to the sites listed below", risk: "high" }
};

const HOST_PATTERN = /^(\*\.)?[a-z0-9-]+(\.[a-z0-9-]+)+$/i;
const list = (value = "") => value.split(/[\s,]+/).map(s => s.trim()).filter(Boolean);

/**
 * Reads the JSDoc header at the top of a .plugin.js file, the same format BetterDiscord uses:
 *
 * ```js
 * /**
 *  * @name MyPlugin
 *  * @description Does a thing
 *  * @version 1.0.0
 *  * @author You
 *  * @permissions messages.read, commands
 *  * @network api.example.com
 *  *\/
 * ```
 */
export function parseMeta(code: string, fileName: string): CustomPluginMeta {
    const header = code.match(/^\s*\/\*\*([\s\S]*?)\*\//)?.[1] ?? "";
    const tags: Record<string, string> = {};
    for (const [, key, value] of header.matchAll(/^\s*\*?\s*@(\w+)[ \t]+(.+?)\s*$/gm)) {
        tags[key.toLowerCase()] = value;
    }

    return {
        name: tags.name || fileName.replace(/\.plugin\.js$/, ""),
        description: tags.description ?? "",
        version: tags.version ?? "0.0.0",
        author: tags.author ?? "Unknown",
        website: tags.website,
        permissions: list(tags.permissions).filter(p => p in PERMISSIONS),
        network: list(tags.network).map(h => h.toLowerCase()).filter(h => HOST_PATTERN.test(h))
    };
}
