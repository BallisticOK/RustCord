// /remindme storage and timer. Reminders survive restarts (saved in DATA_DIR).

import { createLogger } from "../lib/logger.js";
import { load, save } from "../lib/storage.js";

const log = createLogger("reminders");
let list = load("reminders", []);
let client;

export function addReminder(r) {
    if (list.filter(x => x.userId === r.userId).length >= 10) return false;
    list.push(r);
    save("reminders", list);
    return true;
}

async function tick() {
    const now = Date.now();
    const due = list.filter(r => r.at <= now);
    if (!due.length) return;
    list = list.filter(r => r.at > now);
    save("reminders", list);
    for (const r of due) {
        const channel = await client.channels.fetch(r.channelId).catch(() => null);
        const content = `⏰ <@${r.userId}>, you asked me to remind you: ${r.text}`;
        const sent = await channel?.send({ content, allowedMentions: { users: [r.userId] } }).catch(() => null);
        if (!sent) await client.users.send(r.userId, content).catch(err => log.warn("could not deliver reminder:", err.message));
    }
}

export function startReminders(c) {
    client = c;
    setInterval(() => tick().catch(err => log.error(err)), 20_000);
    tick().catch(() => { });
}
