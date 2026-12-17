/*
 * RustCord, a Discord client mod
 * Copyright (c) 2025 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { DeleteIcon } from "@components/Icons";
import { Link } from "@components/Link";
import { AddonCard } from "@components/settings/AddonCard";
import { UserThemeHeader } from "@main/themes";
import { openInviteModal } from "@utils/discord";
import { showToast } from "@webpack/common";

interface ThemeCardProps {
    theme: UserThemeHeader;
    enabled: boolean;
    onChange: (enabled: boolean) => void;
    onDelete: () => void;
}

export function ThemeCard({ theme, enabled, onChange, onDelete }: ThemeCardProps) {
    return (
        <AddonCard
            name={theme.name}
            description={theme.description}
            author={theme.author}
            enabled={enabled}
            setEnabled={onChange}
            infoButton={
                IS_WEB && (
                    <button type="button" className="vc-addon-icon-button" aria-label={`Delete ${theme.name}`} onClick={onDelete}>
                        <DeleteIcon />
                    </button>
                )
            }
            footer={
                (theme.website || theme.invite) && (
                    <div className="vc-settings-theme-links-row">
                        {!!theme.website && <Link href={theme.website}>Website</Link>}
                        {!!theme.invite && (
                            <Link
                                href={`https://discord.gg/${theme.invite}`}
                                onClick={e => {
                                    e.preventDefault();
                                    openInviteModal(theme.invite!).catch(() => showToast({ text: "Invalid or expired invite", variant: "critical" }));
                                }}
                            >
                                Discord server
                            </Link>
                        )}
                    </div>
                )
            }
        />
    );
}
