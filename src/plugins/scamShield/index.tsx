/*
 * RustCord, a Discord client mod
 * Copyright (c) 2026 RustCord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import "./styles.css";

import * as DataStore from "@api/DataStore";
import { showNotification } from "@api/Notifications";
import { definePluginSettings } from "@api/Settings";
import { Button, TextButton } from "@components/Button";
import ErrorBoundary from "@components/ErrorBoundary";
import { Paragraph } from "@components/Paragraph";
import { Message, RenderModalProps } from "@rustcord/discord-types";
import { Devs } from "@utils/constants";
import { copyWithToast } from "@utils/discord";
import definePlugin, { OptionType } from "@utils/types";
import { ChannelStore, MessageStore, Modal, NavigationRouter, openModal, RelationshipStore, showToast, useEffect, UserStore, useState } from "@webpack/common";

import { FriendIdentity, messageFingerprint, RiskLevel, ScamVerdict, scoreMessage, shouldAssessEdit, snowflakeCreatedAt } from "./scoring";

interface WarningRecord {
    messageId: string;
    channelId: string;
    authorId: string;
    level: RiskLevel;
    score: number;
    reasons: string[];
    at: number;
}

const WARNINGS_KEY = "ScamShield_warnings";
const DISMISSED_KEY = "ScamShield_dismissed";
const MAX_RECORDS = 100;

// Score needed before a badge shows, per sensitivity setting. Low risk stays quiet unless strict.
const THRESHOLDS: Record<string, number> = { relaxed: 60, balanced: 35, strict: 15 };

// messageId -> fingerprint of the dismissed content; edits change the fingerprint
const dismissed = new Map<string, string>();
// Last fingerprint assessed per message, so edits are reassessed once per change
const lastAssessed = new Map<string, string>();
let warnings: WarningRecord[] = [];

function rememberAssessed(message: Message) {
    lastAssessed.delete(message.id);
    lastAssessed.set(message.id, fingerprintOf(message));
    while (lastAssessed.size > 500) lastAssessed.delete(lastAssessed.keys().next().value!);
}

const settings = definePluginSettings({
    sensitivity: {
        type: OptionType.SELECT,
        description: "How eager Scam Shield is to warn. Balanced only flags medium and high risk messages",
        options: [
            { label: "Relaxed (high risk only)", value: "relaxed" },
            { label: "Balanced (recommended)", value: "balanced", default: true },
            { label: "Strict (also low risk)", value: "strict" }
        ] as const
    },
    scanDMs: {
        type: OptionType.BOOLEAN,
        description: "Scan direct messages",
        default: true
    },
    scanServers: {
        type: OptionType.BOOLEAN,
        description: "Scan server channels",
        default: true
    },
    notifyHighRisk: {
        type: OptionType.BOOLEAN,
        description: "Show a notification when a high risk message arrives",
        default: true
    },
    trustedSenders: {
        type: OptionType.STRING,
        multiline: true,
        description: "User ids to never warn about, one per line",
        default: ""
    },
    trustedDomains: {
        type: OptionType.STRING,
        multiline: true,
        description: "Domains to always trust, one per line (e.g. my-community.example)",
        default: ""
    },
    recentWarnings: {
        type: OptionType.COMPONENT,
        component: RecentWarnings
    }
});

const splitLines = (text: string) => text.split(/[\s,]+/).map(s => s.trim()).filter(Boolean);

function friendIdentities(): FriendIdentity[] {
    return RelationshipStore.getFriendIDs().map(id => {
        const user = UserStore.getUser(id);
        return {
            id,
            names: [user?.username, user?.globalName, RelationshipStore.getNickname(id)].filter(Boolean) as string[],
            avatar: user?.avatar
        };
    });
}

const fingerprintOf = (message: Message) =>
    messageFingerprint(message.content ?? "", message.attachments?.map(a => a.filename) ?? []);

function verdictFor(message: Message): ScamVerdict | null {
    try {
        if (!message?.author) return null;
        // Dismissed warnings stay dismissed only while the message is unchanged
        if (dismissed.get(message.id) === fingerprintOf(message)) return null;
        if (message.author.id === UserStore.getCurrentUser()?.id) return null;
        if (splitLines(settings.store.trustedSenders).includes(message.author.id)) return null;

        const channel = ChannelStore.getChannel(message.channel_id);
        const isDM = !channel?.guild_id;
        if (isDM && !settings.store.scanDMs) return null;
        if (!isDM && !settings.store.scanServers) return null;

        return scoreMessage({
            content: message.content ?? "",
            attachmentNames: message.attachments?.map(a => a.filename) ?? [],
            authorId: message.author.id,
            authorNames: [message.author.username, message.author.globalName].filter(Boolean) as string[],
            authorAvatar: message.author.avatar,
            accountCreatedAt: snowflakeCreatedAt(message.author.id),
            isFriend: RelationshipStore.isFriend(message.author.id),
            isBot: message.author.bot,
            isDM,
            friends: friendIdentities(),
            trustedDomains: splitLines(settings.store.trustedDomains)
        });
    } catch {
        return null;
    }
}

const isFlagged = (verdict: ScamVerdict | null): verdict is ScamVerdict =>
    !!verdict && verdict.score >= (THRESHOLDS[settings.store.sensitivity as string] ?? 35);

async function recordWarning(message: Message, verdict: ScamVerdict) {
    warnings = warnings.filter(w => w.messageId !== message.id);
    warnings = [{
        messageId: message.id,
        channelId: message.channel_id,
        authorId: message.author.id,
        level: verdict.level,
        score: verdict.score,
        reasons: verdict.reasons,
        at: Date.now()
    }, ...warnings].slice(0, MAX_RECORDS);
    await DataStore.set(WARNINGS_KEY, warnings);
}

async function persistDismissed() {
    await DataStore.set(DISMISSED_KEY, [...dismissed.entries()].slice(-MAX_RECORDS));
}

async function dismiss(message: Message) {
    dismissed.set(message.id, fingerprintOf(message));
    await persistDismissed();
}

function trustSender(authorId: string) {
    const current = splitLines(settings.store.trustedSenders);
    if (!current.includes(authorId))
        settings.store.trustedSenders = [...current, authorId].join("\n");
    showToast({ text: "Sender trusted. Scam Shield will not warn about them again.", variant: "success" });
}

function trustDomain(domain: string) {
    const current = splitLines(settings.store.trustedDomains);
    if (!current.includes(domain))
        settings.store.trustedDomains = [...current, domain].join("\n");
    showToast({ text: `Trusted ${domain}`, variant: "success" });
}

function WarningModal({ message, verdict, modalProps }: { message: Message; verdict: ScamVerdict; modalProps: RenderModalProps; }) {
    const suspiciousLinks = verdict.links.filter(l => l.suspicious);
    return (
        <Modal {...modalProps} title={`Scam Shield: ${verdict.level} risk`} size="md">
            <Paragraph>
                This message scored {verdict.score} on Scam Shield's local checks. Nothing was sent anywhere to check it.
            </Paragraph>
            <ul className="vc-scam-shield-reasons">
                {verdict.reasons.map(reason => <li key={reason}>{reason}</li>)}
            </ul>
            {!!suspiciousLinks.length && <>
                <Paragraph>Suspicious links in this message:</Paragraph>
                <ul className="vc-scam-shield-reasons">
                    {suspiciousLinks.map(link => (
                        <li key={link.url}>
                            <strong>{link.domain}</strong>{" "}
                            <TextButton onClick={() => copyWithToast(link.url, "Link copied")}>Copy link</TextButton>{" "}
                            <TextButton onClick={() => trustDomain(link.domain)}>Trust domain</TextButton>
                        </li>
                    ))}
                </ul>
                <Paragraph>Do not open these unless you are sure they are genuine. Real Discord staff will never ask for your password, token or a QR scan.</Paragraph>
            </>}
            <div className="vc-scam-shield-actions">
                <Button size="small" onClick={() => { void dismiss(message); modalProps.onClose(); }}>Mark as safe</Button>
                <Button size="small" variant="secondary" onClick={() => { trustSender(message.author.id); modalProps.onClose(); }}>Trust sender</Button>
                <Button size="small" variant="secondary" onClick={modalProps.onClose}>Close</Button>
            </div>
        </Modal>
    );
}

function notifyHighRisk(message: Message, verdict: ScamVerdict) {
    if (verdict.level !== "high" || !settings.store.notifyHighRisk) return;
    const channel = ChannelStore.getChannel(message.channel_id);
    showNotification({
        title: "Scam Shield: high risk message",
        body: verdict.reasons[0] ?? "A message looks like a scam.",
        onClick: () => NavigationRouter.transitionTo(`/channels/${channel?.guild_id ?? "@me"}/${message.channel_id}/${message.id}`)
    });
}

function RecentWarnings() {
    const [records, setRecords] = useState<WarningRecord[]>(warnings);
    useEffect(() => {
        DataStore.get<WarningRecord[]>(WARNINGS_KEY).then(saved => setRecords(saved ?? []));
    }, []);

    if (!records.length)
        return <Paragraph>No warnings yet. Flagged messages will be listed here (reasons only, never message content).</Paragraph>;

    return (
        <div>
            {records.slice(0, 20).map(record => (
                <div key={record.messageId} className="vc-scam-shield-record">
                    <strong className={`vc-scam-shield-${record.level}`}>{record.level} risk</strong>
                    {" · "}{new Date(record.at).toLocaleString()}
                    <div>{record.reasons.join(" ")}</div>
                    <TextButton onClick={() => {
                        const channel = ChannelStore.getChannel(record.channelId);
                        NavigationRouter.transitionTo(`/channels/${channel?.guild_id ?? "@me"}/${record.channelId}/${record.messageId}`);
                    }}>Jump to message</TextButton>
                </div>
            ))}
            <Button size="small" variant="secondary" onClick={async () => {
                warnings = [];
                setRecords([]);
                await DataStore.del(WARNINGS_KEY);
            }}>Clear warning history</Button>
        </div>
    );
}

export default definePlugin({
    name: "ScamShield",
    description: "Warns about likely Discord scams (fake Nitro, QR login, lookalike links, impersonators) with plain-English reasons. All checks run locally",
    tags: ["Privacy", "Utility"],
    authors: [Devs.sudonothere],
    settings,

    async start() {
        warnings = await DataStore.get<WarningRecord[]>(WARNINGS_KEY) ?? [];
        // Older versions stored bare message ids; those get an empty
        // fingerprint so any edit reassesses them
        const saved = await DataStore.get<Array<string | [string, string]>>(DISMISSED_KEY) ?? [];
        for (const entry of saved)
            if (Array.isArray(entry)) dismissed.set(entry[0], entry[1]);
            else dismissed.set(entry, "");
    },

    flux: {
        MESSAGE_CREATE({ message, optimistic }: { message: Message; optimistic: boolean; }) {
            if (optimistic) return;
            rememberAssessed(message);
            const verdict = verdictFor(message);
            if (!isFlagged(verdict)) return;
            void recordWarning(message, verdict);
            notifyHighRisk(message, verdict);
        },

        // All edited messages are reassessed, so a benign message edited
        // into a high-risk scam still notifies. Unchanged content (embed
        // loads) and unchanged dismissals are skipped to avoid spam.
        MESSAGE_UPDATE({ message }: { message: Message; }) {
            try {
                if (!message?.id) return;
                const full: Message = MessageStore.getMessage(message.channel_id, message.id) ?? message;
                if (!full.author) return;
                if (!shouldAssessEdit(lastAssessed.get(message.id), dismissed.get(message.id), full.content ?? "", full.attachments?.map(a => a.filename) ?? []))
                    return;
                rememberAssessed(full);
                if (dismissed.has(message.id)) {
                    dismissed.delete(message.id);
                    void persistDismissed();
                }
                const verdict = verdictFor(full);
                if (!isFlagged(verdict)) return;
                void recordWarning(full, verdict);
                notifyHighRisk(full, verdict);
            } catch { /* never break message updates */ }
        }
    },

    renderMessageAccessory(props) {
        const message: Message = props.message;
        const verdict = verdictFor(message);
        if (!isFlagged(verdict)) return null;

        return (
            <ErrorBoundary noop>
                <button
                    className={`vc-scam-shield-badge vc-scam-shield-${verdict.level}`}
                    onClick={() => openModal(modalProps => (
                        <ErrorBoundary>
                            <WarningModal message={message} verdict={verdict} modalProps={modalProps} />
                        </ErrorBoundary>
                    ))}
                >
                    🛡 Scam Shield: {verdict.level} risk — tap for why
                </button>
            </ErrorBoundary>
        );
    }
});
