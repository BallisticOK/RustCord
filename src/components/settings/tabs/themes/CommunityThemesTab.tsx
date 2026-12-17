/*
 * RustCord, a Discord client mod
 * Copyright (c) 2026 RustCord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { SearchField } from "@components/settings/Layout";
import { CommunityCatalogue } from "@components/settings/tabs/store";
import { useState } from "@webpack/common";

import { ThemeLinks } from "./ThemeLinks";

export function CommunityThemesTab() {
    const [query, setQuery] = useState("");

    return (
        <>
            <SearchField label="Search community themes" value={query} onChange={setQuery} />
            <CommunityCatalogue kind="theme" query={query} />
            <ThemeLinks />
        </>
    );
}
