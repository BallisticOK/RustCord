/*
 * RustCord, a Discord client mod
 * Copyright (c) 2026 RustCord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import "./styles.css";

import { ChatBarButton, ChatBarButtonFactory } from "@api/ChatButtons";
import { definePluginSettings } from "@api/Settings";
import { Button, TextButton } from "@components/Button";
import ErrorBoundary from "@components/ErrorBoundary";
import { Paragraph } from "@components/Paragraph";
import { RenderModalProps } from "@rustcord/discord-types";
import { Devs } from "@utils/constants";
import { copyWithToast } from "@utils/discord";
import { Logger } from "@utils/Logger";
import definePlugin, { IconComponent, OptionType, PluginNative } from "@utils/types";
import { Modal, openModal, SelectedChannelStore, showToast, useEffect, UserStore, useState } from "@webpack/common";

import { Capture, startCapture, stopStreamTracks } from "./audio";
import { createCaptionSession, shouldAbortStart, shouldClearOnVoiceUpdate, speakerLabelForSource } from "./session";

const Native = RustCordNative.pluginHelpers.VoiceCaptions as PluginNative<typeof import("./native")>;
const logger = new Logger("VoiceCaptions");

interface CaptionLine {
    at: number;
    speaker: string;
    text: string;
}

const settings = definePluginSettings({
    source: {
        type: OptionType.SELECT,
        description: "What to caption. System audio captures everything you hear (voice chat, games, videos); microphone only captions you",
        options: [
            { label: "System audio (what I hear)", value: "system", default: true },
            { label: "My microphone", value: "microphone" }
        ] as const
    },
    helperUrl: {
        type: OptionType.STRING,
        description: "Address of your local transcription helper (whisper.cpp server). Localhost only, audio never leaves this computer",
        default: "http://127.0.0.1:8080"
    },
    language: {
        type: OptionType.STRING,
        description: "Caption language code, e.g. en, or auto to detect",
        default: "en"
    },
    captionSize: {
        type: OptionType.SLIDER,
        description: "Caption text size",
        markers: [12, 14, 16, 18, 22, 26],
        default: 16,
        stickToMarkers: true
    },
    captionOpacity: {
        type: OptionType.SLIDER,
        description: "Caption panel background opacity (%)",
        markers: [40, 60, 80, 100],
        default: 80,
        stickToMarkers: true
    },
    profanityFilter: {
        type: OptionType.BOOLEAN,
        description: "Mask common swear words in captions",
        default: false
    },
    keywords: {
        type: OptionType.STRING,
        description: "Words to highlight in captions, separated by commas",
        default: ""
    },
    ollamaModel: {
        type: OptionType.STRING,
        description: "Ollama model for catch-up summaries (leave empty to disable summaries)",
        default: ""
    },
    ollamaPort: {
        type: OptionType.NUMBER,
        description: "Port Ollama listens on",
        default: 11434
    }
});

let lines: CaptionLine[] = [];
let summary = "";
let capture: Capture | null = null;
let voiceChannelId: string | null = null;
const session = createCaptionSession();
const listeners = new Set<() => void>();
const notify = () => listeners.forEach(listener => listener());

const PROFANITY = /\b(fuck\w*|shit\w*|bitch\w*|cunt\w*|bastard\w*|dickhead\w*)\b/gi;
const cleanText = (text: string) =>
    settings.store.profanityFilter ? text.replace(PROFANITY, word => word[0] + "*".repeat(word.length - 1)) : text;

// Whisper sometimes hallucinates these on noise; they are never real captions
const HALLUCINATIONS = new Set(["[blank_audio]", "(silence)", "[silence]", "thank you.", "thanks for watching!"]);

async function handleChunk(wavBase64: string) {
    const token = session.token();
    if (!token || !session.tryBeginChunk(token)) return; // paused, stale, or backlog full: drop the chunk
    try {
        const { text, error } = await Native.transcribe(settings.store.helperUrl, wavBase64, settings.store.language);
        // Cleared, stopped or replaced while transcribing: drop the result
        if (!session.isCurrent(token)) return;
        if (error) {
            logger.warn(error);
            stopCaptions();
            showToast({ text: `Voice Captions stopped: ${error}`, variant: "critical" });
            return;
        }
        const cleaned = (text ?? "").trim();
        if (!cleaned || HALLUCINATIONS.has(cleaned.toLowerCase())) return;
        lines = [...lines, { at: Date.now(), speaker: speakerLabelForSource(token.source), text: cleaned }].slice(-500);
        notify();
    } finally {
        session.endChunk();
    }
}

async function startCaptions() {
    const source = settings.store.source ?? "system";
    const startVoiceChannelId = SelectedChannelStore.getVoiceChannelId();
    const generation = session.requestStart(source);
    if (generation === null) return; // already starting or active
    voiceChannelId = startVoiceChannelId ?? null;
    notify();
    let stream: MediaStream | null = null;
    const aborted = () => !session.isStarting(generation)
        || shouldAbortStart(startVoiceChannelId, SelectedChannelStore.getVoiceChannelId());
    try {
        const { ok, error } = await Native.checkHelper(settings.store.helperUrl);
        if (aborted()) { session.failStart(generation); return; }
        if (!ok) {
            session.failStart(generation);
            showToast({ text: error ?? "Transcription helper is not reachable.", variant: "critical" });
            return;
        }

        if (source === "microphone") {
            stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        } else {
            stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
            stream.getVideoTracks().forEach(track => track.stop());
            if (!stream.getAudioTracks().length) {
                stopStreamTracks(stream);
                stream = null;
                session.failStart(generation);
                showToast({ text: "No system audio was shared. Pick a screen/window and tick share audio if asked.", variant: "critical" });
                return;
            }
        }
        // Left voice (or stopped) while the permission prompt was pending
        if (aborted()) {
            stopStreamTracks(stream);
            stream = null;
            session.failStart(generation);
            return;
        }
        capture = startCapture(stream, 4, wav => void handleChunk(wav), e => logger.warn("Capture failed", e));
        stream = null; // capture owns the tracks now
        if (!session.activate(generation)) {
            capture.stop();
            capture = null;
            return;
        }
        notify();
        showToast({ text: "Voice Captions on. Audio is transcribed locally and not saved.", variant: "success" });
    } catch (e) {
        if (stream) stopStreamTracks(stream);
        session.failStart(generation);
        logger.warn("Couldn't start capture", e);
        showToast({ text: "Couldn't start capturing audio. Check Discord's permission to record.", variant: "critical" });
    } finally {
        notify();
    }
}

function stopCaptions(clear = false) {
    session.stop();
    capture?.stop();
    capture = null;
    if (clear) {
        lines = [];
        summary = "";
        voiceChannelId = null;
    }
    notify();
}

function clearTranscript() {
    session.clear(); // in-flight chunks/summaries can no longer repopulate it
    capture?.clearBuffer();
    lines = [];
    summary = "";
    notify();
}

const transcriptText = (sinceMinutes?: number) => lines
    .filter(line => !sinceMinutes || line.at >= Date.now() - sinceMinutes * 60_000)
    .map(line => `[${new Date(line.at).toLocaleTimeString()}] ${line.speaker}: ${cleanText(line.text)}`)
    .join("\n");

function highlight(text: string) {
    const words = settings.store.keywords.split(",").map(w => w.trim()).filter(Boolean);
    if (!words.length) return text;
    const pattern = new RegExp(`(${words.map(w => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`, "gi");
    return text.split(pattern).map((part, i) =>
        words.some(w => w.toLowerCase() === part.toLowerCase())
            ? <mark key={i}>{part}</mark>
            : part
    );
}

function CaptionsPanel({ modalProps }: { modalProps: RenderModalProps; }) {
    const [, setTick] = useState(0);
    const [summarising, setSummarising] = useState(false);
    useEffect(() => {
        const listener = () => setTick(t => t + 1);
        listeners.add(listener);
        return () => { listeners.delete(listener); };
    }, []);

    async function summarise(minutes: number) {
        const transcript = transcriptText(minutes);
        if (!transcript) {
            showToast({ text: "No captions in that time yet.", variant: "critical" });
            return;
        }
        if (!settings.store.ollamaModel.trim()) {
            showToast({ text: "Set an Ollama model in the plugin settings first.", variant: "critical" });
            return;
        }
        setSummarising(true);
        const epoch = session.currentEpoch();
        const { text, error } = await Native.summarise(settings.store.ollamaPort, settings.store.ollamaModel.trim(), transcript);
        setSummarising(false);
        if (epoch === session.currentEpoch()) { summary = error ?? text ?? ""; notify(); }
    }

    return (
        <Modal {...modalProps} title="Voice Captions" size="lg">
            <Paragraph>
                {session.isActive()
                    ? session.isPaused() ? "⏸ Captions paused." : "🔴 Captioning locally. Audio is not saved; the transcript clears when you leave voice."
                    : "Captions are off. They only start when you press Start, and audio is transcribed on this computer."}
            </Paragraph>
            <div className="vc-voice-captions-actions">
                {!session.isActive()
                    ? <Button size="small" onClick={() => void startCaptions()}>Start captions</Button>
                    : <>
                        <Button size="small" onClick={() => { capture?.setPaused(session.togglePaused()); notify(); }}>{session.isPaused() ? "Resume" : "Pause"}</Button>
                        <Button size="small" variant="dangerPrimary" onClick={() => stopCaptions()}>Stop</Button>
                    </>}
                <Button size="small" variant="secondary" onClick={() => clearTranscript()}>Clear</Button>
                <Button size="small" variant="secondary" onClick={() => copyWithToast(transcriptText(), "Transcript copied")}>Copy transcript</Button>
            </div>
            <div className="vc-voice-captions-actions">
                <span>Catch me up:</span>
                {[5, 15, 30].map(minutes => (
                    <TextButton key={minutes} disabled={summarising} onClick={() => void summarise(minutes)}>
                        Last {minutes} min
                    </TextButton>
                ))}
            </div>
            {summarising && <Paragraph>Summarising locally with Ollama…</Paragraph>}
            {summary && <Paragraph className="vc-voice-captions-summary">{summary}</Paragraph>}
            <div
                className="vc-voice-captions-lines"
                style={{
                    fontSize: settings.store.captionSize,
                    backgroundColor: `rgba(0, 0, 0, ${settings.store.captionOpacity / 100})`
                }}
            >
                {!lines.length && <div className="vc-voice-captions-empty">No captions yet.</div>}
                {lines.slice(-50).map((line, i) => (
                    <div key={`${line.at}-${i}`}>
                        <span className="vc-voice-captions-time">{new Date(line.at).toLocaleTimeString()}</span>{" "}
                        <strong>{line.speaker}:</strong> {highlight(cleanText(line.text))}
                    </div>
                ))}
            </div>
        </Modal>
    );
}

const CaptionsIcon: IconComponent = ({ height = 20, width = 20, className }) => (
    <svg width={width} height={height} viewBox="0 0 24 24" className={className}>
        <path fill="currentColor" d="M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Zm7.5 6.2c-.3-.7-1-1.2-1.9-1.2-1.4 0-2.4 1.3-2.4 3s1 3 2.4 3c.9 0 1.6-.5 1.9-1.2v1.4H9.6c-.2 0-.4-.2-.4-.4V9.2c0-.2.2-.4.4-.4h1.9v1.4Zm7 0c-.3-.7-1-1.2-1.9-1.2-1.4 0-2.4 1.3-2.4 3s1 3 2.4 3c.9 0 1.6-.5 1.9-1.2v1.4h-1.9c-.2 0-.4-.2-.4-.4V9.2c0-.2.2-.4.4-.4h1.9v1.4Z" />
    </svg>
);

const openPanel = () => void openModal(props => (
    <ErrorBoundary><CaptionsPanel modalProps={props} /></ErrorBoundary>
));

const CaptionsChatBarButton: ChatBarButtonFactory = ({ isMainChat }) => {
    const [, setTick] = useState(0);
    useEffect(() => {
        const listener = () => setTick(t => t + 1);
        listeners.add(listener);
        return () => { listeners.delete(listener); };
    }, []);
    if (!isMainChat) return null;
    return (
        <ChatBarButton tooltip={session.isActive() ? "Voice Captions (on)" : "Voice Captions"} onClick={openPanel}>
            <CaptionsIcon />
        </ChatBarButton>
    );
};

export default definePlugin({
    name: "VoiceCaptions",
    description: "Live local captions for voice chat with a private transcript and catch-up summaries. Needs a local whisper.cpp helper; see the plugin README",
    tags: ["Voice", "Accessibility", "Utility"],
    authors: [Devs.sudonothere],
    settings,

    chatBarButton: {
        icon: CaptionsIcon,
        render: CaptionsChatBarButton
    },

    flux: {
        // Leaving or moving voice stops captioning and clears retained transcripts, even when idle
        VOICE_STATE_UPDATES({ voiceStates }: { voiceStates: Array<{ userId: string; channelId?: string | null; }>; }) {
            const me = UserStore.getCurrentUser();
            if (shouldClearOnVoiceUpdate(me?.id, voiceStates, voiceChannelId)) {
                stopCaptions(true);
            } else if (session.isStartingOrActive() || lines.length || summary) {
                const ownState = voiceStates.find(state => state.userId === me?.id);
                if (ownState?.channelId) voiceChannelId = ownState.channelId;
            }
        }
    },

    stop() {
        stopCaptions(true);
    }
});
