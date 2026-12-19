/*
 * RustCord, a modification for Discord's desktop app
 * Copyright (c) 2023 Vendicated and contributors
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU General Public License for more details.
 *
 * You should have received a copy of the GNU General Public License
 * along with this program.  If not, see <https://www.gnu.org/licenses/>.
*/

import { FormSwitch } from "@components/FormSwitch";
import { RenderModalProps } from "@rustcord/discord-types";
import { Modal, openModal, SearchableSelect, TextInput, useEffect, useMemo, useState } from "@webpack/common";

import { FUN_MODE_OPTIONS, funLabel, transformFun } from "./funLanguages";
import { settings } from "./settings";
import { cl, getLanguages } from "./utils";

type LangKey = "receivedInput" | "receivedOutput" | "sentInput" | "sentOutput";

function LangPicker({ settingsKey, includeAuto }: { settingsKey: LangKey; includeAuto: boolean; }) {
    const store = settings.use([settingsKey, "service"]);
    const current = store[settingsKey];

    const options = useMemo(() => {
        const opts: { value: string; label: string; }[] =
            Object.entries(getLanguages()).map(([value, label]) => ({ value, label }));
        if (!includeAuto) opts.shift(); // drop "Detect language"
        return opts;
    }, [includeAuto, store.service]);

    return (
        <SearchableSelect
            options={options}
            value={options.find(o => o.value === current)?.value}
            placeholder="Select…"
            maxVisibleItems={6}
            closeOnSelect={true}
            onChange={(v: string) => settings.store[settingsKey] = v}
        />
    );
}

function SwapButton({ kind }: { kind: "received" | "sent"; }) {
    settings.use([`${kind}Input`, `${kind}Output`]);

    const swap = () => {
        const input = settings.store[`${kind}Input`];
        const output = settings.store[`${kind}Output`];
        // "Detect language" can't be a target, so keep the target real on swap
        settings.store[`${kind}Input`] = output;
        settings.store[`${kind}Output`] = input === "auto" ? output : input;
    };

    return (
        <button type="button" className={cl("swap")} onClick={swap} aria-label="Swap languages" title="Swap">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
                <path d="M7 4 3 8l4 4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M3 8h14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                <path d="m17 20 4-4-4-4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M21 16H7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
        </button>
    );
}

function DirectionCard({ emoji, title, kind }: { emoji: string; title: string; kind: "received" | "sent"; }) {
    return (
        <div className={cl("card")}>
            <div className={cl("card-head")}><span className={cl("card-emoji")}>{emoji}</span>{title}</div>
            <div className={cl("langrow")}>
                <div className={cl("field-wrap")}>
                    <span className={cl("field-label")}>From</span>
                    <LangPicker settingsKey={`${kind}Input`} includeAuto />
                </div>
                <SwapButton kind={kind} />
                <div className={cl("field-wrap")}>
                    <span className={cl("field-label")}>To</span>
                    <LangPicker settingsKey={`${kind}Output`} includeAuto={false} />
                </div>
            </div>
        </div>
    );
}

function FunModeSection() {
    const { funMode } = settings.use(["funMode"]);
    const [sample, setSample] = useState("hello friend, how are you?");
    const [out, setOut] = useState("");
    const [busy, setBusy] = useState(false);

    const active = funMode !== "off";

    useEffect(() => {
        let cancelled = false;
        if (!active || !sample.trim()) { setOut(""); return; }
        setBusy(true);
        (async () => {
            try {
                const r = await transformFun(funMode, sample);
                if (!cancelled) setOut(r);
            } catch {
                if (!cancelled) setOut("");
            } finally {
                if (!cancelled) setBusy(false);
            }
        })();
        return () => { cancelled = true; };
    }, [funMode, sample, active]);

    return (
        <div className={cl("card", { "fun-active": active })}>
            <div className={cl("card-head")}>
                <span className={cl("card-emoji")}>🎉</span>Fun mode
                {active && <span className={cl("fun-badge")}>ON · {funLabel(funMode)}</span>}
            </div>
            <span className={cl("field-label")}>Turn every message you send into…</span>
            <SearchableSelect
                options={FUN_MODE_OPTIONS}
                value={FUN_MODE_OPTIONS.find(o => o.value === funMode)?.value}
                placeholder="✨ Off (send normally)"
                maxVisibleItems={8}
                closeOnSelect={true}
                onChange={(v: string) => settings.store.funMode = v}
            />
            {active && (
                <>
                    <TextInput value={sample} onChange={setSample} placeholder="Type to preview…" />
                    <div className={cl("preview-arrow")}>↓</div>
                    <div className={cl("preview-out", { "preview-busy": busy })}>{busy ? "…" : (out || "…")}</div>
                    <div className={cl("fun-hint")}>Everything you send becomes this until you set Fun mode back to Off.</div>
                </>
            )}
        </div>
    );
}

function TranslateModal({ rootProps }: { rootProps: RenderModalProps; }) {
    const { autoTranslate } = settings.use(["autoTranslate"]);

    return (
        <Modal {...rootProps} title="Translate">
            <div className={cl("modal")}>
                <FunModeSection />

                <div className={cl("divider-label")}>Real translation</div>

                <DirectionCard emoji="✈️" title="Your messages" kind="sent" />
                <DirectionCard emoji="📥" title="Incoming messages" kind="received" />

                <div className={cl("card")}>
                    <FormSwitch
                        title="Auto Translate"
                        description={settings.def.autoTranslate.description}
                        value={autoTranslate}
                        onChange={v => settings.store.autoTranslate = v}
                        hideBorder
                    />
                </div>
            </div>
        </Modal>
    );
}

export function openTranslateModal() {
    openModal(props => <TranslateModal rootProps={props} />);
}
