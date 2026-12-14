/*
 * RustCord, a Discord client mod
 * Copyright (c) 2026 RustCord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

// Removes EXIF, XMP and text metadata (GPS location, camera, timestamps) from JPEG, PNG and WebP files
// without re-encoding them, so image quality is untouched.

const PNG_DROP = new Set(["eXIf", "tEXt", "zTXt", "iTXt", "tIME"]);
const WEBP_DROP = new Set(["EXIF", "XMP "]);

const ascii = (b: Uint8Array, start: number, len: number) => String.fromCharCode(...b.subarray(start, start + len));

function concat(parts: Uint8Array[]) {
    const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
    let offset = 0;
    for (const p of parts) {
        out.set(p, offset);
        offset += p.length;
    }
    return out;
}

/** Reads the EXIF orientation tag of a JPEG APP1 segment, 1 meaning upright */
function readOrientation(seg: Uint8Array) {
    if (ascii(seg, 0, 6) !== "Exif\0\0") return 1;
    const view = new DataView(seg.buffer, seg.byteOffset + 6, seg.length - 6);
    const le = view.getUint16(0) === 0x4949;
    const ifd = view.getUint32(4, le);
    const count = view.getUint16(ifd, le);
    for (let i = 0; i < count; i++) {
        const entry = ifd + 2 + i * 12;
        if (view.getUint16(entry, le) === 0x0112) return view.getUint16(entry + 8, le);
    }
    return 1;
}

function stripJpeg(b: Uint8Array) {
    const parts = [b.subarray(0, 2)];
    let i = 2;
    let rotated = false;

    while (i + 4 <= b.length) {
        if (b[i] !== 0xFF) return null;
        const marker = b[i + 1];
        // Start of scan: the rest is image data
        if (marker === 0xDA) break;

        const len = (b[i + 2] << 8) | b[i + 3];
        const segment = b.subarray(i, i + 2 + len);
        // APP1 holds EXIF and XMP, APP13 holds IPTC
        if (marker === 0xE1) {
            if (readOrientation(segment.subarray(4)) !== 1) rotated = true;
        } else if (marker !== 0xED) {
            parts.push(segment);
        }
        i += 2 + len;
    }

    parts.push(b.subarray(i));
    return { data: concat(parts), rotated };
}

function stripPng(b: Uint8Array) {
    const parts = [b.subarray(0, 8)];
    const view = new DataView(b.buffer, b.byteOffset, b.length);
    let i = 8;

    while (i + 12 <= b.length) {
        const len = view.getUint32(i);
        const type = ascii(b, i + 4, 4);
        if (!PNG_DROP.has(type)) parts.push(b.subarray(i, i + 12 + len));
        i += 12 + len;
    }

    return { data: concat(parts), rotated: false };
}

function stripWebp(b: Uint8Array) {
    const parts: Uint8Array[] = [];
    const view = new DataView(b.buffer, b.byteOffset, b.length);
    let i = 12;

    while (i + 8 <= b.length) {
        const type = ascii(b, i, 4);
        const size = view.getUint32(i + 4, true);
        const chunk = b.slice(i, i + 8 + size + (size & 1));
        if (type === "VP8X") chunk[8] &= ~0x0C; // clear the EXIF and XMP flags
        if (!WEBP_DROP.has(type)) parts.push(chunk);
        i += 8 + size + (size & 1);
    }

    const body = concat(parts);
    const header = b.slice(0, 12);
    new DataView(header.buffer).setUint32(4, body.length + 4, true);
    return { data: concat([header, body]), rotated: false };
}

/** Re-encodes an image with its EXIF rotation applied, for photos that would otherwise show sideways once the tag is gone */
async function bakeRotation(file: File) {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0);
    bitmap.close();
    return canvas.convertToBlob({ type: "image/jpeg", quality: 0.95 });
}

export async function stripMetadata(file: File): Promise<File | null> {
    const bytes = new Uint8Array(await file.arrayBuffer());

    let result: { data: Uint8Array; rotated: boolean; } | null = null;
    if (bytes[0] === 0xFF && bytes[1] === 0xD8) result = stripJpeg(bytes);
    else if (ascii(bytes, 1, 3) === "PNG") result = stripPng(bytes);
    else if (ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 4) === "WEBP") result = stripWebp(bytes);

    if (!result || result.data.length === bytes.length) return null;

    const blob = result.rotated ? await bakeRotation(file) : new Blob([result.data as Uint8Array<ArrayBuffer>], { type: file.type });
    return new File([blob], file.name, { type: file.type, lastModified: file.lastModified });
}
