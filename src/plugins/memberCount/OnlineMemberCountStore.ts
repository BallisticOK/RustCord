/*
 * RustCord, a Discord client mod
 * Copyright (c) 2024 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { proxyLazy } from "@utils/lazy";
import { sleep } from "@utils/misc";
import { Queue } from "@utils/Queue";
import { ChannelActionCreators, Flux, FluxDispatcher, GuildChannelStore } from "@webpack/common";

export const OnlineMemberCountStore = proxyLazy(() => {
    const preloadQueue = new Queue();

    const onlineMemberMap = new Map<string, number>();
    const pending = new Set<string>();
    const recent: number[] = [];
    const PRELOAD_GAP_MS = 1000;
    const MAX_PER_MINUTE = 20;

    class OnlineMemberCountStore extends Flux.Store {
        getCount(guildId?: string) {
            return onlineMemberMap.get(guildId!);
        }

        async _ensureCount(guildId: string) {
            if (onlineMemberMap.has(guildId)) return;

            await ChannelActionCreators.preload(guildId, GuildChannelStore.getDefaultChannel(guildId)!.id);
        }

        ensureCount(guildId?: string) {
            if (!guildId || onlineMemberMap.has(guildId) || pending.has(guildId)) return;
            pending.add(guildId);

            preloadQueue.push(async () => {
                // Each preload sends gateway requests; stay far below Discord's limit of 120 per minute
                const now = Date.now();
                while (recent.length && now - recent[0] > 60_000) recent.shift();
                if (recent.length >= MAX_PER_MINUTE) await sleep(60_000 - (now - recent[0]));
                recent.push(Date.now());

                await this._ensureCount(guildId).catch(() => { });
                pending.delete(guildId);
                await sleep(PRELOAD_GAP_MS);
            });
        }
    }

    return new OnlineMemberCountStore(FluxDispatcher, {
        GUILD_MEMBER_LIST_UPDATE({ guildId, groups }: { guildId: string, groups: { count: number; id: string; }[]; }) {
            onlineMemberMap.set(
                guildId,
                groups.reduce((total, curr) => total + (curr.id === "offline" ? 0 : curr.count), 0)
            );
        },
        ONLINE_GUILD_MEMBER_COUNT_UPDATE({ guildId, count }) {
            onlineMemberMap.set(guildId, count);
        }
    });
});
