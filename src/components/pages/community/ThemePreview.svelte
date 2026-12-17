<script lang="ts">
    import { STORE_API } from "@scripts/store";
    import { onMount, tick } from "svelte";

    interface Props {
        id: string;
        name: string;
        /** The button that opens this again. It gets the focus back when the preview closes. */
        opener: HTMLElement;
    }

    const { id, name, opener }: Props = $props();

    const MIN_WIDTH = 320;
    const MIN_HEIGHT = 260;
    const MARGIN = 12;
    /** Below this the preview switches to the replica's phone layout instead of shrinking it */
    const NARROW = 560;
    const DESKTOP_WIDTH = 1060;

    const PROBLEMS = {
        fetch: "Couldn't load this theme. Check your connection and try again.",
        empty: "This theme doesn't have any styles in it that a browser can read.",
        unusable: "This theme hides the app, so there's nothing to show. It may have been made for an older Discord.",
        timeout: "The preview didn't start. Try again, or use a different browser."
    };

    let open = $state(false);
    let status = $state<"loading" | "ready" | keyof typeof PROBLEMS>("loading");
    let light = $state(false);
    let missing = $state(false);
    let blocked = $state<string[]>([]);
    let full = $state(false);
    let moving = $state(false);
    // Bumped to throw the frame away and start again, so nothing is left over from the last run
    let run = $state(0);

    let box = $state({ x: 0, y: 0, width: 720, height: 470 });
    let view = $state({ width: 0, height: 0 });
    let frame = $state<HTMLIFrameElement>();
    let closeButton = $state<HTMLButtonElement>();

    let code: Promise<string> | undefined;
    let timer: ReturnType<typeof setTimeout>;

    const scale = $derived(view.width < NARROW ? 1 : Math.min(1, view.width / DESKTOP_WIDTH));

    const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(value, Math.max(min, max)));
    /** Without the scrollbar */
    const pageWidth = () => document.documentElement.clientWidth;
    const broken = $derived(status !== "loading" && status !== "ready");

    function fit() {
        const width = clamp(box.width, MIN_WIDTH, pageWidth() - MARGIN * 2);
        const height = clamp(box.height, MIN_HEIGHT, innerHeight - MARGIN * 2);
        box = {
            width,
            height,
            x: clamp(box.x, MARGIN, pageWidth() - width - MARGIN),
            y: clamp(box.y, MARGIN, innerHeight - height - MARGIN)
        };
    }

    function start() {
        status = "loading";
        missing = false;
        blocked = [];
        run++;
        code = fetch(`${STORE_API}/${id}/code`).then(res => (res.ok ? res.text() : Promise.reject(res.status)));
        code.catch(() => (status = "fetch"));
        clearTimeout(timer);
        timer = setTimeout(() => {
            if (status === "loading") status = "timeout";
        }, 15_000);
    }

    export async function show(focus = true) {
        if (!open) {
            open = true;
            fit();
            start();
        }
        await tick();
        if (focus) closeButton?.focus();
    }

    function close() {
        if (!open) return;
        const hadFocus = document.activeElement?.closest(".preview") || document.activeElement === document.body;
        open = false;
        clearTimeout(timer);
        if (hadFocus) opener.focus({ preventScroll: true });
    }

    const tell = (message: object) => frame?.contentWindow?.postMessage(message, "*");

    function setLight(value: boolean) {
        light = value;
        tell({ type: "mode", light });
    }

    async function onMessage(e: MessageEvent) {
        // The sandboxed frame has no origin, so check that it's the right window
        if (!frame || e.source !== frame.contentWindow || e.data?.source !== "rustcord-theme-preview") return;
        const { type } = e.data;
        if (type === "loaded") {
            const css = await code?.catch(() => undefined);
            if (css !== undefined) tell({ type: "theme", css, light });
        } else if (type === "ready") {
            status = "ready";
            missing = !!e.data.missing;
        } else if (type === "broken") {
            status = e.data.reason === "empty" ? "empty" : "unusable";
        } else if (type === "blocked" && Array.isArray(e.data.hosts)) {
            blocked = e.data.hosts.map(String);
        } else if (type === "mode") {
            light = !!e.data.light;
        } else if (type === "escape") {
            close();
        }
    }

    /** Follows the pointer until it's released */
    function drag(e: PointerEvent, move: (dx: number, dy: number, from: typeof box) => void) {
        if (e.button !== 0 || full) return;
        const handle = e.currentTarget as HTMLElement;
        const from = { ...box };
        moving = true;
        handle.setPointerCapture(e.pointerId);
        const onMove = (m: PointerEvent) => {
            move(m.clientX - e.clientX, m.clientY - e.clientY, from);
            fit();
        };
        const stop = () => {
            moving = false;
            handle.removeEventListener("pointermove", onMove);
            handle.removeEventListener("lostpointercapture", stop);
        };
        handle.addEventListener("pointermove", onMove);
        handle.addEventListener("lostpointercapture", stop);
    }

    function onHeaderDown(e: PointerEvent) {
        if ((e.target as HTMLElement).closest("button")) return;
        drag(e, (dx, dy, from) => (box = { ...box, x: from.x + dx, y: from.y + dy }));
    }

    function onResizeDown(e: PointerEvent) {
        drag(e, (dx, dy, from) => {
            // Grow towards the edge of the window, never push the popup around
            box.width = Math.min(from.width + dx, pageWidth() - from.x - MARGIN);
            box.height = Math.min(from.height + dy, innerHeight - from.y - MARGIN);
        });
    }

    function onResizeKey(e: KeyboardEvent) {
        const step = { ArrowLeft: [-30, 0], ArrowRight: [30, 0], ArrowUp: [0, -30], ArrowDown: [0, 30] }[e.key];
        if (!step) return;
        e.preventDefault();
        box.width += step[0];
        box.height += step[1];
        fit();
    }

    onMount(() => {
        const phone = innerWidth < 700;
        const width = phone ? pageWidth() - MARGIN * 2 : clamp(innerWidth * 0.46, 480, 760);
        const height = phone ? innerHeight * 0.62 : clamp(innerHeight * 0.6, 340, 520);
        box = { width, height, x: innerWidth, y: innerHeight };
        light = document.body.classList.contains("light");
        show(false);
        return () => clearTimeout(timer);
    });
