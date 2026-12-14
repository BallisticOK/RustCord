/*
 * RustCord, a Discord client mod
 * Copyright (c) 2026 RustCord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { React } from "@webpack/common";
import type { ReactNode } from "react";

/**
 * Plugins describe UI as plain data: a string, or { type, props, children }.
 * Only the tags and props below are rendered, so plugin UI can't run scripts, load frames or read the page.
 */
export type UINode = string | number | null | undefined | boolean | { type: string; props?: Record<string, any>; children?: UINode | UINode[]; } | UINode[];

const TAGS = new Set([
    "div", "span", "p", "b", "i", "u", "s", "strong", "em", "small", "mark", "code", "pre", "blockquote",
    "h1", "h2", "h3", "h4", "h5", "h6", "ul", "ol", "li", "br", "hr", "a", "img",
    "button", "input", "textarea", "select", "option", "label", "form", "details", "summary",
    "table", "thead", "tbody", "tr", "th", "td", "progress"
]);

const PROPS = new Set([
    "className", "style", "title", "alt", "src", "href", "value", "defaultValue", "checked", "defaultChecked",
    "placeholder", "disabled", "type", "min", "max", "step", "rows", "cols", "colSpan", "rowSpan", "open", "width", "height", "selected", "name"
]);

const EVENTS: Record<string, string> = {
    onClick: "onClick",
    onChange: "onChange",
    onInput: "onInput",
    onSubmit: "onSubmit"
};

const INPUT_TYPES = new Set(["text", "number", "checkbox", "radio", "range", "color", "search"]);
const MAX_NODES = 2000;

export type InvokeCallback = (cb: string, args: unknown[]) => void;

function safeUrl(url: unknown, allowData: boolean) {
    if (typeof url !== "string") return undefined;
    if (allowData && /^data:image\/(png|jpe?g|gif|webp);base64,/i.test(url)) return url;
    try {
        return new URL(url).protocol === "https:" ? url : undefined;
    } catch {
        return undefined;
    }
}

function safeStyle(style: unknown) {
    if (!style || typeof style !== "object") return undefined;
    const out: Record<string, string | number> = {};
    for (const [key, value] of Object.entries(style)) {
        if (typeof value !== "string" && typeof value !== "number") continue;
        // url() could load remote content and expression()/behavior are legacy script hooks
        if (typeof value === "string" && /url\s*\(|expression\s*\(|behavior|javascript:/i.test(value)) continue;
        out[key] = value;
    }
    return out;
}

/** Renders a plugin UI description. `invoke` runs a plugin callback when the user interacts with it */
export function renderTree(node: UINode, invoke: InvokeCallback, budget = { n: MAX_NODES }): ReactNode {
    if (budget.n-- <= 0) return null;
    if (node == null || typeof node === "boolean") return null;
    if (typeof node === "string" || typeof node === "number") return String(node);
    if (Array.isArray(node)) return node.map((child, i) => <React.Fragment key={i}>{renderTree(child, invoke, budget)}</React.Fragment>);
    if (typeof node !== "object" || typeof node.type !== "string") return null;

    const type = node.type.toLowerCase();
    if (!TAGS.has(type)) return null;

    const props: Record<string, any> = {};
    for (const [key, value] of Object.entries(node.props ?? {})) {
        if (key in EVENTS && value && typeof value === "object" && typeof value.__cb === "string") {
            const cb = value.__cb;
            props[EVENTS[key]] = (e: React.SyntheticEvent<any>) => {
                if (key === "onSubmit" || type === "a") e.preventDefault();
                const target = e.currentTarget as HTMLInputElement;
                invoke(cb, [{ value: target?.value, checked: target?.checked }]);
            };
        } else if (PROPS.has(key)) {
            props[key] = value;
        }
    }

    if ("style" in props) props.style = safeStyle(props.style);
    if (type === "img") props.src = safeUrl(props.src, true);
    if (type === "input" && props.type && !INPUT_TYPES.has(String(props.type))) props.type = "text";
    if (type === "a") {
        const href = safeUrl(props.href, false);
        delete props.href;
        if (href) {
            const userClick = props.onClick;
            props.href = href;
            props.onClick = (e: React.MouseEvent) => {
                e.preventDefault();
                userClick?.(e);
                RustCordNative.native.openExternal(href);
            };
        }
    }
    if (type === "form" && !props.onSubmit) props.onSubmit = (e: React.FormEvent) => e.preventDefault();

    const children = renderTree(node.children ?? null, invoke, budget);
    return React.createElement(type, { ...props, className: ["vc-cp-ui", props.className].filter(Boolean).join(" ") }, children ?? undefined);
}
