/*
 * RustCord, a Discord client mod
 * Copyright (c) 2026 RustCord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import "./styles.css";

import { definePluginSettings } from "@api/Settings";
import ErrorBoundary from "@components/ErrorBoundary";
import { Devs } from "@utils/constants";
import definePlugin, { OptionType } from "@utils/types";
import { ReadStateStore, useStateFromStores } from "@webpack/common";

const settings = definePluginSettings({
    showMentionCount: {
        type: OptionType.BOOLEAN,
        description: "Show mention count badge on channels",
        default: true
    },
    showUnreadDot: {
        type: OptionType.BOOLEAN,
        description: "Show a colored dot for unread channels (even without mentions)",
        default: true
    }
});

function UnreadBadge({ channelId }: { channelId: string; }) {
    const { mentionCount, hasUnread } = useStateFromStores(
        [ReadStateStore],
        () => ({
            mentionCount: ReadStateStore.getMentionCount(channelId),
            hasUnread: ReadStateStore.hasUnread(channelId)
        })
    );

    if (mentionCount > 0 && settings.store.showMentionCount) {
        return <span className="rc-channel-activity-badge">{mentionCount > 99 ? "99+" : mentionCount}</span>;
    }

    if (hasUnread && settings.store.showUnreadDot) {
        return <span className="rc-channel-activity-dot" />;
    }

    return null;
}

export default definePlugin({
    name: "ChannelActivity",
    authors: [Devs.BallisticOK],
    description: "Shows unread message counts and mention badges on channel list items",
    tags: ["Chat", "Activity", "Notifications"],
    settings,

    patches: [
        {
            find: ".CHANNEL_ICON_ACTIVE_EXPERIMENT",
            replacement: {
                match: /(?<=className:\i\.name,children:)(\i)/,
                replace: "[$1,$self.renderBadge(arguments[0]?.channel?.id)]"
            }
        }
    ],

    renderBadge: ErrorBoundary.wrap(({ channelId }: { channelId?: string; }) => {
        if (!channelId) return null;
        return <UnreadBadge channelId={channelId} />;
    }, { noop: true })
});
