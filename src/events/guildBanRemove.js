import { Events } from "discord.js";

import { embed, modLog } from "../lib/util.js";

export default {
    name: Events.GuildBanRemove,
    execute(ban) {
        return modLog(ban.guild, embed()
            .setColor(0x22c55e)
            .setAuthor({ name: `${ban.user.tag} was unbanned`, iconURL: ban.user.displayAvatarURL() })
            .setFooter({ text: `ID ${ban.user.id}` }));
    }
};
