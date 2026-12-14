<script lang="ts">
    import { IS_SERVER } from "@scripts/constants";
    import { onMount, type Snippet } from "svelte";

    interface Props {
        title?: Snippet;
        subtitle?: Snippet;
        windowsTab?: Snippet;
        linuxTab?: Snippet;
        macTab?: Snippet;
        browserTab?: Snippet;
    }

    const { title, subtitle, windowsTab, linuxTab, macTab, browserTab }: Props = $props();

    const options = $derived([
        { label: "Windows", render: windowsTab },
        { label: "Linux", render: linuxTab },
        { label: "macOS", render: macTab },
        { label: "Browser", render: browserTab }
    ] as const);

    const icons = { Windows: "🪟", Linux: "🐧", macOS: "🍎", Browser: "🌐" } as const;
    const blurbs = { Windows: "Installer for Windows 10 and 11", Linux: "AppImage-style binary and CLI", macOS: "Universal .dmg for Intel and Apple", Browser: "Chrome, Firefox and userscript" } as const;

    const accents = {
        Windows: "Blue",
        Linux: "Green",
        macOS: "Yellow",
        Browser: "Orange"
    } as const;

    function normalizePlatform(value: string | null | undefined) {
        if (!value) return undefined;

        const lower = value.toLowerCase();
        if (lower === "mac") return "macOS";

        return options.find(o => o.label.toLowerCase() === lower)?.label;
    }

    const initialValue: string = IS_SERVER
        ? "Windows"
        : (() => {
              const hashOption = normalizePlatform(location.hash.slice(1));
              if (hashOption) return hashOption;

              const stored = normalizePlatform(localStorage.platform);
              if (stored) return stored;

              const platform = navigator.platform.toLowerCase();
              if (platform.includes("linux")) return "Linux";
              if (platform.includes("mac")) return "macOS";
              return "Windows";
          })();

    let selected = $state(initialValue);
    let initialized = false;
    let isPopstate = false;

    $effect(() => {
        localStorage.platform = selected;

        const url = `#${selected.toLowerCase()}`;
        if (!initialized) {
            history.replaceState(null, "", url);
            initialized = true;
        } else if (isPopstate) {
            isPopstate = false;
        } else {
            history.pushState(null, "", url);
        }
    });

    onMount(() => {
        function onNavigate() {
            const match = normalizePlatform(location.hash.slice(1));
            if (match) {
                isPopstate = true;
                selected = match;
            }
        }

        window.addEventListener("popstate", onNavigate);
        window.addEventListener("hashchange", onNavigate);
        return () => {
            window.removeEventListener("popstate", onNavigate);
            window.removeEventListener("hashchange", onNavigate);
        };
    });
</script>

