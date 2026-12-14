// Small UI kit for the admin dashboard: toasts, dialogs, charts, tables. Text only, never HTML.

import { h } from "@scripts/store";

export { h };

export const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

export const fmtNum = (n: number) => new Intl.NumberFormat("en").format(n);

export function timeAgo(ms: number) {
    if (!ms) return "never";
    const s = Math.round((Date.now() - ms) / 1000);
    if (s < 60) return "just now";
    const units: [number, string][] = [[60, "minute"], [3600, "hour"], [86400, "day"], [2592000, "month"], [31536000, "year"]];
    let label = "";
    for (let i = units.length - 1; i >= 0; i--) {
        const [size, name] = units[i];
        if (s >= size) {
            const n = Math.floor(s / size);
            label = `${n} ${name}${n === 1 ? "" : "s"} ago`;
            break;
        }
    }
    return label;
}

export function duration(sec: number) {
    const d = Math.floor(sec / 86400), hh = Math.floor((sec % 86400) / 3600), m = Math.floor((sec % 3600) / 60);
    return d ? `${d}d ${hh}h` : hh ? `${hh}h ${m}m` : `${m}m`;
}

export const bytes = (n: number) =>
    n > 1 << 30 ? `${(n / (1 << 30)).toFixed(1)} GB` : n > 1 << 20 ? `${(n / (1 << 20)).toFixed(1)} MB` : `${(n / 1024).toFixed(0)} KB`;

// #region toasts and dialogs

export function toast(text: string, kind: "good" | "bad" | "info" = "good") {
    let host = document.getElementById("toasts");
    if (!host) {
        host = h("div", { id: "toasts" });
        document.body.append(host);
    }
    const el = h("div", { class: `toast toast-${kind}` }, h("span", { class: "toast-icon" }, kind === "good" ? "✓" : kind === "bad" ? "!" : "i"), text);
    host.append(el);
    setTimeout(() => el.classList.add("out"), 3200);
    setTimeout(() => el.remove(), 3600);
}

interface DialogOptions {
    title: string;
    body?: string | Node;
    confirm?: string;
    danger?: boolean;
    input?: { placeholder?: string; value?: string; multiline?: boolean; };
}

/** Promise-based modal. Resolves to the input value (or "" without input), or null when cancelled. */
export function dialog(opts: DialogOptions): Promise<string | null> {
    return new Promise(resolve => {
        const field = opts.input
            ? (opts.input.multiline ? h("textarea", { class: "input", placeholder: opts.input.placeholder ?? "", rows: "3" }) : h("input", { class: "input", placeholder: opts.input.placeholder ?? "" })) as HTMLInputElement
            : null;
        if (field && opts.input?.value) field.value = opts.input.value;

        const close = (v: string | null) => {
            back.classList.add("out");
            setTimeout(() => back.remove(), 180);
            removeEventListener("keydown", onKey);
            resolve(v);
        };
        const onKey = (e: KeyboardEvent) => {
            if (e.key === "Escape") close(null);
            if (e.key === "Enter" && !(field instanceof HTMLTextAreaElement)) close(field ? field.value : "");
        };

        const back: HTMLDivElement = h("div", { class: "modal-back", onclick: (e: Event) => e.target === back && close(null) },
            h("div", { class: "modal", role: "dialog", "aria-modal": "true" },
                h("h3", null, opts.title),
                typeof opts.body === "string" ? h("p", null, opts.body) : opts.body ?? null,
                field,
                h("div", { class: "modal-actions" },
                    h("button", { class: "btn", onclick: () => close(null) }, "Cancel"),
                    h("button", { class: `btn ${opts.danger ? "btn-bad" : "btn-primary"}`, onclick: () => close(field ? field.value : "") }, opts.confirm ?? "OK")
                )
            )
        );
        document.body.append(back);
        addEventListener("keydown", onKey);
        ((field ?? back.querySelector(".modal-actions .btn:last-child")) as HTMLElement | null)?.focus();
    });
}

export const confirmDialog = async (title: string, body?: string, confirm = "Yes", danger = false) =>
    (await dialog({ title, body, confirm, danger })) !== null;

// #endregion

// #region charts

const SVG = "http://www.w3.org/2000/svg";

