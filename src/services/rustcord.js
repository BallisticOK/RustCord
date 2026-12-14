// Data about RustCord itself, from GitHub and RustCord Cloud, cached so commands stay fast

import { config } from "../config.js";
import { cached, fetchJson } from "../lib/util.js";

const { links } = config;

export const getPlugins = cached(() => fetchJson(links.pluginsJson), 30 * 60_000);
export const getStats = cached(() => fetchJson(`${links.cloud}/v1/stats`), 5 * 60_000);
export const getBadges = cached(() => fetchJson(`${links.cloud}/v1/badges`), 2 * 60_000);
export const getStore = cached(() => fetchJson(`${links.cloud}/v1/store`), 5 * 60_000);
export const getReleases = cached(async () => {
    const api = "https://api.github.com/repos/BallisticOK/RustCord/releases";
    const [client, installer] = await Promise.all([fetchJson(`${api}/tags/devbuild`), fetchJson(`${api}/latest`)]);
    return { client, installer };
}, 5 * 60_000);

/** Plugins people can switch on (skips the always-on internals) */
export const userPlugins = async () => (await getPlugins()).filter(p => !p.required && !p.name.endsWith("API"));
