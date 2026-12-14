/*
 * RustCord, a Discord client mod
 * Copyright (c) 2026 RustCord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import ErrorBoundary from "@components/ErrorBoundary";
import { Heading } from "@components/Heading";
import { Margins } from "@components/margins";
import { Paragraph } from "@components/Paragraph";
import { Modal, openModal } from "@webpack/common";

import { CustomPluginMeta, PERMISSIONS } from "./meta";

/** Asks the user to approve everything a plugin requests. Resolves true if they allow it */
export function askForPermissions(meta: CustomPluginMeta) {
    return new Promise<boolean>(resolve => {
        let answered = false;
        const answer = (value: boolean) => {
            if (answered) return;
            answered = true;
            resolve(value);
        };

        const canExfiltrate = meta.permissions.includes("network")
            && meta.permissions.some(p => ["messages.read", "ui.messages", "messages.intercept", "users.read", "channels.read"].includes(p));

        openModal(props => (
            <ErrorBoundary>
                <Modal
                    {...props}
                    title={`Allow ${meta.name}?`}
                    actions={[
                        { text: "Cancel", variant: "secondary", onClick: () => { answer(false); props.onClose(); } },
                        { text: "Allow and enable", variant: "primary", onClick: () => { answer(true); props.onClose(); } }
                    ]}
                >
                    <Paragraph className={Margins.bottom16}>
                        {meta.name} {meta.version} by {meta.author} runs in a sandbox. It can never see your password or login token,
                        and it can only do what you allow here.
                    </Paragraph>

                    {meta.permissions.length
                        ? <>
                            <Heading tag="h5" className={Margins.bottom8}>It's asking to:</Heading>
                            <ul className="vc-cp-permissions">
                                {meta.permissions.map(p => (
                                    <li key={p} className={`vc-cp-risk-${PERMISSIONS[p].risk}`}>{PERMISSIONS[p].label}</li>
                                ))}
                            </ul>
                        </>
                        : <Paragraph>It doesn't need any special permissions.</Paragraph>}

                    {meta.permissions.includes("network") && (
                        <>
                            <Heading tag="h5" className={Margins.top16}>Sites it can connect to:</Heading>
                            <Paragraph>{meta.network.length ? meta.network.join(", ") : "None listed, so it can't connect anywhere."}</Paragraph>
                        </>
                    )}

                    {canExfiltrate && (
                        <Paragraph className={`${Margins.top16} vc-cp-warning`}>
                            This plugin can read information from Discord and send it to the sites above. Only allow it if you trust whoever made it.
                        </Paragraph>
                    )}
                </Modal>
            </ErrorBoundary>
        ), { onCloseCallback: () => answer(false) });
    });
}