</script>

<svelte:window
    onmessage={onMessage}
    onresize={() => open && fit()}
    onkeydown={e => {
        if (e.key === "Escape" && open && !e.defaultPrevented) close();
    }}
/>

{#if open}
    <div
        class="preview"
        class:full
        class:moving
        role="dialog"
        aria-label={`Live preview of ${name}`}
        style:left={`${box.x}px`}
        style:top={`${box.y}px`}
        style:width={`${box.width}px`}
        style:height={`${box.height}px`}
    >
        <!-- svelte-ignore a11y_no_static_element_interactions -->
        <div class="head" onpointerdown={onHeaderDown}>
            <b>Live preview</b>
            <span class="muted">{name}</span>
            <div class="tools">
                <button
                    type="button"
                    onclick={() => setLight(!light)}
                    aria-pressed={light}
                    title="Switch light or dark"
                >
                    {light ? "☀️ Light" : "🌙 Dark"}
                </button>
                <button type="button" onclick={() => (full = !full)} aria-pressed={full} title="Fill the window">
                    {full ? "Smaller" : "Bigger"}
                </button>
                <button type="button" class="x" bind:this={closeButton} onclick={close} aria-label="Close the preview"
                    >✕</button
                >
            </div>
        </div>

        <div class="view" bind:clientWidth={view.width} bind:clientHeight={view.height}>
            {#key run}
                <iframe
                    bind:this={frame}
                    title={`A pretend Discord wearing ${name}`}
                    src="/theme-preview/"
                    sandbox="allow-scripts"
                    referrerpolicy="no-referrer"
                    class:waiting={status !== "ready"}
                    inert={status !== "ready"}
                    style:width={`${view.width / scale}px`}
                    style:height={`${view.height / scale}px`}
                    style:transform={`scale(${scale})`}
                ></iframe>
            {/key}

            {#if status !== "ready"}
                <div class="cover" role="status">
                    {#if broken}
                        <b>No preview for this one</b>
                        <p>{PROBLEMS[status as keyof typeof PROBLEMS]}</p>
                        <button type="button" class="btn btn-sm" onclick={start}>Try again</button>
                    {:else}
                        <p>Putting {name} on…</p>
                    {/if}
                </div>
            {/if}
        </div>

        {#if status === "ready" && (missing || blocked.length)}
            <p class="note">
                {#if blocked.length}
                    Parts of this theme come from {blocked.join(", ")}, which RustCord doesn't load from.
                {:else}
                    One of the files this theme uses didn't load, so it may look different in Discord.
                {/if}
            </p>
        {/if}

        {#if !full}
            <button
                type="button"
                class="grip"
                aria-label="Resize the preview. Use the arrow keys."
                onpointerdown={onResizeDown}
                onkeydown={onResizeKey}
            ></button>
        {/if}
    </div>
{/if}

<style>
    .preview {
        position: fixed;
        z-index: 1100;
        display: flex;
        flex-direction: column;
        overflow: hidden;
        border-radius: var(--radius-md);
        border: 1px solid var(--line-strong);
        background: var(--bg1);
        box-shadow: var(--shadow-lg);
    }

    .preview.full {
        inset: 12px !important;
        width: auto !important;
        height: auto !important;
    }

    .head {
        display: flex;
        align-items: center;
        gap: 0.6rem;
        flex: none;
        padding: 0.5rem 0.5rem 0.5rem 0.9rem;
        font-size: 0.9rem;
        cursor: grab;
        touch-action: none;
        user-select: none;
    }

    .head b {
        white-space: nowrap;
    }

    .moving .head {
        cursor: grabbing;
    }

    .full .head {
        cursor: default;
    }

    .head span {
        flex: 1 1 0;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .muted {
        color: var(--grey1);
    }

    .tools {
        display: flex;
        gap: 0.3rem;
    }

    .tools button {
        min-height: 32px;
        padding: 0.2rem 0.65rem;
        border: 1px solid var(--line);
        border-radius: var(--radius-sm);
        background: color-mix(in srgb, var(--fg0) 5%, transparent);
        color: var(--fg0);
        font: 600 0.82rem var(--font-body);
        white-space: nowrap;
        cursor: pointer;
    }

    .tools button:hover {
        background: color-mix(in srgb, var(--fg0) 12%, transparent);
    }

    .tools .x {
        min-width: 32px;
    }

    .view {
        position: relative;
        flex: 1 1 auto;
        min-height: 0;
        overflow: hidden;
        background: var(--bgDim);
    }

    iframe {
        display: block;
        border: 0;
        transform-origin: 0 0;
    }

    iframe.waiting {
        visibility: hidden;
    }

    /* Otherwise the frame swallows the pointer halfway through a drag */
    .moving iframe {
        pointer-events: none;
    }

    .cover {
        position: absolute;
        inset: 0;
        display: grid;
        place-content: center;
        justify-items: center;
        gap: 0.5rem;
        padding: 1.5rem;
        text-align: center;
    }

    .cover p {
        max-width: 34ch;
        margin: 0;
        color: var(--grey2);
    }

    .note {
        flex: none;
        margin: 0;
        padding: 0.45rem 2rem 0.45rem 0.9rem;
        font-size: 0.8rem;
        line-height: 1.4;
        color: var(--grey2);
    }

    .grip {
        position: absolute;
        right: 0;
        bottom: 0;
        width: 26px;
        height: 26px;
        padding: 0;
        border: 0;
        border-radius: 12px 0 0;
        background:
            linear-gradient(
                135deg,
                transparent 55%,
                var(--grey1) 55% 62%,
                transparent 62% 74%,
                var(--grey1) 74% 81%,
                transparent 81%
            ),
            var(--bg1);
        cursor: nwse-resize;
        touch-action: none;
    }
</style>
