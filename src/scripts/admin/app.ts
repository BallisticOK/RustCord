// RustCord admin dashboard (rustcord.site/admin). Every call needs the owner's store session.

import { CLOUD_URL } from "@scripts/constants";
import { api, cloudApi, fmtDate, fmtSize, getSession, permissionChips, signIn, signOut, type StoreItem } from "@scripts/store";

import {
    $, areaChart, avatar, bytes, confirmDialog, dialog, donut, duration, fmtNum, h, pill, sparkline, table, timeAgo, toast, toggle
} from "./ui";

// #region types and state

interface Overview {
    cloudAccounts: number; badgeUsers: number; vencordBadges: number; activeInstalls: number;
    versions: Record<string, number>; store: { total: number; pending: number; live: number; };
    bans: number; killed: number; activeNotices: number; botConnected: boolean; signing: boolean;
    channels: string[]; pings: string[];
}
interface HistoryPoint {
    date: string; installs: number; cloudAccounts: number; badges: number;
    storeLive: number; storePending: number; storeInstalls: number; bans: number;
}
interface UserRow {
    id: string; name?: string; avatar?: string; lastSeen?: number; badge?: string; banned: boolean;
    banReason?: string; storeItems: number; customBadges: string[]; owner: boolean;
}
interface AuditEntry { at: number; by: string; method: string; path: string; status: number; detail?: string; }
interface Stats { activeInstalls: number; plugins: { name: string; users: number; }[]; versions: Record<string, number>; windowDays: number; }
type Badge = { id: string; label: string; image: string; users: string[]; };
type Notice = { id: string; title: string; body: string; link?: string; level: "info" | "important"; active: boolean; until?: number; };
type Flags = { pauseSubmissions: boolean; pauseBadges: boolean; pauseStats: boolean; pauseNote: string; };

const admin = <T = any>(path: string, init?: Parameters<typeof cloudApi>[1]) => cloudApi<T>(`/v1/admin${path}`, init);
const val = (id: string) => $<HTMLInputElement>(id).value.trim();

const state = {
    overview: null as Overview | null,
    history: [] as HistoryPoint[],
    users: [] as UserRow[],
    items: [] as StoreItem[],
    audit: [] as AuditEntry[],
    stats: null as Stats | null,
    system: null as any,
    badges: [] as Badge[],
    notices: [] as Notice[],
    killPlugins: {} as Record<string, string>,
    killStore: {} as Record<string, string>,
    flags: { pauseSubmissions: false, pauseBadges: false, pauseStats: false, pauseNote: "" } as Flags,
    pluginNames: [] as string[],
    growthMetric: "installs" as keyof HistoryPoint,
    storeFilter: "pending",
    userFilter: "all"
};

async function run<T>(fn: () => Promise<T>, done?: string): Promise<T | undefined> {
    try {
        const r = await fn();
        if (done) toast(done);
        return r;
    } catch (e: any) {
        toast(e.message ?? "Something went wrong", "bad");
    }
}

// #endregion

// #region routing

const VIEWS: Record<string, [title: string, crumb: string]> = {
    overview: ["Overview", "Dashboard"], analytics: ["Analytics", "Dashboard"],
    store: ["Store review", "Community"], users: ["Users", "Community"], bans: ["Bans", "Community"],
    announcements: ["Announcements", "Engage"], badges: ["Badges", "Engage"], discord: ["Discord", "Engage"],
    killswitch: ["Kill switch", "Control"], switches: ["Feature switches", "Control"], system: ["System health", "Control"], audit: ["Audit log", "Control"]
};

function currentView() {
    const v = location.hash.slice(1).split("/")[0];
    return v in VIEWS ? v : "overview";
}

function route() {
    const view = currentView();
    document.querySelectorAll<HTMLElement>("[data-view]").forEach(s => (s.hidden = s.dataset.view !== view));
    document.querySelectorAll<HTMLElement>("[data-nav]").forEach(a => a.classList.toggle("active", a.dataset.nav === view));
    const [title, crumb] = VIEWS[view];
    $("tb-title").textContent = title;
    $("tb-crumb").textContent = crumb;
    document.title = `${title} · Admin | RustCord`;
    document.body.classList.remove("sb-open");
    $("app").querySelector(".content")?.scrollTo({ top: 0 });

    const sub = location.hash.slice(1).split("/")[1];
    if (view === "store" && sub) {
        const item = state.items.find(i => i.id === sub);
        if (item) {
            state.storeFilter = item.pending ? "pending" : item.live ? "live" : "other";
            renderStore();
            setTimeout(() => document.getElementById(`item-${sub}`)?.scrollIntoView({ block: "start", behavior: "smooth" }), 50);
        }
    }
}

addEventListener("hashchange", route);

// #endregion

// #region overview

function setBadge(view: string, n: number, tone = "accentRed") {
    const el = $(`badge-${view}`);
    el.hidden = !n;
    el.textContent = String(n);
    el.style.setProperty("--tone", `var(--${tone})`);
}

function kpi(label: string, value: number, series: number[], opts: { icon: string; href?: string; tone?: string; suffix?: string; } = { icon: "" }) {
    const weekAgo = series.length > 7 ? series[series.length - 8] : series[0];
    const delta = series.length > 1 ? value - (weekAgo ?? value) : 0;
    const tone = opts.tone ?? "accentPurple";
    return h(opts.href ? "a" : "div", { class: "kpi", href: opts.href, style: `--tone:var(--${tone})` },
        h("div", { class: "kpi-top" },
            h("span", { class: "kpi-icon" }, opts.icon),
            h("span", { class: "kpi-label" }, label)
        ),
        h("div", { class: "kpi-row" },
            h("span", { class: "kpi-value" }, fmtNum(value), opts.suffix ? h("small", null, opts.suffix) : null),
            delta ? h("span", { class: `kpi-delta ${delta > 0 ? "up" : "down"}` }, `${delta > 0 ? "▲" : "▼"} ${fmtNum(Math.abs(delta))}`) : h("span", { class: "kpi-delta flat" }, "7d —")
        ),
        sparkline(series.length ? series : [value], `var(--${tone})`)
    );
}

