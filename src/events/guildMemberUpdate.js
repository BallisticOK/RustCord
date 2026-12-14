import { Events } from "discord.js";

import { config } from "../config.js";
import { welcome } from "../services/members.js";

export default {
    name: Events.GuildMemberUpdate,
    async execute(before, after) {
        if (after.guild.id === config.guildId && before.pending && !after.pending) await welcome(after);
    }
};
