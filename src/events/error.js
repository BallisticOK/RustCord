import { Events } from "discord.js";

import { createLogger } from "../lib/logger.js";

const log = createLogger("client");

export default {
    name: Events.Error,
    execute(err) {
        log.error(err);
    }
};