function renderOverview() {
    const o = state.overview;
    if (!o) return;
    const hist = state.history;
    const col = (k: keyof HistoryPoint) => hist.map(p => Number(p[k]));

    $("kpis").replaceChildren(
        kpi("Active installs", o.activeInstalls, col("installs"), { icon: "💻", href: "#analytics" }),
        kpi("Cloud accounts", o.cloudAccounts, col("cloudAccounts"), { icon: "☁️", tone: "accentBlue" }),
        kpi("Badge users", o.badgeUsers, col("badges"), { icon: "🏅", tone: "accentYellow", href: "#users" }),
        kpi("From Vencord", o.vencordBadges, [], { icon: "📦", tone: "accentRed" }),
        kpi("Store live", o.store.live, col("storeLive"), { icon: "🛍️", tone: "accentGreen", href: "#store" }),
        kpi("Store installs", hist.at(-1)?.storeInstalls ?? 0, col("storeInstalls"), { icon: "⬇️", tone: "accentAqua" })
    );

    renderGrowth();

    // Needs attention
    const att: Node[] = [];
    const item = (icon: string, text: string, href: string, tone: string, cta: string) =>
        h("a", { class: "att", href, style: `--tone:var(--${tone})` }, h("span", { class: "att-icon" }, icon), h("span", { class: "att-text" }, text), h("span", { class: "att-cta" }, cta));
    if (o.store.pending) att.push(item("🛍️", `${o.store.pending} store submission${o.store.pending === 1 ? "" : "s"} waiting`, "#store", "accentYellow", "Review"));
    if (!o.signing) att.push(item("🔑", "STORE_SIGNING_KEY isn't set, nothing can be approved", "#system", "accentRed", "Fix"));
    if (!o.botConnected) att.push(item("🤖", "BOT_TOKEN isn't set, Discord posts are off", "#system", "accentRed", "Fix"));
    if (o.killed) att.push(item("🧯", `${o.killed} plugin${o.killed === 1 ? " is" : "s are"} switched off remotely`, "#killswitch", "accentOrange", "View"));
    if (state.flags.pauseSubmissions || state.flags.pauseBadges || state.flags.pauseStats) att.push(item("⏸️", "Something is paused", "#switches", "accentOrange", "View"));
    if (o.activeNotices) att.push(item("📣", `${o.activeNotices} announcement${o.activeNotices === 1 ? "" : "s"} showing`, "#announcements", "accentBlue", "Edit"));
    $("attention").replaceChildren(...(att.length ? att : [h("div", { class: "all-good" }, h("span", null, "🎉"), "All caught up. Nothing needs you right now.")]));

    $("alerts").replaceChildren(...(!o.signing || !o.botConnected
        ? [h("div", { class: "callout", style: "--tone:var(--accentRed)" }, h("span", null, "⚠️"), h("div", null, "Some server settings are missing. See ", h("a", { href: "#system" }, "System health"), "."))]
        : []));

    // Versions
    const versions = Object.entries(o.versions).sort((a, b) => b[1] - a[1]);
    $("versions").replaceChildren(versions.length ? donut(versions) : h("p", { class: "muted" }, "No stats yet."));

    setBadge("store", o.store.pending, "accentYellow");
    setBadge("bans", o.bans, "accentRed");
    setBadge("killswitch", o.killed, "accentOrange");
    setBadge("announcements", o.activeNotices, "accentBlue");

    $("post-channel").replaceChildren(...o.channels.sort().map(c => h("option", { value: c }, `#${c}`)));
    $("post-ping").replaceChildren(h("option", { value: "" }, "Nobody"), ...o.pings.sort().map(p => h("option", { value: p }, `@${p} pings`)));
}

function renderGrowth() {
    const hist = state.history;
    const m = state.growthMetric;
    const labels: Record<string, string> = { installs: "Installs", cloudAccounts: "Cloud accounts", badges: "Badges", storeInstalls: "Store installs" };
    $("growth-chart").replaceChildren(hist.length
        ? areaChart(hist.map(p => p.date), [{ label: labels[m as string] ?? String(m), color: "#a78bfa", values: hist.map(p => Number(p[m])) }])
        : h("p", { class: "muted" }, "History starts today. Come back tomorrow for a chart."));
}

$("growth-metric").addEventListener("click", e => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>("button[data-m]");
    if (!b) return;
    state.growthMetric = b.dataset.m as keyof HistoryPoint;
    $("growth-metric").querySelectorAll("button").forEach(x => x.classList.toggle("on", x === b));
    renderGrowth();
});

function renderTopPlugins() {
    const s = state.stats;
    if (!s) return;
    const total = Math.max(1, s.activeInstalls);
    const top = s.plugins.slice(0, 10);
    $("top-plugins").replaceChildren(...(top.length ? top.map((p, i) =>
        h("div", { class: "bar-row" },
            h("span", { class: "bar-rank" }, String(i + 1)),
            h("a", { class: "bar-name", href: `/plugins/${encodeURIComponent(p.name)}`, target: "_blank" }, p.name),
            h("span", { class: "bar-track" }, h("span", { class: "bar-fill", style: `width:${(p.users / total) * 100}%` })),
            h("span", { class: "bar-val" }, `${Math.round((p.users / total) * 100)}%`)
        )) : [h("p", { class: "muted" }, "No one shares stats yet.")]));
}

// #endregion

// #region analytics

function renderAnalytics() {
    const hist = state.history;
    const s = state.stats;
    const last = hist.at(-1);
    const col = (k: keyof HistoryPoint) => hist.map(p => Number(p[k]));
    $("an-kpis").replaceChildren(
        kpi("Installs (30d)", s?.activeInstalls ?? 0, col("installs"), { icon: "💻" }),
        kpi("Plugins in use", s?.plugins.length ?? 0, [], { icon: "🧩", tone: "accentBlue" }),
        kpi("Store installs", last?.storeInstalls ?? 0, col("storeInstalls"), { icon: "⬇️", tone: "accentAqua" }),
        kpi("Bans", last?.bans ?? 0, col("bans"), { icon: "🚫", tone: "accentRed" })
    );
    $("an-chart").replaceChildren(hist.length
        ? areaChart(hist.map(p => p.date), [
            { label: "Installs", color: "#a78bfa", values: col("installs") },
            { label: "Cloud accounts", color: "#7fd6ff", values: col("cloudAccounts") },
            { label: "Badges", color: "#ffd66b", values: col("badges") },
            { label: "Store installs", color: "#8ee6b8", values: col("storeInstalls") }
        ], 300)
        : h("p", { class: "muted" }, "No history yet."));
    const legend = h("div", { class: "chart-legend" }, ...[["Installs", "#a78bfa"], ["Cloud accounts", "#7fd6ff"], ["Badges", "#ffd66b"], ["Store installs", "#8ee6b8"]].map(([l, c]) => h("span", null, h("i", { style: `background:${c}` }), l)));
    $("an-chart").append(legend);

    const versions = Object.entries(s?.versions ?? {}).sort((a, b) => b[1] - a[1]);
    $("an-versions").replaceChildren(versions.length ? donut(versions) : h("p", { class: "muted" }, "No data."));
    renderPluginTable();
}

const pluginTable = table<{ name: string; users: number; }>([
    { label: "#", cell: r => String((state.stats?.plugins.indexOf(r) ?? 0) + 1), width: "3rem" },
    { label: "Plugin", cell: r => h("a", { href: `/plugins/${encodeURIComponent(r.name)}`, target: "_blank" }, r.name), sort: r => r.name.toLowerCase() },
    {
        label: "Share", cell: r => {
            const pct = (r.users / Math.max(1, state.stats?.activeInstalls ?? 1)) * 100;
            return h("span", { class: "inline-bar" }, h("span", { class: "bar-track" }, h("span", { class: "bar-fill", style: `width:${pct}%` })), `${Math.round(pct)}%`);
        }, sort: r => r.users
    },
    { label: "Installs", cell: r => fmtNum(r.users), sort: r => r.users, width: "6rem" },
    {
        label: "", width: "7rem", cell: r => state.killPlugins[r.name] !== undefined
            ? pill("killed", "accentRed")
            : h("button", { class: "btn btn-sm btn-ghost", onclick: (e: Event) => { e.stopPropagation(); killPluginPrompt(r.name); } }, "Kill…")
    }
], "No plugin stats yet.");
$("an-plugins").append(pluginTable.el);

