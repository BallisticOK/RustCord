/*
 * RustCord, a Discord client mod
 * Copyright (c) 2025 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { Button } from "@components/Button";
import { Link } from "@components/Link";
import { Paragraph } from "@components/Paragraph";
import { Notice } from "@components/settings/Layout";
import { CspBlockedUrls, useCspErrors } from "@utils/cspViolations";
import { promptToRestart } from "@utils/promptToRestart";
import { useForceUpdater } from "@utils/react";

export function CspErrorCard() {
    if (IS_WEB) return null;

    const errors = useCspErrors();
    const forceUpdate = useForceUpdater();

    if (!errors.length) return null;

    const isImgurHtmlDomain = (url: string) => url.startsWith("https://imgur.com/");

    const allowUrl = async (url: string) => {
        const { origin: baseUrl, host } = new URL(url);

        const result = await RustCordNative.csp.requestAddOverride(baseUrl, ["connect-src", "img-src", "style-src", "font-src"], "RustCord Themes");
        if (result !== "ok") return;

        CspBlockedUrls.forEach(url => {
            if (new URL(url).host === host) {
                CspBlockedUrls.delete(url);
            }
        });

        forceUpdate();
        promptToRestart("relaunch");
    };

    const hasImgurHtmlDomain = errors.some(isImgurHtmlDomain);

    return (
        <Notice variant="danger" title="Some of your theme was blocked">
            <Paragraph>
                These images, styles or fonts come from sites that aren't allowed. It's best to move them to GitHub or Imgur, but you can allow a site if you fully trust it.
                Then fully close {IS_DISCORD_DESKTOP ? "Discord" : "Vesktop"} (from the tray or task manager) and open it again.
            </Paragraph>

            <div className="vc-settings-csp-list">
                {errors.map(url => (
                    <div key={url} className="vc-settings-csp-row">
                        <Link href={url}>{url}</Link>
                        <Button size="small" variant="secondary" onClick={() => allowUrl(url)} disabled={isImgurHtmlDomain(url)}>
                            Allow
                        </Button>
                    </div>
                ))}
            </div>

            {hasImgurHtmlDomain && (
                <Paragraph>
                    Imgur links should look like <code>https://i.imgur.com/...</code>. To get one, right-click the image and select "Copy image address".
                </Paragraph>
            )}
        </Notice>
    );
}
