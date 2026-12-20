/*
 * RustCord, a Discord client mod
 * Copyright (c) 2026 RustCord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

// Capture helpers: turn a MediaStream into short 16 kHz mono WAV chunks that a
// local whisper.cpp server can transcribe. Audio never leaves the computer.

export const TARGET_SAMPLE_RATE = 16000;

export function rms(samples: Float32Array) {
    let sum = 0;
    for (const sample of samples) sum += sample * sample;
    return Math.sqrt(sum / Math.max(samples.length, 1));
}

export function resample(samples: Float32Array, fromRate: number, toRate = TARGET_SAMPLE_RATE) {
    if (fromRate === toRate) return samples;
    const ratio = fromRate / toRate;
    const out = new Float32Array(Math.floor(samples.length / ratio));
    for (let i = 0; i < out.length; i++) {
        const pos = i * ratio;
        const lo = Math.floor(pos);
        const hi = Math.min(lo + 1, samples.length - 1);
        out[i] = samples[lo] + (samples[hi] - samples[lo]) * (pos - lo);
    }
    return out;
}

export function encodeWavBase64(samples: Float32Array, sampleRate = TARGET_SAMPLE_RATE) {
    const buffer = new ArrayBuffer(44 + samples.length * 2);
    const view = new DataView(buffer);
    const writeString = (offset: number, text: string) => {
        for (let i = 0; i < text.length; i++) view.setUint8(offset + i, text.charCodeAt(i));
    };

    writeString(0, "RIFF");
    view.setUint32(4, 36 + samples.length * 2, true);
    writeString(8, "WAVEfmt ");
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true); // PCM
    view.setUint16(22, 1, true); // mono
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    writeString(36, "data");
    view.setUint32(40, samples.length * 2, true);

    for (let i = 0; i < samples.length; i++) {
        const clamped = Math.max(-1, Math.min(1, samples[i]));
        view.setInt16(44 + i * 2, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
    }

    const bytes = new Uint8Array(buffer);
    let binary = "";
    for (let i = 0; i < bytes.length; i += 0x8000)
        binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(binary);
}

export interface Capture {
    stop(): void;
    clearBuffer(): void;
    setPaused(paused: boolean): void;
}

// Keep audio from before a clear or during a pause out of the next chunk.
export function createChunkBuffer(chunkLength: number) {
    let pending: Float32Array[] = [];
    let pendingLength = 0;
    let paused = false;

    function clear() {
        pending = [];
        pendingLength = 0;
    }

    return {
        clear,
        setPaused(value: boolean) {
            paused = value;
            clear();
        },
        push(input: Float32Array): Float32Array | null {
            if (paused) return null;
            pending.push(new Float32Array(input));
            pendingLength += input.length;
            if (pendingLength < chunkLength) return null;
            const merged = new Float32Array(pendingLength);
            let offset = 0;
            for (const part of pending) {
                merged.set(part, offset);
                offset += part.length;
            }
            clear();
            return merged;
        }
    };
}

export function stopStreamTracks(stream: { getTracks(): Array<{ stop(): void; }>; }) {
    stream.getTracks().forEach(track => {
        try { track.stop(); } catch { /* already stopped */ }
    });
}

// Collects audio and hands over a chunk every chunkSeconds, skipping near-silence
export function startCapture(
    stream: MediaStream,
    chunkSeconds: number,
    onChunk: (wavBase64: string) => void,
    onError: (error: unknown) => void
): Capture {
    let context: AudioContext | undefined;
    let source: MediaStreamAudioSourceNode | undefined;
    let processor: ScriptProcessorNode | undefined;
    let stopped = false;

    function stop() {
        if (stopped) return;
        stopped = true;
        if (processor) processor.onaudioprocess = null;
        stopStreamTracks(stream);
        try { processor?.disconnect(); } catch { /* already disconnected */ }
        try { source?.disconnect(); } catch { /* already disconnected */ }
        if (context) void context.close().catch(() => {});
    }

    try {
        context = new AudioContext();
        const sampleRate = context.sampleRate;
        const buffer = createChunkBuffer(sampleRate * chunkSeconds);
        source = context.createMediaStreamSource(stream);
        processor = context.createScriptProcessor(4096, 1, 1);
        processor.onaudioprocess = event => {
            if (stopped) return;
            try {
                const merged = buffer.push(event.inputBuffer.getChannelData(0));
                if (!merged || rms(merged) < 0.008) return;
                onChunk(encodeWavBase64(resample(merged, sampleRate)));
            } catch (e) {
                onError(e);
            }
        };
        source.connect(processor);
        processor.connect(context.destination);
        return {
            stop() {
                buffer.clear();
                stop();
            },
            clearBuffer: buffer.clear,
            setPaused: buffer.setPaused
        };
    } catch (e) {
        stop();
        throw e;
    }
}