function renderPluginTable() {
    const q = val("an-search").toLowerCase();
    pluginTable.set((state.stats?.plugins ?? []).filter(p => !q || p.name.toLowerCase().includes(q)));
}
$("an-search").addEventListener("input", renderPluginTable);

// #endregion

// #region store review

function codeView(code: string) {
    const lines = code.split("\n");
    return h("div", { class: "code-view" },
        h("div", { class: "code-head" },
            h("span", null, `${lines.length} lines · ${fmtSize(new Blob([code]).size)}`),
            h("button", { class: "btn btn-sm btn-ghost", onclick: () => navigator.clipboard.writeText(code).then(() => toast("Copied")) }, "Copy")
        ),
        h("pre", null, ...lines.map((l, i) => h("div", { class: "ln" }, h("span", null, String(i + 1)), h("code", null, l || " "))))
    );
}

async function review(item: StoreItem, action: "approve" | "reject" | "remove", note = "") {
    await run(() => api(`/admin/${item.id}/${action}`, { method: "POST", json: { note } }), action === "approve" ? "Approved and signed ✨" : "Done");
    await Promise.all([loadItems(), loadOverview(), loadAudit()]);
}

function storeCard(item: StoreItem) {
    const rel = item.pending ?? item.live!;
    const meta = rel?.meta;
    const update = item.pending && item.live;
    const note = h("textarea", { class: "input", rows: "2", placeholder: "Note for the author (they see it on their submit page)" }) as HTMLTextAreaElement;

    const actions: Node[] = [];
    if (item.pending) {
        actions.push(
            h("button", { class: "btn btn-good", onclick: () => review(item, "approve", note.value) }, "✓ Approve & sign"),
            h("button", {
                class: "btn btn-bad", onclick: async () => {
                    if (!note.value.trim() && !(await confirmDialog("Turn it down without a note?", "A short reason helps the author fix it.", "Turn down", true))) return;
                    review(item, "reject", note.value);
                }
            }, "Turn down")
        );
    }
    if (item.live) {
        actions.push(h("button", {
            class: "btn", onclick: async () => {
                const reason = await dialog({ title: `Take ${meta?.name} down?`, body: "It leaves the store and stops installing. The author sees your reason.", input: { placeholder: "Reason" }, confirm: "Take down", danger: true });
                if (reason !== null) review(item, "remove", reason);
            }
        }, "Take down"));
        if (item.kind === "plugin") actions.push(h("button", { class: "btn", onclick: () => killStorePrompt(item.id) }, "Kill switch"));
    }
    actions.push(
        h("button", { class: "btn btn-ghost", onclick: () => openUser(item.author.id) }, "Author"),
        h("button", {
            class: "btn btn-ghost danger", onclick: async () => {
                if (!(await confirmDialog(`Delete ${meta?.name ?? item.id} completely?`, "This removes every version and can't be undone.", "Delete", true))) return;
                await run(() => api(`/admin/${item.id}`, { method: "DELETE" }), "Deleted");
                loadItems();
            }
        }, "Delete")
    );

    return h("article", { class: `review ${item.pending ? "is-pending" : ""}`, id: `item-${item.id}` },
        h("header", { class: "review-head" },
            avatar(item.author.avatar, item.author.name),
            h("div", { class: "review-title" },
                h("h3", null, meta?.name ?? item.id, h("span", { class: "ver" }, `v${meta?.version ?? "?"}`)),
                h("div", { class: "review-meta" },
                    pill(item.kind, item.kind === "plugin" ? "accentPurple" : "accentBlue"),
                    pill(update ? `update from v${item.live!.meta.version}` : item.status, item.pending ? "accentYellow" : item.status === "live" ? "accentGreen" : "accentRed"),
                    h("span", null, `by ${item.author.name}`),
                    h("span", null, `· ${item.id}`),
                    rel ? h("span", null, `· ${fmtSize(rel.size)} · ${timeAgo(rel.at)}`) : null
                )
            )
        ),
        meta ? h("p", { class: "review-desc" }, meta.description) : null,
        item.kind === "plugin" && meta ? (meta.permissions.length || meta.network.length ? permissionChips(meta.permissions, meta.network) : h("span", { class: "muted" }, "Asks for no permissions")) : null,
        item.pending?.notes ? h("div", { class: "callout" }, h("span", null, "📝"), h("div", null, h("b", null, "Author's notes: "), item.pending.notes)) : null,
        item.reviewNote && !item.pending ? h("div", { class: "callout", style: "--tone:var(--accentOrange)" }, h("span", null, "💬"), h("div", null, `Review note: ${item.reviewNote}`)) : null,
        item.pendingCode ? h("details", { class: "code-details", open: true }, h("summary", null, "Submitted code"), codeView(item.pendingCode)) : null,
        item.liveCode ? h("details", { class: "code-details" }, h("summary", null, `Live code (v${item.live!.meta.version})`), codeView(item.liveCode)) : null,
        item.pending ? note : null,
        h("footer", { class: "review-actions" }, ...actions)
    );
}

function renderStore() {
    const q = val("store-search").toLowerCase();
    const groups = {
        pending: state.items.filter(i => i.pending),
        live: state.items.filter(i => i.live && !i.pending),
        other: state.items.filter(i => !i.live && !i.pending)
    };
    for (const k of ["pending", "live", "other"] as const) $(`sf-${k}`).textContent = String(groups[k].length);
    $("store-filter").querySelectorAll<HTMLButtonElement>("button").forEach(b => b.classList.toggle("on", b.dataset.f === state.storeFilter));
    const list = groups[state.storeFilter as keyof typeof groups].filter(i => {
        const m = (i.pending ?? i.live)?.meta;
        return !q || i.id.includes(q) || m?.name.toLowerCase().includes(q) || i.author.name.toLowerCase().includes(q);
    });
    const empty = { pending: "All caught up! Nothing waiting for review. 🎉", live: "Nothing approved yet.", other: "Nothing turned down." }[state.storeFilter]!;
    $("store-list").replaceChildren(...(list.length ? list.map(storeCard) : [h("div", { class: "empty" }, empty)]));
}

$("store-filter").addEventListener("click", e => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>("button[data-f]");
    if (!b) return;
    state.storeFilter = b.dataset.f!;
    renderStore();
});
$("store-search").addEventListener("input", renderStore);

// #endregion

// #region users

