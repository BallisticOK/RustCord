/*
 * RustCord, a Discord client mod
 * Copyright (c) 2025 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { Button } from "@components/Button";
import { Link } from "@components/Link";
import { Paragraph } from "@components/Paragraph";
import { Group, Notice, Section, SettingRow } from "@components/settings/Layout";
import { pluralise } from "@utils/misc";
import { promptToRestart } from "@utils/promptToRestart";
import { changes, checkForUpdates, update, updateError } from "@utils/updater";
import { React, showToast, useState } from "@webpack/common";

import { runWithDispatch } from "./runWithDispatch";

export interface CommonProps {
    repo: string;
    repoPending: boolean;
}

export function HashLink({ repo, hash, disabled = false }: { repo: string, hash: string, disabled?: boolean; }) {
    return (
        <Link href={`${repo}/commit/${hash}`} disabled={disabled}>
            {hash}
        </Link>
    );
}

export function Changes({ updates, repo, repoPending }: CommonProps & { updates: typeof changes; }) {
    return (
        <Section title="What's new">
            <Group>
                {updates.map(({ hash, author, message }) => (
                    <SettingRow key={hash} title={message} description={`by ${author}`}>
                        <code>
                            <HashLink {...{ repo, hash }} disabled={repoPending} />
                        </code>
                    </SettingRow>
                ))}
            </Group>
        </Section>
    );
}

export function Newer(props: CommonProps) {
    return (
        <>
            <Notice variant="warning" title="Your copy is ahead of the latest version">
                <Paragraph>Your local copy has more recent commits. Please stash or reset them.</Paragraph>
            </Notice>
            <Changes {...props} updates={changes} />
        </>
    );
}

export function Updatable(props: CommonProps) {
    const [updates, setUpdates] = useState(changes);
    const [isChecking, setIsChecking] = useState(false);
    const [isUpdating, setIsUpdating] = useState(false);

    const isOutdated = (updates?.length ?? 0) > 0;
    const hasFailed = !updates && !!updateError;

    const checkButton = (
        <Button
            size="small"
            variant="secondary"
            disabled={isUpdating || isChecking}
            onClick={runWithDispatch(setIsChecking, async () => {
                const outdated = await checkForUpdates();

                if (outdated) {
                    setUpdates(changes);
                } else {
                    setUpdates([]);

                    showToast({ text: "No updates found!", position: "bottom" });
                }
            })}
        >
            {isChecking ? "Checking..." : "Check for updates"}
        </Button>
    );

    const updateButton = (
        <Button
            size="small"
            disabled={isUpdating || isChecking}
            onClick={runWithDispatch(setIsUpdating, async () => {
                if (await update()) {
                    setUpdates([]);

                    promptToRestart("relaunch", {
                        title: "Update Success!",
                        subtitle: "Successfully updated. Restart now to apply the changes?",
                        confirmText: "Restart",
                        cancelText: "Not now!"
                    });
                }
            })}
        >
            {isUpdating ? "Updating..." : "Update now"}
        </Button>
    );

    if (hasFailed) {
        return (
            <Notice variant="danger" title="Couldn't check for updates" actions={checkButton}>
                <Paragraph>{updateError.stderr || updateError.stdout || "An unknown error occurred. Check the console for more info"}</Paragraph>
            </Notice>
        );
    }

    return (
        <>
            <Notice
                variant={isOutdated ? "info" : "success"}
                title={isOutdated ? "An update is ready" : "RustCord is up to date"}
                actions={<>{checkButton}{isOutdated && updateButton}</>}
            >
                {isOutdated && <Paragraph>{pluralise(updates.length, "change")} since your version. Discord restarts to finish.</Paragraph>}
            </Notice>

            {isOutdated && <Changes updates={updates} {...props} />}
        </>
    );
}
