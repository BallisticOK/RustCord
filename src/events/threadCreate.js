import { ChannelType, Events } from "discord.js";

import { config } from "../config.js";
import { createLogger } from "../lib/logger.js";
import { embed } from "../lib/util.js";

const log = createLogger("threads");
const { channels } = config;

// A short checklist on every new help, bug or idea post, so people include what's needed
const CHECKLISTS = {
    [channels.help]: [
        "Thanks for asking! While you wait, it helps to add:",
        "• Your system (Windows, macOS or Linux) and which Discord (Stable, PTB, Canary)",
        "• What you expected, and what happened instead",
        "• A screenshot, or any red errors from the console (**Ctrl+Shift+I** → Console)",
        "• If it started after an update, what `/patchhealth` shows in Discord",
        "",
        "When it's sorted, type `/solved` to close the post."
    ],
    [channels.bugs]: [
        "Thanks for the report! Please make sure it has:",
        "• Steps to make it happen again",
        "• Your system and which Discord (Stable, PTB, Canary)",
        "• Which plugins are involved, and any console errors (**Ctrl+Shift+I** → Console)",
        "",
        "A moderator will tag it once it's looked at."
    ],
    [channels.requests]: ["Thanks for the idea! Others can react with 👍 to show they want it too."]
};

export default {
    name: Events.ThreadCreate,
    async execute(thread, newlyCreated) {
        const text = CHECKLISTS[thread.parentId];
        if (!newlyCreated || !text || thread.type !== ChannelType.PublicThread) return;

        // The starter message arrives slightly after the thread itself
        await new Promise(r => setTimeout(r, 1500));
        await thread.send({ embeds: [embed().setDescription(text.join("\n"))] }).catch(err => log.error("checklist:", err.message));
    }
};