const usersTable = table<UserRow>([
    {
        label: "User", sort: r => (r.name ?? r.id).toLowerCase(),
        cell: r => h("span", { class: "user-cell" }, avatar(r.avatar, r.name ?? r.id), h("span", null, h("b", null, r.name ?? "Unknown name", r.owner ? pill("you", "accentPurple") : null), h("small", null, r.id)))
    },
    {
        label: "Badges", cell: r => h("span", { class: "chips" },
            r.badge ? pill(r.badge === "v" ? "RustCord · Vencord" : "RustCord", "accentYellow") : null,
            ...r.customBadges.map(b => pill(b, "accentBlue")))
    },
    { label: "Store", cell: r => (r.storeItems ? pill(`${r.storeItems} item${r.storeItems === 1 ? "" : "s"}`, "accentGreen") : "—"), sort: r => r.storeItems, width: "7rem" },
    { label: "Last sign-in", cell: r => (r.lastSeen ? timeAgo(r.lastSeen) : "—"), sort: r => r.lastSeen ?? 0, width: "9rem" },
    { label: "Status", cell: r => (r.banned ? pill("banned", "accentRed") : pill("ok", "accentGreen")), sort: r => Number(r.banned), width: "6rem" }
], "No users match.", r => openUser(r.id));
$("users-table").append(usersTable.el);

function renderUsers() {
    const q = val("user-search").toLowerCase();
    const f = state.userFilter;
    $("user-filter").querySelectorAll<HTMLButtonElement>("button").forEach(b => b.classList.toggle("on", b.dataset.f === f));
    usersTable.set(state.users.filter(u =>
        (!q || u.id.includes(q) || (u.name ?? "").toLowerCase().includes(q)) &&
        (f === "all" || (f === "badge" && u.badge) || (f === "vencord" && u.badge === "v") || (f === "authors" && u.storeItems) || (f === "banned" && u.banned))
    ));
}

$("user-search").addEventListener("input", renderUsers);
$("user-filter").addEventListener("click", e => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>("button[data-f]");
    if (!b) return;
    state.userFilter = b.dataset.f!;
    renderUsers();
});
$("lookup").addEventListener("submit", e => {
    e.preventDefault();
    if (val("lookup-id")) openUser(val("lookup-id"));
});

function closeDrawer() {
    $("drawer").classList.remove("open");
    $("drawer").setAttribute("aria-hidden", "true");
    $("drawer-back").hidden = true;
}
$("drawer-back").addEventListener("click", closeDrawer);

async function openUser(id: string) {
    const drawer = $("drawer");
    drawer.replaceChildren(h("div", { class: "drawer-loading" }, "Loading…"));
    drawer.classList.add("open");
    drawer.setAttribute("aria-hidden", "false");
    $("drawer-back").hidden = false;

    let u: any;
    try {
        u = await admin(`/users/${encodeURIComponent(id)}`);
    } catch (e: any) {
        drawer.replaceChildren(h("div", { class: "drawer-pad" }, h("button", { class: "btn btn-sm btn-ghost", onclick: closeDrawer }, "✕ Close"), h("div", { class: "callout", style: "--tone:var(--accentRed);margin-top:1rem" }, h("span", null, "!"), h("div", null, e.message))));
        return;
    }
    const row = state.users.find(r => r.id === id);
    const when = (v: unknown) => (v ? h("span", { class: "yes" }, `✓ ${timeAgo(Number(v))}`) : h("span", { class: "no" }, "—"));
    const facts: [string, Node | string][] = [
        ["Cloud account", u.cloudAccount ? h("span", { class: "yes" }, "✓ yes") : h("span", { class: "no" }, "no")],
        ["Settings sync", when(u.settingsWritten)],
        ["Full backup", when(u.blobs?.backup)],
        ["Synced drafts", when(u.blobs?.drafts)],
        ["RustCord badge", u.badge ? (u.badge === "v" ? "✓ switched from Vencord" : "✓ yes") : "—"],
        ["Custom badges", u.customBadges.length ? u.customBadges.join(", ") : "—"],
        ["Last website sign-in", row?.lastSeen ? `${timeAgo(row.lastSeen)}` : "—"]
    ];

    const reason = h("input", { class: "input", placeholder: "Reason (only you see it)" }) as HTMLInputElement;
    const erase = h("input", { type: "checkbox" }) as HTMLInputElement;
    const takeDown = h("input", { type: "checkbox", checked: true }) as HTMLInputElement;

    drawer.replaceChildren(
        h("div", { class: "drawer-head" },
            avatar(row?.avatar, row?.name ?? id),
            h("div", null, h("h2", null, row?.name ?? "User"), h("code", null, id)),
            h("button", { class: "btn btn-sm btn-ghost", onclick: closeDrawer, "aria-label": "Close" }, "✕")
        ),
        h("div", { class: "drawer-pad" },
            u.owner ? h("div", { class: "callout" }, h("span", null, "👑"), h("div", null, "This is you, the owner.")) : null,
            u.ban ? h("div", { class: "callout", style: "--tone:var(--accentRed)" }, h("span", null, "🚫"), h("div", null, `Banned ${timeAgo(u.ban.at)}${u.ban.reason ? `: ${u.ban.reason}` : ""}`)) : null,
            h("dl", { class: "facts" }, ...facts.flatMap(([k, v]) => [h("dt", null, k), h("dd", null, v)])),
            u.storeItems.length ? h("div", null,
                h("h3", { class: "drawer-sub" }, "Store items"),
                ...u.storeItems.map((i: any) => h("a", { class: "drawer-item", href: `#store/${i.id}`, onclick: closeDrawer }, h("b", null, i.name), pill(i.kind), pill(i.status, i.status === "live" ? "accentGreen" : i.status === "pending" ? "accentYellow" : "accentRed")))
            ) : null,
            h("h3", { class: "drawer-sub" }, "Actions"),
            h("div", { class: "drawer-actions" },
                h("a", { class: "btn btn-sm", href: `https://discord.com/users/${id}`, target: "_blank", rel: "noopener" }, "Open in Discord"),
                h("button", { class: "btn btn-sm", onclick: () => navigator.clipboard.writeText(id).then(() => toast("Id copied")) }, "Copy id"),
                u.badge ? h("button", {
                    class: "btn btn-sm", onclick: async () => {
                        await run(() => admin(`/users/${id}/badge`, { method: "DELETE" }), "Badge removed");
                        loadUsers(); openUser(id);
                    }
                }, "Remove badge") : null,
                u.cloudAccount ? h("button", {
                    class: "btn btn-sm btn-bad", onclick: async () => {
                        if (!(await confirmDialog("Erase their Cloud account?", "Settings, backups, drafts and badge are deleted. They can sign in again unless banned.", "Erase", true))) return;
                        await run(() => admin(`/users/${id}/data`, { method: "DELETE" }), "Cloud data erased");
                        loadUsers(); openUser(id);
                    }
                }, "Erase Cloud data") : null,
                u.ban ? h("button", {
                    class: "btn btn-sm btn-good", onclick: async () => {
                        await run(() => admin(`/bans/${id}`, { method: "DELETE" }), "Unbanned");
                        refreshPeople(); openUser(id);
                    }
                }, "Unban") : null
            ),
            !u.ban && !u.owner ? h("div", { class: "ban-box" },
                h("h3", { class: "drawer-sub" }, "Ban"),
                reason,
                h("label", { class: "check" }, takeDown, " Take down their store items"),
                h("label", { class: "check" }, erase, " Also erase their Cloud data"),
                h("button", {
                    class: "btn btn-bad", onclick: async () => {
                        if (!(await confirmDialog(`Ban ${row?.name ?? id}?`, "They lose Cloud, the store and their badge.", "Ban", true))) return;
                        await run(() => admin(`/bans/${id}`, { method: "PUT", json: { reason: reason.value, eraseData: erase.checked, takeDown: takeDown.checked } }), "Banned");
                        refreshPeople(); loadItems(); openUser(id);
                    }
                }, "Ban")
            ) : null
        )
    );
}

