/*
 * RustCord, a Discord client mod
 * Copyright (c) 2026 RustCord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { ApplicationCommandInputType } from "@api/Commands";
import * as DataStore from "@api/DataStore";
import { showNotification } from "@api/Notifications";
import { crashedPlugins } from "@api/PluginManager";
import { PlainSettings, Settings } from "@api/Settings";
import { Button } from "@components/Button";
import ErrorBoundary from "@components/ErrorBoundary";
import { Heading } from "@components/Heading";
import { Margins } from "@components/margins";
import { Paragraph } from "@components/Paragraph";
import { RenderModalProps } from "@rustcord/discord-types";
import { Devs } from "@utils/constants";
import definePlugin from "@utils/types";
import { Modal, openModal } from "@webpack/common";
import { patches, patchFailures } from "@webpack/patcher";

import Plugins from "~plugins";

const BISECT_KEY = "PatchHealth_bisect";

interface BisectState {
    /** Plugins that were enabled before bisecting, restored at the end */
    original: string[];
    /** Plugins that may still be causing the problem */
    candidates: string[];
    /** The half of the candidates that is disabled in the current step */
    disabled: string[];
}

const pluginName = "PatchHealth";
let checked = false;

async function saveAndReload() {
    await RustCordNative.settings.set(PlainSettings);
    location.reload();
}

function applyStep(state: BisectState) {
    for (const name of state.original) {
        Settings.plugins[name].enabled = !state.disabled.includes(name);
    }
}

async function startBisect() {
    const original = Object.keys(Plugins).filter(name =>
        name !== pluginName && !Plugins[name].required && Settings.plugins[name]?.enabled
    );
    const state: BisectState = { original, candidates: original, disabled: original.slice(0, Math.ceil(original.length / 2)) };

    await DataStore.set(BISECT_KEY, state);
    applyStep(state);
    await saveAndReload();
}

async function finishBisect(state: BisectState, culprit?: string) {
    for (const name of state.original) Settings.plugins[name].enabled = true;
    await DataStore.del(BISECT_KEY);
    if (culprit) await DataStore.set(`${BISECT_KEY}_result`, culprit);
    await saveAndReload();
}

async function answerBisect(state: BisectState, stillBroken: boolean) {
    // If the problem is gone, it's caused by one of the plugins we disabled; otherwise it's among the ones still enabled
    const candidates = stillBroken
        ? state.candidates.filter(name => !state.disabled.includes(name))
        : state.disabled;

    if (candidates.length <= 1) return finishBisect(state, candidates[0] ?? "none of your plugins");

    const next: BisectState = { ...state, candidates, disabled: candidates.slice(0, Math.ceil(candidates.length / 2)) };
    await DataStore.set(BISECT_KEY, next);
    applyStep(next);
    await saveAndReload();
}

function BisectModal({ modalProps, state }: { modalProps: RenderModalProps; state: BisectState; }) {
    const steps = Math.ceil(Math.log2(state.candidates.length));

    return (
        <Modal
            {...modalProps}
            title="Finding the broken plugin"
            actions={[
                { text: "Stop and restore", variant: "secondary", onClick: () => finishBisect(state) },
                { text: "Problem is gone", variant: "secondary", onClick: () => answerBisect(state, false) },
                { text: "Still broken", variant: "primary", onClick: () => answerBisect(state, true) }
            ]}
        >
            <Paragraph className={Margins.bottom8}>
                {state.disabled.length} of {state.candidates.length} suspect plugins are switched off right now.
                Try whatever was broken, then tell RustCord whether it still happens. About {steps} more step{steps === 1 ? "" : "s"} to go.
            </Paragraph>
            <Paragraph>Your plugins are restored when this finishes or when you stop.</Paragraph>
        </Modal>
    );
}

function HealthModal({ modalProps }: { modalProps: RenderModalProps; }) {
    // Patches with "all" stay in the list on purpose, the rest are removed once they match
    const unmatched = patches.filter(p => !p.all);
    const byPlugin = Map.groupBy(patchFailures, f => f.plugin);

    return (
        <Modal {...modalProps} title="Patch health" size="lg">
            <Heading className={Margins.bottom8}>Plugins that crashed while starting</Heading>
            <Paragraph className={Margins.bottom16}>
                {crashedPlugins.length
                    ? crashedPlugins.map(c => `${c.name}: ${String(c.error)}`).join("\n")
                    : "None. Plugins that crash on start are switched off automatically."}
            </Paragraph>

            <Heading className={Margins.bottom8}>Patches that no longer match Discord's code</Heading>
            <Paragraph className={Margins.bottom16}>
                {byPlugin.size
                    ? [...byPlugin].map(([plugin, list]) => `${plugin}: ${list.length} replacement${list.length === 1 ? "" : "s"} ${list.some(f => f.kind === "error") ? "errored" : "had no effect"}`).join("\n")
                    : "None so far."}
            </Paragraph>

            <Heading className={Margins.bottom8}>Patches whose module wasn't found yet</Heading>
            <Paragraph className={Margins.bottom16}>
                {unmatched.length
                    ? `${unmatched.map(p => p.plugin).filter((p, i, a) => a.indexOf(p) === i).join(", ")}. Some of these target parts of Discord that only load when you open them, like settings or context menus.`
                    : "None."}
            </Paragraph>

            <Heading className={Margins.bottom8}>Something broken and not sure which plugin?</Heading>
            <Paragraph className={Margins.bottom8}>
                RustCord can switch plugins off in halves and reload until it finds the one causing the problem. Each step reloads Discord.
            </Paragraph>
            <Button onClick={startBisect}>Find the broken plugin</Button>
        </Modal>
    );
}

const openHealth = () => void openModal(props => <ErrorBoundary><HealthModal modalProps={props} /></ErrorBoundary>);

export default definePlugin({
    name: "PatchHealth",
    description: "See which plugins crashed or have patches that broke after a Discord update, and find the plugin behind a bug by switching plugins off in halves",
    tags: ["Developers", "Utility"],
    authors: [Devs.BallisticOK],
    enabledByDefault: true,

    commands: [{
        name: "patchhealth",
        description: "Show broken plugins and patches",
        inputType: ApplicationCommandInputType.BUILT_IN,
        execute: openHealth
    }],

    flux: {
        async CONNECTION_OPEN() {
            // Fires again on every reconnect
            if (checked) return;
            checked = true;

            const bisect = await DataStore.get<BisectState>(BISECT_KEY);
            if (bisect) {
                openModal(props => <ErrorBoundary><BisectModal modalProps={props} state={bisect} /></ErrorBoundary>, { onCloseRequest: () => { } });
                return;
            }

            const result = await DataStore.get<string>(`${BISECT_KEY}_result`);
            if (result) {
                await DataStore.del(`${BISECT_KEY}_result`);
                showNotification({ title: "Found the broken plugin", body: `The problem comes from ${result}. Your other plugins have been restored.`, permanent: true });
            }

            if (crashedPlugins.length) {
                showNotification({
                    title: "Some plugins were switched off",
                    body: `${crashedPlugins.map(c => c.name).join(", ")} crashed while starting. Click for details.`,
                    onClick: openHealth
                });
            }
        }
    }
});
