/*
 * RustCord, a Discord client mod
 * Copyright (c) 2025 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { useSettings } from "@api/Settings";
import { Paragraph } from "@components/Paragraph";
import { Disclosure } from "@components/settings/Layout";
import { pluralise } from "@utils/misc";
import { TextArea, useState } from "@webpack/common";

/** For advanced users: loads any CSS file straight from its link */
export function ThemeLinks() {
    const settings = useSettings(["themeLinks"]);
    const count = settings.themeLinks.length;

    const [themeText, setThemeText] = useState(settings.themeLinks.join("\n"));
    const [startsOpen] = useState(count > 0);

    // When the user leaves the textbox, update the settings
    function onBlur() {
        settings.themeLinks = [...new Set(
            themeText
                .trim()
                .split(/\n+/)
                .map(s => s.trim())
                .filter(Boolean)
        )];
    }

    return (
        <Disclosure title={`Themes from a link${count ? ` (${pluralise(count, "link")})` : ""}`} open={startsOpen}>
            <Paragraph>
                For advanced users. Paste direct links to CSS files (raw or github.io), one per line. They load every time Discord starts and aren't reviewed.
            </Paragraph>
            <Paragraph>
                Put <code>@light</code> or <code>@dark</code> before a link to only use it with that Discord theme.
            </Paragraph>
            <TextArea
                aria-label="Theme links, one per line"
                value={themeText}
                onChange={setThemeText}
                className="vc-settings-theme-links"
                placeholder="https://example.github.io/theme.css"
                spellCheck={false}
                onBlur={onBlur}
                rows={6}
            />
        </Disclosure>
    );
}