// #endregion

// #region bans

const bansTable = table<UserRow>([
    { label: "User", cell: r => h("span", { class: "user-cell" }, avatar(r.avatar, r.name ?? r.id), h("span", null, h("b", null, r.name ?? "Unknown"), h("small", null, r.id))), sort: r => (r.name ?? r.id).toLowerCase() },
    { label: "Reason", cell: r => r.banReason || h("span", { class: "muted" }, "no reason") },
    {
        label: "", width: "11rem", cell: r => h("span", { class: "row-actions" },
            h("button", { class: "btn btn-sm btn-ghost", onclick: (e: Event) => { e.stopPropagation(); openUser(r.id); } }, "Details"),
            h("button", {
                class: "btn btn-sm btn-good", onclick: async (e: Event) => {
                    e.stopPropagation();
                    await run(() => admin(`/bans/${r.id}`, { method: "DELETE" }), "Unbanned");
                    refreshPeople();
                }
            }, "Unban"))
    }
], "Nobody is banned. 🌸");
$("bans-table").append(bansTable.el);

$("ban-form").addEventListener("submit", async e => {
    e.preventDefault();
    const id = val("ban-id");
    if (!/^\d{15,21}$/.test(id)) return toast("That isn't a Discord user id", "bad");
    if (!(await confirmDialog(`Ban ${id}?`, "They lose Cloud, the store and their badge, and their store items are taken down.", "Ban", true))) return;
    await run(() => admin(`/bans/${id}`, { method: "PUT", json: { reason: val("ban-reason"), takeDown: true } }), "Banned");
    $<HTMLInputElement>("ban-id").value = "";
    $<HTMLInputElement>("ban-reason").value = "";
    refreshPeople();
});

// #endregion

// #region announcements

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 30);

function field(value: string, set: (v: string) => void, placeholder = "", multiline = false) {
    const el = (multiline ? h("textarea", { class: "input", rows: "3", placeholder }) : h("input", { class: "input", placeholder })) as HTMLInputElement;
    el.value = value;
    el.addEventListener("input", () => set(el.value));
    return el;
}

function renderNotices() {
    $("notice-list").replaceChildren(...(state.notices.length ? state.notices.map((n, i) => {
        const pvTitle = h("b", null, n.title || "Title");
        const pvBody = h("span", null, n.body || "Message");
        const preview = h("div", { class: `notice-preview ${n.level}` },
            h("span", { class: "np-icon" }, n.level === "important" ? "📣" : "🔔"),
            h("div", null, pvTitle, pvBody));
        const sync = () => {
            pvTitle.textContent = n.title || "Title";
            pvBody.textContent = n.body || "Message";
            preview.className = `notice-preview ${n.level}`;
        };
        const level = h("select", { class: "input" }, h("option", { value: "info" }, "🔔 Info · notification"), h("option", { value: "important" }, "📣 Important · pop-up")) as HTMLSelectElement;
        level.value = n.level;
        level.addEventListener("change", () => { n.level = level.value as Notice["level"]; sync(); });
        const until = h("input", { class: "input", type: "date" }) as HTMLInputElement;
        if (n.until) until.value = new Date(n.until).toISOString().slice(0, 10);
        until.addEventListener("change", () => (n.until = until.value ? new Date(`${until.value}T23:59:59`).getTime() : 0));

        return h("article", { class: `editor-card ${n.active ? "" : "off"}` },
            h("div", { class: "editor-fields" },
                field(n.title, v => { n.title = v; sync(); }, "Title"),
                field(n.body, v => { n.body = v; sync(); }, "Message", true),
                field(n.link ?? "", v => (n.link = v), "Link (optional, https://)"),
                h("div", { class: "editor-row" },
                    level,
                    h("label", { class: "inline-label" }, "Until", until),
                    toggle(n.active, v => { n.active = v; renderNotices(); }, n.active ? "Showing" : "Hidden")
                )
            ),
            h("div", { class: "editor-side" },
                h("span", { class: "muted small" }, "How it looks in RustCord"),
                preview,
                h("span", { class: "muted small" }, `id: ${n.id}`),
                h("button", { class: "btn btn-sm btn-ghost danger", onclick: () => { state.notices.splice(i, 1); renderNotices(); } }, "Delete")
            )
        );
    }) : [h("div", { class: "empty" }, "No announcements. Press ＋ New to write one.")]));
}

$("notice-add").addEventListener("click", () => {
    state.notices.unshift({ id: `n-${Date.now().toString(36)}`, title: "", body: "", level: "info", active: true });
    renderNotices();
});
$("notice-save").addEventListener("click", async () => {
    const saved = await run(() => admin<Notice[]>("/notices", { method: "PUT", json: state.notices }), "Announcements published");
    if (saved) {
        state.notices = saved;
        renderNotices();
        loadOverview();
    }
});

// #endregion

// #region badges

