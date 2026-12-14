import { Events } from "discord.js";

import { config } from "../config.js";
import { embed, modLog, ts } from "../lib/util.js";
import { getMemberRole } from "../services/members.js";

export default {
    name: Events.GuildMemberRemove,
    execute(member) {
        if (member.guild.id !== config.guildId) return;
        const roles = member.roles?.cache
            .filter(r => r.id !== member.guild.id && r.id !== getMemberRole()?.id)
            .map(r => r.name)
            .join(", ");
        return modLog(member.guild, embed()
            .setColor(0x64748b)
            .setAuthor({ name: `${member.user.tag} left`, iconURL: member.user.displayAvatarURL() })
            .setDescription(`${member}${member.joinedAt ? ` · joined ${ts(member.joinedAt)}` : ""}${roles ? `\nRoles: ${roles}` : ""}`)
            .setFooter({ text: `ID ${member.id}` }));
    }
};
