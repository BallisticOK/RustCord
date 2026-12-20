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
    const context = new AudioContext();
    let source: MediaStreamAudioSourceNode;
    let processor: ScriptProcessorNode;
    try {
        source = context.createMediaStreamSource(stream);
        // ScriptProcessorNode is deprecated but still the simplest reliable tap in Electron
        processor = context.createScriptProcessor(4096, 1, 1);
    } catch (e) {
        stopStreamTracks(stream);
        void context.close().catch(() => {});
        throw e;
    }
    let pending: Float32Array[] = [];
    let pendingLength = 0;
    const chunkLength = context.sampleRate * chunkSeconds;

    processor.onaudioprocess = event => {
        try {
            const input = event.inputBuffer.getChannelData(0);
            pending.push(new Float32Array(input));
            pendingLength += input.length;
            if (pendingLength < chunkLength) return;

            const merged = new Float32Array(pendingLength);
            let offset = 0;
            for (const part of pending) {
                merged.set(part, offset);
                offset += part.length;
            }
            pending = [];
            pendingLength = 0;

            // Rough voice activity gate so silence and faint game noise are not transcribed
            if (rms(merged) < 0.008) return;
            onChunk(encodeWavBase64(resample(merged, context.sampleRate)));
        } catch (e) {
            onError(e);
        }
    };

    source.connect(processor);
    processor.connect(context.destination);

    return {
        stop() {
            processor.onaudioprocess = null;
            processor.disconnect();
            source.disconnect();
            stopStreamTracks(stream);
            void context.close().catch(() => {});
        }
    };
}
