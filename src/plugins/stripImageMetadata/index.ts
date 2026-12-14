/*
 * RustCord, a Discord client mod
 * Copyright (c) 2026 RustCord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { CloudUpload } from "@rustcord/discord-types";
import { Devs } from "@utils/constants";
import { Logger } from "@utils/Logger";
import definePlugin from "@utils/types";

import { stripMetadata } from "./strip";

const logger = new Logger("StripImageMetadata");

export default definePlugin({
    name: "StripImageMetadata",
    description: "Remove EXIF data such as GPS location, camera model and capture time from JPEG, PNG and WebP images before uploading them",
    tags: ["Privacy", "Media"],
    authors: [Devs.BallisticOK],

    patches: [
        {
            find: "async uploadFiles(",
            replacement: {
                // Await the stripping before Discord reads the files to upload
                match: /async uploadFiles\((\i)\){/,
                replace: "$&await $self.stripAll($1);"
            }
        }
    ],

    async stripAll(uploads: CloudUpload[]) {
        await Promise.all(uploads.map(async upload => {
            try {
                if (!upload.isImage || !upload.item?.file) return;

                const stripped = await stripMetadata(upload.item.file);
                if (!stripped) return;

                upload.item.file = stripped;
                upload.preCompressionSize = stripped.size;
                upload.currentSize = stripped.size;
            } catch (e) {
                logger.error(`Failed to strip metadata from ${upload.filename}, uploading it unchanged`, e);
            }
        }));
    }
});
