import { Events } from "discord.js";

import { handleCommand } from "../handlers/commands.js";
import { handleComponent } from "../handlers/components.js";

export default {
    name: Events.InteractionCreate,
    async execute(interaction) {
        if (!interaction.inGuild()) return;
        if (interaction.isChatInputCommand() || interaction.isAutocomplete()) return handleCommand(interaction);
        if (interaction.isButton() || interaction.isAnySelectMenu()) return handleComponent(interaction);
    }
};
