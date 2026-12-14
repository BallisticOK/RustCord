import { Events } from "discord.js";

import { embed, modLog } from "../lib/util.js";

export default {
    name: Events.GuildBanAdd,
    execute(ban) {
        return modLog(ban.guild, embed()
            .setColor(0xef4444)
            .setAuthor({ name: `${ban.user.tag} was banned`, iconURL: ban.user.displayAvatarURL() })
            .setDescription(`${ban.user}${ban.reason ? `\n**Reason:** ${ban.reason}` : ""}`)
            .setFooter({ text: `ID ${ban.user.id}` }));
    }
};
