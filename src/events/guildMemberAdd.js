import { Events } from "discord.js";

import { config } from "../config.js";
import { logJoin, welcome } from "../services/members.js";

export default {
    name: Events.GuildMemberAdd,
    async execute(member) {
        if (member.guild.id !== config.guildId) return;
        await logJoin(member);
        // People who still have to accept the rules get welcomed once they do (see guildMemberUpdate)
        if (!member.pending) await welcome(member);
    }
};
