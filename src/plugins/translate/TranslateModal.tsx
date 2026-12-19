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

import { FunLanguages, isFunLanguage } from "./funLanguages";
import { settings } from "./settings";
import { cl, getLanguages, translate } from "./utils";

type LangKey = "receivedInput" | "receivedOutput" | "sentInput" | "sentOutput";

function buildOptions(includeAuto: boolean, includeFun: boolean, funOn: boolean) {
    const options: { value: string; label: string; }[] =
        Object.entries(getLanguages()).map(([value, label]) => ({ value, label }));
    if (!includeAuto) options.shift(); // drop "Detect language"
    if (includeFun && funOn)
        options.push(...Object.entries(FunLanguages).map(([value, label]) => ({ value, label })));
    return options;
}

function LangPicker({ settingsKey, includeAuto, includeFun }: { settingsKey: LangKey; includeAuto: boolean; includeFun: boolean; }) {
    const store = settings.use([settingsKey, "enableFunLanguages", "service"]);
    const current = store[settingsKey];

    const options = useMemo(
        () => buildOptions(includeAuto, includeFun, store.enableFunLanguages),
        [includeAuto, includeFun, store.enableFunLanguages, store.service]
    );

    return (
        <div className={cl("field")}>
            <SearchableSelect
                options={options}
                value={options.find(o => o.value === current)?.value}
                placeholder="Select…"
                maxVisibleItems={6}
                closeOnSelect={true}
                onChange={(v: string) => settings.store[settingsKey] = v}
            />
        </div>
    );
}

function SwapButton({ kind }: { kind: "received" | "sent"; }) {
    settings.use([`${kind}Input`, `${kind}Output`]);

    const swap = () => {
        const input = settings.store[`${kind}Input`];
        const output = settings.store[`${kind}Output`];
        // "Detect language" / fun codes can't be a source, so fall back sensibly
        settings.store[`${kind}Input`] = (output === "auto" || isFunLanguage(output)) ? "auto" : output;
        settings.store[`${kind}Output`] = (input === "auto" || isFunLanguage(input)) ? (output === "auto" ? "en" : output) : input;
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
                    <LangPicker settingsKey={`${kind}Input`} includeAuto includeFun={false} />
                </div>
                <SwapButton kind={kind} />
                <div className={cl("field-wrap")}>
                    <span className={cl("field-label")}>To</span>
                    <LangPicker settingsKey={`${kind}Output`} includeAuto={false} includeFun />
                </div>
            </div>
        </div>
    );
}

function LivePreview() {
    const { sentInput, sentOutput, service, enableFunLanguages } = settings.use(["sentInput", "sentOutput", "service", "enableFunLanguages"]);
    const [sample, setSample] = useState("Hello there! :)");
    const [preview, setPreview] = useState("");
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        let cancelled = false;
        if (!sample.trim()) { setPreview(""); return; }
        setBusy(true);
        const timer = setTimeout(async () => {
            try {
                const res = await translate("sent", sample);
                if (!cancelled) setPreview(res.text);
            } catch {
                if (!cancelled) setPreview("");
            } finally {
                if (!cancelled) setBusy(false);
            }
        }, 550);
        return () => { cancelled = true; clearTimeout(timer); };
    }, [sample, sentInput, sentOutput, service, enableFunLanguages]);

    return (
        <div className={cl("card")}>
            <div className={cl("card-head")}>
                <span className={cl("card-emoji")}>✨</span>Live preview
                <span className={cl("preview-note")}>uses your “To” language</span>
            </div>
            <TextInput value={sample} onChange={setSample} placeholder="Type something to preview…" />
            <div className={cl("preview-arrow")}>↓</div>
            <div className={cl("preview-out", { "preview-busy": busy })}>
                {busy ? "translating…" : (preview || "…")}
            </div>
        </div>
    );
}

function TranslateModal({ rootProps }: { rootProps: RenderModalProps; }) {
    const { autoTranslate, enableFunLanguages, fullTrainDoorDictionary } = settings.use(["autoTranslate", "enableFunLanguages", "fullTrainDoorDictionary"]);

    return (
        <Modal {...rootProps} title="Translate">
            <div className={cl("modal")}>
                <DirectionCard emoji="✈️" title="Your messages" kind="sent" />
                <DirectionCard emoji="📥" title="Incoming messages" kind="received" />

                <LivePreview />

                <div className={cl("card")}>
                    <FormSwitch
                        title="Auto Translate"
                        description={settings.def.autoTranslate.description}
                        value={autoTranslate}
                        onChange={v => settings.store.autoTranslate = v}
                        hideBorder
                    />
                    <FormSwitch
                        title="🎉 Fun languages"
                        description="Add novelty languages (UwU, Morse, enchanting table, TrainDoor…) to the “To” lists. All on-device."
                        value={enableFunLanguages}
                        onChange={v => settings.store.enableFunLanguages = v}
                        hideBorder
                    />
                    {enableFunLanguages && (
                        <FormSwitch
                            title="🚆 Full TrainDoor dictionary"
                            description={settings.def.fullTrainDoorDictionary.description}
                            value={fullTrainDoorDictionary}
                            onChange={v => settings.store.fullTrainDoorDictionary = v}
                            hideBorder
                        />
                    )}
                </div>
            </div>
        </Modal>
    );
}

export function openTranslateModal() {
    openModal(props => <TranslateModal rootProps={props} />);
}