function svg<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number> = {}) {
    const el = document.createElementNS(SVG, tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
    return el;
}

let gradId = 0;

/** A tiny line for KPI cards */
export function sparkline(values: number[], color = "var(--accentPurple)") {
    const w = 120, ht = 36;
    const root = svg("svg", { viewBox: `0 0 ${w} ${ht}`, class: "spark", preserveAspectRatio: "none" });
    if (values.length < 2) values = [values[0] ?? 0, values[0] ?? 0];
    const max = Math.max(...values), min = Math.min(...values);
    const span = max - min || 1;
    const pts = values.map((v, i) => [(i / (values.length - 1)) * w, ht - 3 - ((v - min) / span) * (ht - 8)]);
    const id = `sg${gradId++}`;
    const defs = svg("defs");
    const g = svg("linearGradient", { id, x1: 0, y1: 0, x2: 0, y2: 1 });
    g.append(svg("stop", { offset: "0%", "stop-color": color, "stop-opacity": 0.35 }), svg("stop", { offset: "100%", "stop-color": color, "stop-opacity": 0 }));
    defs.append(g);
    const line = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
    root.append(defs,
        svg("path", { d: `${line} L${w},${ht} L0,${ht} Z`, fill: `url(#${id})` }),
        svg("path", { d: line, fill: "none", stroke: color, "stroke-width": 2, "stroke-linejoin": "round", "stroke-linecap": "round", "vector-effect": "non-scaling-stroke" }));
    return root;
}

export interface Series {
    label: string;
    color: string;
    values: number[];
}

/** Area chart with axis, grid and hover tooltip */
export function areaChart(labels: string[], series: Series[], height = 260) {
    const wrap = h("div", { class: "chart" });
    const tip = h("div", { class: "chart-tip", hidden: true });
    const w = 800, ht = height, padL = 40, padB = 26, padT = 12, padR = 10;
    const root = svg("svg", { viewBox: `0 0 ${w} ${ht}`, preserveAspectRatio: "none" });
    const all = series.flatMap(s => s.values);
    const max = Math.max(1, ...all);
    // Four whole-number steps of 1, 2 or 5 × 10^k, so the axis labels never repeat
    const niceMax = (() => {
        const raw = max / 4;
        const p = Math.pow(10, Math.floor(Math.log10(raw)));
        const step = [1, 2, 5, 10].map(m => m * p).find(s => s >= raw)!;
        return Math.max(4, Math.ceil(step) * 4);
    })();
    const n = Math.max(labels.length, 2);
    const x = (i: number) => padL + (i / (n - 1)) * (w - padL - padR);
    const y = (v: number) => padT + (1 - v / niceMax) * (ht - padT - padB);

    for (let i = 0; i <= 4; i++) {
        const v = (niceMax / 4) * i;
        root.append(svg("line", { x1: padL, x2: w - padR, y1: y(v), y2: y(v), class: "grid-line" }));
        const t = svg("text", { x: padL - 8, y: y(v) + 4, class: "axis", "text-anchor": "end" });
        t.textContent = v >= 1000 ? `${(v / 1000).toFixed(1)}k` : String(Math.round(v));
        root.append(t);
    }
    const step = Math.max(1, Math.ceil(labels.length / 7));
    labels.forEach((l, i) => {
        if (i % step && i !== labels.length - 1) return;
        const t = svg("text", { x: x(i), y: ht - 6, class: "axis", "text-anchor": "middle" });
        t.textContent = l.slice(5);
        root.append(t);
    });

    const defs = svg("defs");
    root.append(defs);
    for (const s of series) {
        const id = `ag${gradId++}`;
        const g = svg("linearGradient", { id, x1: 0, y1: 0, x2: 0, y2: 1 });
        g.append(svg("stop", { offset: "0%", "stop-color": s.color, "stop-opacity": 0.32 }), svg("stop", { offset: "100%", "stop-color": s.color, "stop-opacity": 0 }));
        defs.append(g);
        const vals = s.values.length === 1 ? [s.values[0], s.values[0]] : s.values;
        const pts = vals.map((v, i) => [x(i), y(v)]);
        const line = pts.map(([px, py], i) => `${i ? "L" : "M"}${px.toFixed(1)},${py.toFixed(1)}`).join(" ");
        root.append(
            svg("path", { d: `${line} L${pts.at(-1)![0]},${y(0)} L${pts[0][0]},${y(0)} Z`, fill: `url(#${id})`, class: "area" }),
            svg("path", { d: line, fill: "none", stroke: s.color, "stroke-width": 2.5, "stroke-linejoin": "round", "vector-effect": "non-scaling-stroke", class: "line" })
        );
    }

    const cursor = svg("line", { y1: padT, y2: ht - padB, class: "cursor", visibility: "hidden" });
    root.append(cursor);
    wrap.append(root, tip);

    root.addEventListener("mousemove", (e: MouseEvent) => {
        const r = root.getBoundingClientRect();
        const px = ((e.clientX - r.left) / r.width) * w;
        const i = Math.max(0, Math.min(labels.length - 1, Math.round(((px - padL) / (w - padL - padR)) * (n - 1))));
        cursor.setAttribute("x1", String(x(i)));
        cursor.setAttribute("x2", String(x(i)));
        cursor.setAttribute("visibility", "visible");
        tip.hidden = false;
        tip.replaceChildren(h("b", null, labels[i] ?? ""), ...series.map(s => h("div", null, h("i", { style: `background:${s.color}` }), `${s.label}: `, h("strong", null, fmtNum(s.values[i] ?? 0)))));
        const left = (x(i) / w) * r.width;
        tip.style.left = `${Math.min(r.width - 170, Math.max(0, left + 12))}px`;
    });
    root.addEventListener("mouseleave", () => {
        tip.hidden = true;
        cursor.setAttribute("visibility", "hidden");
    });
    return wrap;
}

export const PALETTE = ["#a78bfa", "#ff8fc7", "#7fd6ff", "#8ee6b8", "#ffd66b", "#ffb072", "#6ee7f0", "#c4b5fd"];

/** Donut with a legend */
export function donut(entries: [string, number][]) {
    const total = entries.reduce((n, [, v]) => n + v, 0) || 1;
    const root = svg("svg", { viewBox: "0 0 42 42", class: "donut" });
    root.append(svg("circle", { cx: 21, cy: 21, r: 15.9, fill: "none", stroke: "currentColor", "stroke-opacity": 0.08, "stroke-width": 6 }));
    let offset = 25;
    const legend = h("ul", { class: "legend" });
    entries.slice(0, 8).forEach(([label, v], i) => {
        const pct = (v / total) * 100;
        root.append(svg("circle", { cx: 21, cy: 21, r: 15.9, fill: "none", stroke: PALETTE[i], "stroke-width": 6, "stroke-dasharray": `${pct} ${100 - pct}`, "stroke-dashoffset": offset }));
        offset -= pct;
        legend.append(h("li", null, h("i", { style: `background:${PALETTE[i]}` }), h("code", null, label || "unknown"), h("b", null, `${fmtNum(v)} · ${Math.round(pct)}%`)));
    });
    const center = svg("text", { x: 21, y: 23.5, "text-anchor": "middle", class: "donut-total" });
    center.textContent = fmtNum(total);
    root.append(center);
    return h("div", { class: "donut-wrap" }, root, legend);
}

// #endregion

// #region tables

export interface Column<T> {
    label: string;
    cell: (row: T) => Node | string;
    sort?: (row: T) => string | number;
    width?: string;
}

/** Sortable table. Returns the element and a function to re-render with new rows. */
export function table<T>(columns: Column<T>[], empty = "Nothing here yet.", onRow?: (row: T) => void) {
    let rows: T[] = [];
    let sortCol = -1, dir = 1;
    const thead = h("thead");
    const tbody = h("tbody");
    const el = h("div", { class: "table-wrap" }, h("table", { class: "dt" }, thead, tbody));

    function head() {
        thead.replaceChildren(h("tr", null, ...columns.map((c, i) =>
            h("th", {
                style: c.width ? `width:${c.width}` : undefined,
                class: c.sort ? "sortable" : undefined,
                onclick: c.sort ? () => {
                    dir = sortCol === i ? -dir : 1;
                    sortCol = i;
                    render();
                } : undefined
            }, c.label, c.sort && sortCol === i ? (dir > 0 ? " ↑" : " ↓") : "")
        )));
    }

    function render() {
        head();
        let list = rows;
        if (sortCol >= 0) {
            const get = columns[sortCol].sort!;
            list = [...rows].sort((a, b) => {
                const va = get(a), vb = get(b);
                return (va > vb ? 1 : va < vb ? -1 : 0) * dir;
            });
        }
        tbody.replaceChildren(...(list.length
            ? list.map(r => h("tr", { class: onRow ? "clickable" : undefined, onclick: onRow ? () => onRow(r) : undefined }, ...columns.map(c => h("td", null, c.cell(r)))))
            : [h("tr", null, h("td", { colspan: String(columns.length), class: "dt-empty" }, empty))]));
    }

    return {
        el,
        set(next: T[]) {
            rows = next;
            render();
        }
    };
}

// #endregion

export function avatar(src: string | undefined, name = "?") {
    return src
        ? h("img", { class: "av", src, alt: "", loading: "lazy" })
        : h("span", { class: "av av-letter" }, (name[0] ?? "?").toUpperCase());
}

export function pill(text: string, tone = "accentPurple") {
    return h("span", { class: "pill", style: `--tone:var(--${tone})` }, text);
}

export function toggle(checked: boolean, onChange: (v: boolean) => void, label?: string) {
    const input = h("input", { type: "checkbox", checked }) as HTMLInputElement;
    input.addEventListener("change", () => onChange(input.checked));
    return h("label", { class: "switch" }, input, h("span", { class: "switch-ui" }), label ? h("span", null, label) : null);
}
