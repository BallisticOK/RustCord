/*
 * RustCord, a Discord client mod
 * Copyright (c) 2025 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { isPluginEnabled } from "@api/PluginManager";
import { Settings, useSettings } from "@api/Settings";
import { FolderIcon, PaintbrushIcon, PencilIcon, PlusIcon, RestartIcon } from "@components/Icons";
import { Link } from "@components/Link";
import { Paragraph } from "@components/Paragraph";
import { Disclosure, EmptyState, Section } from "@components/settings/Layout";
import { QuickAction, QuickActionCard } from "@components/settings/QuickAction";
import { openPluginModal } from "@components/settings/tabs/plugins/PluginModal";
import { themeFileName } from "@components/settings/tabs/store";
import { UserThemeHeader } from "@main/themes";
import ClientThemePlugin from "@plugins/clientTheme";
import { findLazy } from "@webpack";
import { useEffect, useRef, useState } from "@webpack/common";
import type { ComponentType, Ref, SyntheticEvent } from "react";

import { ThemeCard } from "./ThemeCard";

type FileInput = ComponentType<{
    ref: Ref<HTMLInputElement>;
    onChange: (e: SyntheticEvent<HTMLInputElement>) => void;
    multiple?: boolean;
    filters?: { name?: string; extensions: string[]; }[];
}>;

const FileInput: FileInput = findLazy(m => m.prototype?.activateUploadDialogue && m.prototype.setRef);

// When a local theme is enabled/disabled, update the settings
function onLocalThemeChange(fileName: string, value: boolean) {
    if (value) {
        if (Settings.enabledThemes.includes(fileName)) return;
        Settings.enabledThemes = [...Settings.enabledThemes, fileName];
    } else {
        Settings.enabledThemes = Settings.enabledThemes.filter(f => f !== fileName);
    }
}

async function doUploadThemes(files: ArrayLike<File>) {
    const uploads = Array.from(files, file => {
        const { name } = file;
        if (!name.endsWith(".css")) return;

        return new Promise<void>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => {
                RustCordNative.themes.uploadTheme(name, reader.result as string)
                    .then(resolve)
                    .catch(reject);
            };
            reader.readAsText(file);
        });
    });

    await Promise.all(uploads);
}

async function onFileUpload(e: SyntheticEvent<HTMLInputElement>) {
    e.stopPropagation();
    e.preventDefault();

    if (!e.currentTarget?.files?.length) return;
    await doUploadThemes(e.currentTarget.files);
}

function useDropFile(refreshThemes: Function) {
    useEffect(() => {
        const onDragOver = (e: DragEvent) => {
            if (!e.dataTransfer?.items.length) return;
            if (!Array.from(e.dataTransfer.items).some(item => item.kind === "file" && item.getAsFile()?.name.endsWith(".css")))
                return;

            e.preventDefault();
            e.dataTransfer.dropEffect = "copy";
        };

        const onDrop = async (e: DragEvent) => {
            e.preventDefault();

            if (!e.dataTransfer?.files.length) return;

            await doUploadThemes(
                Array.from(e.dataTransfer.files).filter(file => file.name.endsWith(".css"))
            );

            refreshThemes();
        };

        window.addEventListener("dragover", onDragOver);
        window.addEventListener("drop", onDrop);

        return () => {
            window.removeEventListener("dragover", onDragOver);
            window.removeEventListener("drop", onDrop);
        };
    }, []);
}

export function LocalThemesTab() {
    const settings = useSettings(["enabledThemes"]);

    const fileInputRef = useRef<HTMLInputElement>(null);

    const [userThemes, setUserThemes] = useState<UserThemeHeader[] | null>(null);
    // These are managed in the Community tab
    const [communityFiles, setCommunityFiles] = useState<string[]>([]);

    useEffect(() => {
        refreshLocalThemes();
    }, []);

    // This condition is compile time so conditional hook is okay
    if (IS_WEB) useDropFile(refreshLocalThemes);

    async function refreshLocalThemes() {
        const [themes, installs] = await Promise.all([RustCordNative.themes.getThemesList(), RustCordNative.store.installed()]);
        setCommunityFiles(installs.filter(i => i.kind === "theme").map(i => themeFileName(i.id)));
        setUserThemes(themes);
    }

    const themes = userThemes?.filter(t => !communityFiles.includes(t.fileName));

    return (
        <>
            <QuickActionCard>
                {IS_WEB ?
                    (
                        <QuickAction
                            text={
                                <span>
                                    Upload theme
                                    <FileInput
                                        ref={fileInputRef}
                                        onChange={async e => {
                                            await onFileUpload(e);
                                            refreshLocalThemes();
                                        }}
                                        multiple={true}
                                        filters={[{ extensions: ["css"] }]}
                                    />
                                </span>
                            }
                            Icon={PlusIcon}
                            style={{ position: "relative" }}
                        />
                    ) : (
                        <QuickAction
                            text="Open themes folder"
                            action={() => RustCordNative.themes.openFolder()}
                            Icon={FolderIcon}
                        />
                    )}
                <QuickAction
                    text="Load missing themes"
                    action={refreshLocalThemes}
                    Icon={RestartIcon}
                />
                <QuickAction
                    text="Edit QuickCSS"
                    action={() => RustCordNative.quickCss.openEditor()}
                    Icon={PaintbrushIcon}
                />

                {isPluginEnabled(ClientThemePlugin.name) && (
                    <QuickAction
                        text="Edit ClientTheme"
                        action={() => openPluginModal(ClientThemePlugin)}
                        Icon={PencilIcon}
                    />
                )}
            </QuickActionCard>

            <Section
                title={`Your themes${themes?.length ? ` (${themes.length})` : ""}`}
                description={IS_WEB ? "Theme files you uploaded. You can also drop them on this page." : "Theme files in your themes folder."}
            >
                {themes?.length === 0 && (
                    <EmptyState title="No theme files yet">
                        <Paragraph>
                            {IS_WEB ? "Upload a .theme.css file" : "Put a .theme.css file in your themes folder, then press Load missing themes"}.
                            Community has themes you can install in one click.
                        </Paragraph>
                    </EmptyState>
                )}
                <div className="vc-settings-grid">
                    {themes?.map(theme => (
                        <ThemeCard
                            key={theme.fileName}
                            enabled={settings.enabledThemes.includes(theme.fileName)}
                            onChange={enabled => onLocalThemeChange(theme.fileName, enabled)}
                            onDelete={async () => {
                                onLocalThemeChange(theme.fileName, false);
                                await RustCordNative.themes.deleteTheme(theme.fileName);
                                refreshLocalThemes();
                            }}
                            theme={theme}
                        />
                    ))}
                </div>
            </Section>

            <Disclosure title="Finding and making themes">
                <Paragraph>
                    Look for theme files in the <Link href="https://betterdiscord.app/themes">BetterDiscord theme list</Link> or
                    on <Link href="https://github.com/search?q=discord+theme">GitHub</Link>. On BetterDiscord, click "Download" and put the .theme.css file in your themes folder.
                </Paragraph>
                <Paragraph>
                    Themes can only load images, fonts and styles from GitHub, GitLab, Codeberg, Imgur, Discord and Google Fonts. Other sites are blocked for security.
                </Paragraph>
            </Disclosure>
        </>
    );
}
