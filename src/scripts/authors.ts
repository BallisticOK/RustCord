import type { PluginData } from "./types";

/** BallisticOK's Discord id. Plugins they wrote are "built-in"; everything else came from the community. */
export const OWNER_ID = "1095331935787679795";

export const isBuiltIn = (p: Pick<PluginData, "authors">) => p.authors.some(a => String(a.id) === OWNER_ID);