function renderBadges() {
    $("badge-list").replaceChildren(...(state.badges.length ? state.badges.map((b, i) => {
        const img = h("img", { class: "badge-img", alt: "" }) as HTMLImageElement;
        if (b.image) img.src = b.image;
        const count = h("span", { class: "muted small" }, `${b.users.length} ${b.users.length === 1 ? "person" : "people"}`);
        const users = h("textarea", { class: "input", rows: "4", placeholder: "Discord user ids, one per line" }) as HTMLTextAreaElement;
        users.value = b.users.join("\n");
        users.addEventListener("input", () => {
            b.users = users.value.split(/[\s,]+/).filter(Boolean);
            count.textContent = `${b.users.length} ${b.users.length === 1 ? "person" : "people"}`;
        });
        const label = h("b", { class: "badge-name" }, b.label || "New badge");
        return h("article", { class: "badge-card" },
            h("div", { class: "badge-preview-row" }, h("div", { class: "badge-preview" }, img), h("div", null, label, count)),
            field(b.label, v => {
                b.label = v;
                label.textContent = v || "New badge";
                if (b.id.startsWith("new-")) b.id = `new-${slug(v)}`;
            }, "Label shown on hover"),
            field(b.image, v => {
                b.image = v;
                if (/^https:\/\//.test(v)) img.src = v;
            }, "Image URL (https://…)"),
            users,
            h("button", { class: "btn btn-sm btn-ghost danger", onclick: () => { state.badges.splice(i, 1); renderBadges(); } }, "Remove badge")
        );
    }) : [h("div", { class: "empty" }, "No custom badges yet.")]));
}

$("badge-add").addEventListener("click", () => {
    state.badges.push({ id: `new-${Date.now().toString(36)}`, label: "", image: "", users: [] });
    renderBadges();
});
$("badge-save").addEventListener("click", async () => {
    for (const b of state.badges) b.id = slug(b.id.replace(/^new-/, "")) || slug(b.label) || `badge-${Date.now().toString(36)}`;
    const saved = await run(() => admin<Badge[]>("/badges", { method: "PUT", json: state.badges }), "Badges saved");
    if (saved) {
        state.badges = saved;
        renderBadges();
        loadUsers();
    }
});

// #endregion

// #region kill switch

function renderKill() {
    const rows = (map: Record<string, string>) => {
        const entries = Object.entries(map);
        return entries.length
            ? entries.map(([name, reason]) => h("div", { class: "kill-row" },
                h("span", { class: "kill-dot" }),
                h("div", null, h("b", null, name), h("small", null, reason || "no reason given")),
                h("button", { class: "btn btn-sm", onclick: () => { delete map[name]; renderKill(); } }, "Turn back on")))
            : [h("div", { class: "muted small" }, "Nothing switched off.")];
    };
    $("kill-plugins").replaceChildren(...rows(state.killPlugins));
    $("kill-store").replaceChildren(...rows(state.killStore));
}

async function saveKill() {
    const saved = await run(() => admin("/killswitch", { method: "PUT", json: { plugins: state.killPlugins, store: state.killStore } }), "Kill switch saved");
    if (saved) {
        state.killPlugins = saved.plugins;
        state.killStore = saved.store;
        renderKill();
        renderPluginTable();
        loadOverview();
    }
}

async function killPluginPrompt(name: string) {
    const reason = await dialog({ title: `Switch ${name} off for everyone?`, body: "Users see this reason. You can turn it back on any time.", input: { placeholder: "e.g. Broken after today's Discord update" }, confirm: "Kill it", danger: true });
    if (reason === null) return;
    state.killPlugins[name] = reason;
    await saveKill();
}

async function killStorePrompt(id: string) {
    const reason = await dialog({ title: `Pull ${id} for everyone?`, body: "Installed copies are switched off until you remove it here.", input: { placeholder: "Reason shown to users" }, confirm: "Kill it", danger: true });
    if (reason === null) return;
    state.killStore[id] = reason;
    await saveKill();
}

$("kill-plugin-form").addEventListener("submit", e => {
    e.preventDefault();
    if (!val("kill-plugin-name")) return;
    state.killPlugins[val("kill-plugin-name")] = val("kill-plugin-reason");
    $<HTMLInputElement>("kill-plugin-name").value = "";
    $<HTMLInputElement>("kill-plugin-reason").value = "";
    renderKill();
});
$("kill-store-form").addEventListener("submit", e => {
    e.preventDefault();
    if (!val("kill-store-id")) return;
    state.killStore[val("kill-store-id")] = val("kill-store-reason");
    $<HTMLInputElement>("kill-store-id").value = "";
    $<HTMLInputElement>("kill-store-reason").value = "";
    renderKill();
});
$("kill-save").addEventListener("click", saveKill);

// #endregion

// #region feature switches

const FLAG_INFO: [keyof Flags, string, string, string][] = [
    ["pauseSubmissions", "🛍️", "Pause store submissions", "Nobody can submit new plugins or themes. The store keeps working."],
    ["pauseBadges", "🏅", "Pause new badges", "New people can't get the RustCord badge. Existing badges stay."],
    ["pauseStats", "📈", "Pause stats collection", "Incoming usage stats are ignored. What's stored stays."]
];

function renderFlags() {
    $("flags").replaceChildren(...FLAG_INFO.map(([key, icon, title, desc]) =>
        h("div", { class: `flag ${state.flags[key] ? "paused" : ""}` },
            h("span", { class: "flag-icon" }, icon),
            h("div", { class: "flag-text" }, h("b", null, title), h("small", null, desc)),
            toggle(state.flags[key] as boolean, v => { (state.flags[key] as boolean) = v; renderFlags(); }, state.flags[key] ? "Paused" : "On")
        )));
    $<HTMLInputElement>("flag-note").value = state.flags.pauseNote;
}

$("flags-save").addEventListener("click", async () => {
    state.flags.pauseNote = val("flag-note");
    const saved = await run(() => admin<Flags>("/flags", { method: "PUT", json: state.flags }), "Switches saved");
    if (saved) {
        state.flags = saved;
        renderFlags();
        renderOverview();
    }
});

// #endregion

// #region system

function renderSystem() {
    const s = state.system;
    if (!s) return;
    const row = (k: string, v: Node | string) => h("div", { class: "sys-row" }, h("span", null, k), h("b", null, v));
    const ok = (good: boolean, yes = "OK", no = "Missing") => h("span", { class: `status-dot ${good ? "good" : "bad"}` }, good ? yes : no);
    const r = s.redis ?? {};
    const hits = Number(r.keyspace_hits ?? 0), misses = Number(r.keyspace_misses ?? 0);
    const d = s.discord ?? {};

    $("system").replaceChildren(
        h("div", { class: "panel" },
            h("div", { class: "panel-head" }, h("h2", null, "☁️ Cloud"), ok(true, "Running")),
            row("Uptime", duration(s.cloud.uptime)),
            row("Started", fmtDate(s.cloud.started)),
            row("Go", s.cloud.go),
            row("Goroutines", fmtNum(s.cloud.goroutines)),
            row("Memory in use", bytes(s.cloud.memory)),
            row("Memory reserved", bytes(s.cloud.sys)),
            row("Build", s.cloud.commit ? h("a", { href: `https://github.com/BallisticOK/RustCord/commit/${s.cloud.commit}`, target: "_blank" }, s.cloud.commit.slice(0, 8)) : "unknown")
        ),
        h("div", { class: "panel" },
            h("div", { class: "panel-head" }, h("h2", null, "🧠 Redis"), ok(!r.error, "Connected", "Error")),
            row("Version", r.redis_version ?? "?"),
            row("Uptime", r.uptime_in_seconds ? duration(Number(r.uptime_in_seconds)) : "?"),
            row("Memory", `${r.used_memory_human ?? "?"} (peak ${r.used_memory_peak_human ?? "?"})`),
            row("Keys", fmtNum(r.keys ?? 0)),
            row("Clients", r.connected_clients ?? "?"),
            row("Cache hit rate", hits + misses ? `${Math.round((hits / (hits + misses)) * 100)}%` : "—"),
            row("Commands run", fmtNum(Number(r.total_commands_processed ?? 0)))
        ),
        h("div", { class: "panel" },
            h("div", { class: "panel-head" }, h("h2", null, "🤖 Discord bot"), ok(!!d.online, "Online", d.configured ? "Offline" : "Not set up")),
            d.bot ? row("Bot", `${d.bot.name} (${d.bot.id})`) : null,
            d.guild ? row("Server", d.guild.name) : null,
            d.guild ? row("Members", `${fmtNum(d.guild.members)} (${fmtNum(d.guild.online)} online)`) : null,
            d.guild ? row("Boosts", String(d.guild.boosts)) : null,
            d.error ? row("Error", d.error) : null
        ),
        h("div", { class: "panel span-2" },
            h("div", { class: "panel-head" }, h("h2", null, "💾 Stored data")),
            h("div", { class: "data-tiles" }, ...Object.entries(s.data as Record<string, number>).map(([k, v]) =>
                h("div", { class: "data-tile" }, h("b", null, fmtNum(v)), h("span", null, ({ settings: "settings backups", accounts: "Cloud accounts", sessions: "website sessions", backup: "full backups", drafts: "draft syncs" } as Record<string, string>)[k] ?? k))))
        ),
        h("div", { class: "panel" },
            h("div", { class: "panel-head" }, h("h2", null, "⚙️ Config")),
            row("Store signing key", ok(s.config.signing, "Set")),
            row("Discord sign-in", ok(s.config.oauth, "Set")),
            row("Review channel", ok(s.config.reviewChannel, "Set")),
            row("Allow-list", s.config.allowList ? "On (only listed users)" : "Off (everyone)"),
            row("Size limit", s.config.sizeLimit ? bytes(s.config.sizeLimit) : "default"),
            row("Sign-in redirect", h("code", null, s.config.storeRedirect)),
            row("Post channels", s.config.channels.length ? s.config.channels.map((c: string) => `#${c}`).join(" ") : "none")
        )
    );

    $("status-mini").replaceChildren(
        h("div", { class: "status-item" }, ok(true, "Up"), h("span", null, "Cloud"), h("small", null, duration(s.cloud.uptime))),
        h("div", { class: "status-item" }, ok(!r.error, "Up", "Down"), h("span", null, "Redis"), h("small", null, r.used_memory_human ?? "")),
        h("div", { class: "status-item" }, ok(!!d.online, "Online", "Off"), h("span", null, "Bot"), h("small", null, d.guild ? `${fmtNum(d.guild.online)} online` : "")),
        h("div", { class: "status-item" }, ok(s.config.signing, "Ready", "Off"), h("span", null, "Store signing"), h("small", null, "")),
        h("div", { class: "status-item" }, ok(true, "Up"), h("span", null, "Website"), h("small", null, location.host))
    );

    if (d.guild) {
        $("guild-card").replaceChildren(
            d.guild.icon ? h("img", { src: `https://cdn.discordapp.com/icons/${d.guild.id}/${d.guild.icon}.png?size=96`, alt: "" }) : "",
            h("div", null, h("b", null, d.guild.name), h("small", null, `${fmtNum(d.guild.members)} members · ${fmtNum(d.guild.online)} online · ${d.guild.boosts} boosts`))
        );
    }
}

// #endregion

// #region audit

const ACTIONS: [RegExp, string, string][] = [
    [/^POST \/v1\/store\/admin\/[^/]+\/approve$/, "✅", "Approved a store item"],
    [/^POST \/v1\/store\/admin\/[^/]+\/reject$/, "❌", "Turned down a store item"],
    [/^POST \/v1\/store\/admin\/[^/]+\/remove$/, "📤", "Took down a store item"],
    [/^DELETE \/v1\/store\/admin\//, "🗑️", "Deleted a store item"],
    [/^PUT \/v1\/admin\/bans\//, "🚫", "Banned a user"],
    [/^DELETE \/v1\/admin\/bans\//, "🌸", "Unbanned a user"],
    [/^DELETE \/v1\/admin\/users\/[^/]+\/data$/, "🧹", "Erased Cloud data"],
    [/^DELETE \/v1\/admin\/users\/[^/]+\/badge$/, "🏅", "Removed a badge"],
    [/^PUT \/v1\/admin\/notices$/, "📣", "Updated announcements"],
    [/^PUT \/v1\/admin\/killswitch$/, "🧯", "Updated the kill switch"],
    [/^PUT \/v1\/admin\/badges$/, "🏅", "Updated custom badges"],
    [/^PUT \/v1\/admin\/flags$/, "🎛️", "Changed feature switches"],
    [/^POST \/v1\/admin\/discord$/, "💬", "Posted to Discord"]
];

function describe(e: AuditEntry): [string, string, string] {
    const key = `${e.method} ${e.path}`;
    const hit = ACTIONS.find(([re]) => re.test(key));
    const target = e.path.split("/").filter(Boolean).find(p => /^\d{15,21}$/.test(p) || /^[a-z0-9-]{3,40}$/.test(p) && !["v1", "admin", "store", "users", "bans", "data", "badge", "approve", "reject", "remove", "notices", "killswitch", "badges", "flags", "discord"].includes(p)) ?? "";
    return hit ? [hit[1], hit[2], target] : ["•", key, ""];
}

const auditTable = table<AuditEntry>([
    { label: "When", cell: r => h("span", { title: new Date(r.at).toLocaleString() }, timeAgo(r.at)), sort: r => r.at, width: "9rem" },
    {
        label: "Action", cell: r => {
            const [icon, text, target] = describe(r);
            return h("span", { class: "audit-cell" }, h("span", null, icon), h("span", null, text), target ? h("code", null, target) : null);
        }
    },
    { label: "By", cell: r => r.by || "—", width: "10rem" },
    { label: "Result", cell: r => (r.status < 400 ? pill(String(r.status), "accentGreen") : pill(String(r.status), "accentRed")), width: "6rem" }
], "No admin actions yet.");
$("audit-table").append(auditTable.el);

function renderAudit() {
    const q = val("audit-search").toLowerCase();
    auditTable.set(state.audit.filter(e => !q || `${describe(e).join(" ")} ${e.path} ${e.by}`.toLowerCase().includes(q)));
    $("recent").replaceChildren(...(state.audit.length ? state.audit.slice(0, 7).map(e => {
        const [icon, text, target] = describe(e);
        return h("div", { class: "feed-item" }, h("span", { class: "feed-icon" }, icon), h("div", null, h("span", null, text, target ? ` · ${target}` : ""), h("small", null, timeAgo(e.at))));
    }) : [h("p", { class: "muted small" }, "Nothing yet. Changes you make show up here.")]));
}
$("audit-search").addEventListener("input", renderAudit);

// #endregion

// #region discord

function syncPreview() {
    $("pv-title").textContent = val("post-title") || "Title";
    $("pv-body").textContent = val("post-body") || "Your message shows up here.";
    const ping = val("post-ping");
    $("pv-ping").hidden = !ping;
    $("pv-ping").textContent = `@${ping} pings`;
}
for (const id of ["post-title", "post-body", "post-ping"]) $(id).addEventListener("input", syncPreview);
$("post-ping").addEventListener("change", syncPreview);

$("post").addEventListener("submit", async e => {
    e.preventDefault();
    const ping = val("post-ping");
    if (!(await confirmDialog(`Post to #${val("post-channel")}?`, ping ? `This pings everyone with @${ping} pings.` : "Nobody gets pinged.", "Post"))) return;
    const r = await run(() => admin("/discord", {
        method: "POST",
        json: { channel: val("post-channel"), ping, title: val("post-title"), body: val("post-body"), link: val("post-link") }
    }), "Posted to Discord");
    if (r) {
        for (const id of ["post-title", "post-body", "post-link"]) $<HTMLInputElement>(id).value = "";
        syncPreview();
        loadAudit();
    }
});

// #endregion

// #region command palette

interface Cmd { icon: string; label: string; hint: string; go: () => void; }

function paletteCommands(q: string): Cmd[] {
    const out: Cmd[] = [];
    const ql = q.toLowerCase().trim();
    if (/^\d{15,21}$/.test(ql)) out.push({ icon: "👤", label: `Look up user ${ql}`, hint: "user", go: () => { location.hash = "users"; openUser(ql); } });
    for (const [id, [title]] of Object.entries(VIEWS)) if (!ql || title.toLowerCase().includes(ql)) out.push({ icon: "→", label: title, hint: "page", go: () => (location.hash = id) });
    if (ql) {
        for (const u of state.users) if ((u.name ?? "").toLowerCase().includes(ql)) out.push({ icon: "👤", label: u.name!, hint: u.id, go: () => openUser(u.id) });
        for (const i of state.items) {
            const name = (i.pending ?? i.live)?.meta.name ?? i.id;
            if (name.toLowerCase().includes(ql) || i.id.includes(ql)) out.push({ icon: "🛍️", label: name, hint: `store · ${i.status}`, go: () => (location.hash = `store/${i.id}`) });
        }
        for (const p of state.pluginNames) if (p.toLowerCase().includes(ql)) out.push({ icon: "🧯", label: `Kill ${p}…`, hint: "plugin", go: () => killPluginPrompt(p) });
    }
    return out.slice(0, 12);
}

let paletteIndex = 0;
function renderPalette() {
    const cmds = paletteCommands(val("palette-input"));
    paletteIndex = Math.min(paletteIndex, Math.max(0, cmds.length - 1));
    $("palette-list").replaceChildren(...(cmds.length ? cmds.map((c, i) =>
        h("button", { class: `palette-item ${i === paletteIndex ? "on" : ""}`, onclick: () => { closePalette(); c.go(); } },
            h("span", { class: "pi-icon" }, c.icon), h("span", { class: "pi-label" }, c.label), h("small", null, c.hint))
    ) : [h("div", { class: "palette-empty" }, "Nothing found. Paste a Discord id to look someone up.")]));
    return cmds;
}

function openPalette() {
    $("palette").hidden = false;
    $<HTMLInputElement>("palette-input").value = "";
    paletteIndex = 0;
    renderPalette();
    $("palette-input").focus();
}
function closePalette() {
    $("palette").hidden = true;
}

$("open-palette").addEventListener("click", openPalette);
$("palette").addEventListener("click", e => e.target === $("palette") && closePalette());
$("palette-input").addEventListener("input", () => { paletteIndex = 0; renderPalette(); });
$("palette-input").addEventListener("keydown", e => {
    const cmds = paletteCommands(val("palette-input"));
    if (e.key === "ArrowDown") { paletteIndex = Math.min(cmds.length - 1, paletteIndex + 1); renderPalette(); e.preventDefault(); }
    if (e.key === "ArrowUp") { paletteIndex = Math.max(0, paletteIndex - 1); renderPalette(); e.preventDefault(); }
    if (e.key === "Enter" && cmds[paletteIndex]) { closePalette(); cmds[paletteIndex].go(); }
    if (e.key === "Escape") closePalette();
});
addEventListener("keydown", e => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        $("palette").hidden ? openPalette() : closePalette();
    }
    if (e.key === "Escape" && $("drawer").classList.contains("open")) closeDrawer();
});

// #endregion

// #region loading

async function loadOverview() {
    state.overview = await admin<Overview>("/overview");
    renderOverview();
}
async function loadHistory() {
    state.history = await admin<HistoryPoint[]>("/history").catch(() => []);
}
async function loadUsers() {
    state.users = await admin<UserRow[]>("/users").catch(() => []);
    renderUsers();
    bansTable.set(state.users.filter(u => u.banned));
}
const refreshPeople = () => Promise.all([loadUsers(), loadOverview(), loadAudit()]);
async function loadItems() {
    const { items } = await api<{ items: StoreItem[]; }>("/admin/items");
    state.items = items;
    renderStore();
    $("store-ids").replaceChildren(...items.filter(i => i.kind === "plugin").map(i => h("option", { value: i.id })));
}
async function loadAudit() {
    state.audit = await admin<AuditEntry[]>("/audit").catch(() => []);
    renderAudit();
}
async function loadStats() {
    state.stats = await fetch(`${CLOUD_URL}/v1/stats`).then(r => r.json()).catch(() => null);
    renderTopPlugins();
}
async function loadSettings() {
    const s = await admin("/settings");
    state.badges = s.badges;
    state.notices = s.notices;
    state.killPlugins = s.killSwitch.plugins;
    state.killStore = s.killSwitch.store;
    renderBadges();
    renderNotices();
    renderKill();
}
async function loadFlags() {
    state.flags = await admin<Flags>("/flags").catch(() => state.flags);
    renderFlags();
}
async function loadSystem() {
    state.system = await admin("/system").catch(() => null);
    renderSystem();
}

async function loadAll() {
    $("refresh").classList.add("spinning");
    await loadHistory();
    await Promise.all([loadOverview(), loadItems(), loadUsers(), loadAudit(), loadStats(), loadSettings(), loadFlags(), loadSystem()]);
    renderOverview();
    renderAnalytics();
    $("tb-updated").textContent = `Updated ${new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`;
    $("refresh").classList.remove("spinning");
}

$("refresh").addEventListener("click", () => loadAll().then(() => toast("Refreshed", "info")).catch(e => toast(e.message, "bad")));
$("sign-out").addEventListener("click", () => signOut());
$("sb-toggle").addEventListener("click", () => document.body.classList.toggle("sb-open"));

function gate(...children: Node[]) {
    $("gate").hidden = false;
    $("gate").replaceChildren(h("div", { class: "gate-card" },
        h("img", { src: "/assets/rustcord-sticker.webp", alt: "", class: "gate-mascot" }),
        h("h1", null, "RustCord Admin"),
        ...children));
}

async function start() {
    const session = getSession();
    if (!session) {
        return gate(
            h("p", null, "Sign in with the owner's Discord account to open the dashboard."),
            h("button", { class: "btn btn-primary btn-lg", onclick: () => signIn() }, "Sign in with Discord"),
            h("a", { class: "btn btn-ghost", href: "/" }, "Back to the website")
        );
    }
    if (!session.owner) {
        return gate(
            h("p", null, `Signed in as ${session.user.name}, but only the RustCord owner can open the dashboard.`),
            h("button", { class: "btn", onclick: () => signOut() }, "Sign out")
        );
    }

    $<HTMLImageElement>("me-avatar").src = session.user.avatar;
    $("me-name").textContent = session.user.name;
    $("app").hidden = false;
    route();
    try {
        await loadAll();
    } catch (e: any) {
        $("app").hidden = true;
        return gate(h("p", null, e.message), h("button", { class: "btn btn-primary", onclick: () => signIn() }, "Sign in again"));
    }
    route();

    state.pluginNames = JSON.parse($("app").dataset.plugins ?? "[]");
    $("plugin-names").replaceChildren(...state.pluginNames.map(n => h("option", { value: n })));

    setInterval(() => {
        if (document.visibilityState === "visible") Promise.all([loadOverview(), loadAudit()]).catch(() => { });
    }, 60_000);
}

start();

// #endregion
