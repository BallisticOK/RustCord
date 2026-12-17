/*
 * RustCord, a Discord client mod
 * Copyright (c) 2026 RustCord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import "./styles.css";

import { definePluginSettings } from "@api/Settings";
import { Button } from "@components/Button";
import ErrorBoundary from "@components/ErrorBoundary";
import { Paragraph } from "@components/Paragraph";
import { Notice, openPluginModal, SettingRow } from "@components/settings";
import { Channel, RenderModalProps } from "@rustcord/discord-types";
import { Devs } from "@utils/constants";
import { classNameFactory } from "@utils/css";
import { copyWithToast } from "@utils/discord";
import { Logger } from "@utils/Logger";
import { useAwaiter } from "@utils/react";
import definePlugin, { OptionType, PluginNative } from "@utils/types";
import { findComponentByCodeLazy } from "@webpack";
import {
    ChannelStore, Modal, openModal, Parser, PermissionsBits, PermissionStore, RelationshipStore, Select, SelectedChannelStore, showToast,
    TextInput, useEffect, UserStore, useState
} from "@webpack/common";

import Plugins from "~plugins";

import { fetchMessages, forgetLastRead, getUnreadStart, rememberLastRead, toLines } from "./messages";
import { buildPrompt, fitLines } from "./transcript";

const Native = RustCordNative.pluginHelpers.CatchMeUp as PluginNative<typeof import("./native")>;
const HeaderBarIcon = findComponentByCodeLazy(".HEADER_BAR_BADGE_BOTTOM,", 'position:"bottom"');

const cl = classNameFactory("vc-catch-me-up-");
const logger = new Logger("CatchMeUp");

const RECENT_MESSAGES = 50;
// Small enough that a model at home can hold the whole conversation at once
const MAX_CHARS = { claude: 400_000, ollama: 20_000 };

const settings = definePluginSettings({
    provider: {
        type: OptionType.SELECT,
        description: "Who writes the summary",
        options: [
            { label: "Claude (your own API key)", value: "claude", default: true },
            { label: "Ollama (stays on this computer)", value: "ollama" }
        ] as const
    },
    maxMessages: {
        type: OptionType.SLIDER,
        description: "Most messages to read for one summary. The newest ones are used",
        markers: [100, 250, 500, 750],
        default: 250,
        stickToMarkers: true
    },
    claudeKey: {
        type: OptionType.COMPONENT,
        component: ClaudeKeySetting
    },
    claudeModel: {
        type: OptionType.SELECT,
        description: "Which Claude model writes the summary",
        options: [
            { label: "Claude Opus 5.5 (best summaries)", value: "claude-opus-5-5", default: true },
            { label: "Claude Sonnet 5.5 (cheaper)", value: "claude-sonnet-5-5" },
            { label: "Claude Haiku 5.5 (cheapest)", value: "claude-haiku-5-5" }
        ] as const,
        hidden: () => settings.store.provider !== "claude"
    },
    ollamaModel: {
        type: OptionType.COMPONENT,
        component: OllamaModelSetting,
        default: ""
    },
    ollamaPort: {
        type: OptionType.NUMBER,
        description: "Port Ollama listens on",
        default: 11434,
        hidden: () => settings.store.provider !== "ollama"
    }
}).withPrivateSettings<{
    ollamaModel?: string;
    agreedToClaude?: boolean;
}>();

function ClaudeKeySetting() {
    const { provider } = settings.use(["provider"]);
    const [revision, setRevision] = useState(0);
    const [hasKey] = useAwaiter(() => Native.hasClaudeKey(), { fallbackValue: false, deps: [revision] });
    const [draft, setDraft] = useState("");

    if (provider !== "claude") return null;

    async function save() {
        const { error } = await Native.saveClaudeKey(draft);
        if (error) return showToast({ text: error, variant: "critical" });
        setDraft("");
        setRevision(r => r + 1);
    }

    async function remove() {
        await Native.removeClaudeKey();
        setRevision(r => r + 1);
    }

    return (
        <SettingRow
            stacked
            title="Claude API key"
            description="Made at platform.claude.com. Summaries are billed to that account. The key is encrypted, stays on this computer and is left out of backups and Cloud sync."
        >
            {hasKey
                ? <div className={cl("key")}>
                    <Paragraph>A key is saved.</Paragraph>
                    <Button size="small" variant="secondary" onClick={remove}>Remove key</Button>
                </div>
                : <div className={cl("key")}>
                    <TextInput type="password" aria-label="Claude API key" placeholder="sk-ant-…" value={draft} onChange={setDraft} />
                    <Button size="small" disabled={!draft.trim()} onClick={save}>Save key</Button>
                </div>
            }
        </SettingRow>
    );
}

function OllamaModelSetting() {
    const { provider, ollamaModel, ollamaPort } = settings.use(["provider", "ollamaModel", "ollamaPort"]);
    const [revision, setRevision] = useState(0);
    const [models, , pending] = useAwaiter(
        async () => provider === "ollama" ? Native.listOllamaModels(ollamaPort) : [],
        { fallbackValue: [], deps: [provider, ollamaPort, revision] }
    );

    if (provider !== "ollama") return null;

    return (
        <SettingRow stacked title="Ollama model" description="The models you've downloaded in Ollama">
            {models?.length
                ? <Select
                    options={models.map(m => ({ label: m, value: m }))}
                    placeholder="Pick a model"
                    isSelected={v => v === ollamaModel}
                    select={v => settings.store.ollamaModel = v}
                    serialize={String}
                />
                : <div className={cl("key")}>
                    <Paragraph>
                        {pending ? "Looking for Ollama…" : models ? "Ollama has no models yet. Download one there first." : "Ollama isn't running on this computer."}
                    </Paragraph>
                    <Button size="small" variant="secondary" disabled={pending} onClick={() => setRevision(r => r + 1)}>Check again</Button>
                </div>
            }
        </SettingRow>
    );
}

function describeChannel(channel: Channel) {
    if (channel.guild_id) return `#${channel.name}`;
    if (channel.name) return channel.name;
    return channel.recipients
        .map(id => RelationshipStore.getNickname(id) || UserStore.getUser(id)?.globalName || UserStore.getUser(id)?.username)
        .filter(Boolean)
        .join(", ") || "Direct message";
}

interface Summary {
    text: string;
    coverage: string;
}

async function summarise(channel: Channel, after: string | null): Promise<Summary | null> {
    const { provider, maxMessages, claudeModel, ollamaModel, ollamaPort } = settings.store;

    const { messages, hasMore } = await fetchMessages(channel.id, after, after ? maxMessages : RECENT_MESSAGES);
    const lines = toLines(messages, channel.guild_id);
    if (!lines.length) return null;

    const { kept, dropped } = fitLines(lines, MAX_CHARS[provider]);
    const me = UserStore.getCurrentUser();
    const prompt = buildPrompt(kept, describeChannel(channel), me.globalName || me.username);

    const { text, cutOff, error } = provider === "claude"
        ? await Native.askClaude(claudeModel, prompt)
        : await Native.askOllama(ollamaPort, ollamaModel!, prompt);
    if (!text) throw new Error(error);

    const count = `${kept.length} ${kept.length === 1 ? "message" : "messages"}`;
    const coverage = [
        dropped || (after && hasMore) ? `Covers the newest ${count}. Older unread ones didn't fit.` : `Covers ${count}.`,
        cutOff && "The summary was cut short because it got too long.",
        "AI can get things wrong, so check anything important."
    ];
    return { text, coverage: coverage.filter(Boolean).join(" ") };
}

type State =
    | { step: "loading" | "nothingUnread" | "nothingToSay" | "needsKey" | "needsModel" | "needsConsent"; }
    | { step: "done"; summary: Summary; }
    | { step: "failed"; message: string; };

async function whatsMissing(): Promise<State | null> {
    const { provider, ollamaModel, agreedToClaude } = settings.store;
    if (provider === "ollama") return ollamaModel ? null : { step: "needsModel" };
    if (!await Native.hasClaudeKey()) return { step: "needsKey" };
    return agreedToClaude ? null : { step: "needsConsent" };
}

function CatchUpModal({ channel, unreadAfter, ...modalProps }: RenderModalProps & { channel: Channel; unreadAfter: string | null; }) {
    const [after, setAfter] = useState(unreadAfter);
    const [state, setState] = useState<State>({ step: unreadAfter ? "loading" : "nothingUnread" });
    const [attempt, setAttempt] = useState(0);

    useEffect(() => {
        if (state.step !== "loading") return;
        let isOpen = true;

        (async () => {
            const missing = await whatsMissing();
            if (missing) return missing;
            // Closing the dialog during the check means nothing gets sent
            if (!isOpen) return null;
            const summary = await summarise(channel, after);
            return summary ? { step: "done", summary } as const : { step: "nothingToSay" } as const;
        })().catch(e => {
            logger.error("Couldn't summarise", e);
            return { step: "failed", message: e?.message || "Discord didn't hand over the messages." } as const;
        }).then(next => {
            if (isOpen && next) setState(next);
        });

        return () => { isOpen = false; };
    }, [attempt]);

    function run(from = after) {
        setAfter(from);
        setState({ step: "loading" });
        setAttempt(a => a + 1);
    }

    const openSettings = () => {
        modalProps.onClose();
        openPluginModal(Plugins.CatchMeUp);
    };

    return (
        <Modal {...modalProps} size="md" title="Catch me up" subtitle={describeChannel(channel)}>
            <div className={cl("body")} aria-live="polite" aria-busy={state.step === "loading"}>
                {state.step === "loading" && (
                    <Paragraph>{settings.store.provider === "ollama" ? "Reading… Ollama can take a minute." : "Reading…"}</Paragraph>
                )}

                {state.step === "nothingUnread" && (
                    <Notice
                        title="You're all caught up"
                        actions={<Button size="small" onClick={() => run(null)}>Summarise the last {RECENT_MESSAGES} messages</Button>}
                    >
                        <Paragraph>There's nothing unread here.</Paragraph>
                    </Notice>
                )}

                {state.step === "nothingToSay" && <Paragraph>There are no messages with anything to summarise.</Paragraph>}

                {state.step === "needsKey" && (
                    <Notice title="Add your Claude API key first" actions={<Button size="small" onClick={openSettings}>Open settings</Button>}>
                        <Paragraph>You can also switch to Ollama there, which runs on your own computer.</Paragraph>
                    </Notice>
                )}

                {state.step === "needsModel" && (
                    <Notice title="Pick an Ollama model first" actions={<Button size="small" onClick={openSettings}>Open settings</Button>}>
                        <Paragraph>Ollama has to be running on this computer.</Paragraph>
                    </Notice>
                )}

                {state.step === "needsConsent" && (
                    <Notice
                        variant="warning"
                        title="These messages will be sent to Anthropic"
                        actions={
                            <>
                                <Button
                                    size="small"
                                    onClick={() => {
                                        settings.store.agreedToClaude = true;
                                        run();
                                    }}
                                >
                                    Send and summarise
                                </Button>
                                <Button size="small" variant="secondary" onClick={openSettings}>Use Ollama instead</Button>
                            </>
                        }
                    >
                        <Paragraph>
                            That includes what other people wrote and their names. It happens each time you ask for a summary, and is billed to your API key.
                            You'll only be asked once.
                        </Paragraph>
                    </Notice>
                )}

                {state.step === "failed" && (
                    <Notice
                        variant="danger"
                        title="No summary this time"
                        actions={
                            <>
                                <Button size="small" onClick={() => run()}>Try again</Button>
                                <Button size="small" variant="secondary" onClick={openSettings}>Open settings</Button>
                            </>
                        }
                    >
                        <Paragraph>{state.message}</Paragraph>
                    </Notice>
                )}

                {state.step === "done" && (
                    <>
                        <div className={cl("summary")}>
                            {Parser.parse(state.summary.text, true, { channelId: channel.id, allowList: true })}
                        </div>
                        <Paragraph size="sm" className={cl("coverage")}>{state.summary.coverage}</Paragraph>
                        <div>
                            <Button size="small" variant="secondary" onClick={() => copyWithToast(state.summary.text, "Summary copied")}>Copy</Button>
                        </div>
                    </>
                )}
            </div>
        </Modal>
    );
}

function CatchUpIcon() {
    return (
        <svg viewBox="0 0 24 24" width={20} height={20} fill="currentColor" aria-hidden>
            <path d="M4 4h16a1 1 0 1 1 0 2H4a1 1 0 0 1 0-2Zm0 5h10a1 1 0 1 1 0 2H4a1 1 0 1 1 0-2Zm0 5h6a1 1 0 1 1 0 2H4a1 1 0 1 1 0-2Zm13-3 1.3 3.7L22 16l-3.7 1.3L17 21l-1.3-3.7L12 16l3.7-1.3L17 11Z" />
        </svg>
    );
}

function canReadMessages(channel: Channel | undefined): channel is Channel {
    if (!channel || channel.isCategory() || channel.isDirectory() || channel.isForumLikeChannel()) return false;
    return !channel.guild_id || PermissionStore.can(PermissionsBits.READ_MESSAGE_HISTORY, channel);
}

function CatchUpButton({ channelId }: { channelId: string; }) {
    const channel = ChannelStore.getChannel(channelId);
    if (!canReadMessages(channel)) return null;

    return (
        <HeaderBarIcon
            tooltip="Catch me up"
            icon={CatchUpIcon}
            onClick={() => {
                const unreadAfter = getUnreadStart(channelId);
                openModal(props => (
                    <ErrorBoundary>
                        <CatchUpModal {...props} channel={channel} unreadAfter={unreadAfter} />
                    </ErrorBoundary>
                ));
            }}
        />
    );
}

export default definePlugin({
    name: "CatchMeUp",
    description: "Adds a button to every channel that summarises what you haven't read yet, using Claude with your own API key or Ollama on your computer",
    tags: ["Chat", "Utility"],
    authors: [Devs.BallisticOK],

    settings,

    patches: [
        {
            find: "toolbar:function(){if(null==",
            replacement: {
                match: /(toolbar:function\(\)\{if\(null==(\i)\)return null;let \i=null!=(\i)&&.{0,60}?children:\[)\2,/,
                replace: "$1$2,$self.renderButton($3),"
            }
        }
    ],

    start: () => rememberLastRead(SelectedChannelStore.getChannelId()),
    stop: forgetLastRead,

    flux: {
        CHANNEL_SELECT: ({ channelId }) => rememberLastRead(channelId),
        LOGOUT: forgetLastRead
    },

    renderButton(channelId: string | null | undefined) {
        if (!channelId) return null;
        return (
            <ErrorBoundary noop key="vc-catch-me-up">
                <CatchUpButton channelId={channelId} />
            </ErrorBoundary>
        );
    }
});