<div class="dl-wrap">
    <div class="page-head">
        <div>
            <span class="eyebrow">Free · open source · no account needed</span>
            {@render title?.()}
            {@render subtitle?.()}
        </div>
        <div class="head-art" aria-hidden="true">⬇️</div>
    </div>

    <div class="downloads">
        {#each options as { label }}
            <input id={`${label}-radio`} type="radio" name="os" bind:group={selected} value={label} />
        {/each}

        <div class="platforms">
            {#each options as { label }}
                <label for={`${label}-radio`} style={`--accent: var(--accent${accents[label]})`}>
                    <span class="icon" aria-hidden="true">{icons[label]}</span>
                    <span class="txt"><b>{label}</b><small>{blurbs[label]}</small></span>
                    <span class="dot" aria-hidden="true"></span>
                </label>
            {/each}
        </div>

        <div class="sections">
            {#each options as { label, render }}
                <section class="download-section" data-platform={label}>
                    {@render render!()}
                </section>
            {/each}
        </div>
    </div>
</div>

<style>
    .dl-wrap {
        display: flex;
        flex-direction: column;
    }

    .head-art {
        font-size: clamp(3rem, 6vw, 5rem);
        animation: bob 3s ease-in-out infinite;
    }

    @keyframes bob {
        50% {
            transform: translateY(-8px);
        }
    }

    .downloads {
        display: grid;
        grid-template-columns: 300px minmax(0, 1fr);
        gap: 1.5rem;
        align-items: start;
    }

    .platforms {
        display: flex;
        flex-direction: column;
        gap: 0.6rem;
        position: sticky;
        top: calc(var(--nav-h) + 1rem);
    }

    input {
        position: absolute;
        width: 1px;
        height: 1px;
        padding: 0;
        margin: -1px;
        overflow: hidden;
        clip: rect(0 0 0 0);
        white-space: nowrap;
        border: 0;
    }

    label {
        display: flex;
        align-items: center;
        gap: 0.6rem;

        padding: 0.85rem 1rem;
        border-radius: var(--radius-md);
        background: var(--glass);
        border: 1px solid var(--line);
        color: var(--grey2);
        cursor: pointer;
        user-select: none;
        transition:
            transform 220ms var(--ease-spring),
            border-color 180ms ease,
            box-shadow 180ms ease,
            background-color 180ms ease;
    }

    label:hover {
        color: var(--fg0);
        transform: translateX(3px);
    }

    .icon {
        display: grid;
        place-items: center;
        width: 42px;
        height: 42px;
        border-radius: 13px;
        font-size: 1.3rem;
        background: color-mix(in srgb, var(--accent) 18%, transparent);
    }

    .txt {
        display: flex;
        flex-direction: column;
        flex: 1;
        line-height: 1.25;
    }

    .txt b {
        font: 650 1.02rem var(--font-display);
        color: var(--fg1);
    }

    .txt small {
        font-size: 0.78rem;
        color: var(--grey1);
    }

    #Windows-radio:checked ~ .platforms label[for="Windows-radio"],
    #Linux-radio:checked ~ .platforms label[for="Linux-radio"],
    #macOS-radio:checked ~ .platforms label[for="macOS-radio"],
    #Browser-radio:checked ~ .platforms label[for="Browser-radio"] {
        color: var(--fg1);
        background: color-mix(in srgb, var(--accent) 12%, var(--glass-strong));
        border-color: color-mix(in srgb, var(--accent) 50%, transparent);
        box-shadow: 0 10px 30px -12px color-mix(in srgb, var(--accent) 70%, transparent);
    }

    #Windows-radio:focus-visible ~ .platforms label[for="Windows-radio"],
    #Linux-radio:focus-visible ~ .platforms label[for="Linux-radio"],
    #macOS-radio:focus-visible ~ .platforms label[for="macOS-radio"],
    #Browser-radio:focus-visible ~ .platforms label[for="Browser-radio"] {
        outline: 2px solid var(--accent);
        outline-offset: 2px;
    }

    .dot {
        width: 0.5rem;
        height: 0.5rem;
        border-radius: 50%;
        background-color: var(--grey0);
        transition: background-color 150ms ease;
    }

    #Windows-radio:checked ~ .platforms label[for="Windows-radio"] .dot,
    #Linux-radio:checked ~ .platforms label[for="Linux-radio"] .dot,
    #macOS-radio:checked ~ .platforms label[for="macOS-radio"] .dot,
    #Browser-radio:checked ~ .platforms label[for="Browser-radio"] .dot {
        background-color: var(--accent);
    }

    .sections {
        min-width: 0;
    }

    .download-section {
        display: none;
        min-width: 0;

        padding: clamp(1.25rem, 2.5vw, 2.2rem);

        background: var(--glass);
        border: 1px solid var(--line);
        border-radius: var(--radius-xl);
        box-shadow: var(--shadow-md);
        backdrop-filter: blur(16px);

        animation: fade-in 150ms ease-out;
    }

    #Windows-radio:checked ~ .sections .download-section[data-platform="Windows"],
    #Linux-radio:checked ~ .sections .download-section[data-platform="Linux"],
    #macOS-radio:checked ~ .sections .download-section[data-platform="macOS"],
    #Browser-radio:checked ~ .sections .download-section[data-platform="Browser"] {
        display: block;
    }

    @keyframes fade-in {
        from {
            opacity: 0;
        }
    }

    @media (prefers-reduced-motion: reduce) {
        .download-section {
            animation: none;
        }

        label,
        .dot {
            transition: none;
        }
    }

    @media screen and (max-width: 800px) {
        .downloads {
            grid-template-columns: 1fr;
            gap: 1rem;
        }

        .platforms {
            position: static;
            display: grid;
            grid-template-columns: 1fr 1fr;
        }

        label {
            flex: 1;
            justify-content: center;
            padding: 0.65rem 0.75rem;
        }
    }

    @media screen and (max-width: 500px) {
        .txt small {
            display: none;
        }

        .download-section {
            padding: 1.25rem;
        }
    }
</style>
