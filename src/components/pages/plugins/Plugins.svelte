<script lang="ts">
    import type { PluginData } from "@scripts/types";
    import { onMount } from "svelte";

    export let plugins: PluginData[];

    const criteria = [
        {
            name: "Has Commands",
            state: false,
            check: (p: PluginData) => p.hasCommands
        },
        {
            name: "Desktop",
            state: false,
            check: (p: PluginData) => p.target !== "web"
        },
        {
            name: "Web",
            state: false,
            check: (p: PluginData) => p.target === "web"
        }
    ];

    let filter = "";
    let loaded = false;

    onMount(() => {
        try {
            const hash = location.hash.slice(1);
            if (hash) filter = decodeURIComponent(hash);
        } catch {}
        loaded = true;
    });

    $: if (loaded) location.hash = filter;

    $: lowerFilter = filter.toLowerCase();
    $: filteredPlugins = plugins.filter(p => {
        for (const c of criteria) {
            if (c.state && !c.check(p)) return false;
        }

        if (p.name.toLowerCase().includes(lowerFilter)) return true;
        if (p.description.toLowerCase().includes(lowerFilter)) return true;
        if (p.tags.some(t => t.toLowerCase().includes(lowerFilter))) return true;
        if (p.authors.some(a => a.name.toLowerCase().includes(lowerFilter))) return true;
        return false;
    });

    function highlightMatches(text: string) {
        if (!filter) return text;

        return text.replace(new RegExp(filter, "gi"), match => `<mark>${match}</mark>`);
    }

    function overflowTooltips(node: HTMLElement, _: PluginData) {
        const applyTitle = () => {
            const hasOverflow =
                node.scrollWidth > node.clientWidth ||
                (!node.classList.contains("author") && node.scrollHeight > node.clientHeight);

            node.title = hasOverflow ? node.textContent! : "";
        };

        applyTitle();
        return {
            update() {
                applyTitle();
            }
        };
    }
</script>

<div>
    <section class="toolbar">
        <div class="search">
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" aria-hidden="true">
                <path
                    fill="currentColor"
                    d="M416 208c0 45.9-14.9 88.3-40 122.7L502.6 457.4c12.5 12.5 12.5 32.8 0 45.3s-32.8 12.5-45.3 0L330.7 376c-34.4 25.2-76.8 40-122.7 40C93.1 416 0 322.9 0 208S93.1 0 208 0S416 93.1 416 208zM208 352a144 144 0 1 0 0-288 144 144 0 1 0 0 288z"
                />
            </svg>
            <input type="text" placeholder="Search by name, author or description…" bind:value={filter} />
        </div>
        <div class="criteria">
            {#each criteria as c}
                <label class:on={c.state}>
                    <input type="checkbox" bind:checked={c.state} />
                    {c.name}
                </label>
            {/each}
        </div>
        <span class="count">{filteredPlugins.length} shown</span>
    </section>

    <section class="plugins-grid">
        {#each filteredPlugins as p}
            <div class="plugin">
                <!--
                    <img src={plugin.screenshot || "/assets/screenshot-placeholder.png"} class="plugin-screenshot" />
                -->
                <a class="plugin-content plugin-link" href={`/plugins/${encodeURIComponent(p.name)}`}>
                    <h3 class="p-label-l">
                        {@html highlightMatches(p.name)}
                    </h3>
                    <span use:overflowTooltips={p} class="author ellipsis-overflow">
                        {@html highlightMatches(p.authors.map(a => a.name).join(", "))}
                    </span>
                    <p use:overflowTooltips={p} class="description ellipsis-overflow">
                        {@html highlightMatches(p.description)}
                    </p>

                    <!--
                        <span class="plugin-badges">
                            {plugin.required && (
                                <Icon
                                    name="fa-solid:asterisk"
                                    title="Required"
                                />
                            )}
                            {(plugin.required ||
                                plugin.enabledByDefault) && (
                                <Icon
                                    name="fa-solid:plug"
                                    title="Enabled by default"
                                />
                            )}
                            {plugin.hasCommands && (
                                <Icon
                                    name="fa-solid:terminal"
                                    title="Has commands"
                                />
                            )}
                            {plugin.target === "desktop" && (
                                <Icon
                                    name="fa-solid:desktop"
                                    title="Desktop only"
                                />
                            )}
                            {plugin.target === "web" && (
                                <Icon
                                    name="fa-solid:globe"
                                    title="Web only"
                                />
                            )}
                            {plugin.target === "dev" && (
                                <Icon
                                    name="fa-solid:code"
                                    title="Dev only"
                                />
                            )}
                        </span>
                    -->
                </a>
            </div>
        {/each}
    </section>
</div>

<style>
    .toolbar {
        position: sticky;
        top: calc(var(--nav-h) + 0.5rem);
        z-index: 5;
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 0.8rem;
        padding: 0.7rem;
        margin-bottom: 1.5rem;
        border-radius: var(--radius-lg);
        background: var(--glass-strong);
        border: 1px solid var(--line);
        box-shadow: var(--shadow-md);
        backdrop-filter: blur(18px);
    }

    .search {
        position: relative;
        flex: 1 1 20rem;
    }

    .search svg {
        position: absolute;
        left: 0.95rem;
        top: 50%;
        width: 1rem;
        height: 1rem;
        transform: translateY(-50%);
        color: var(--grey1);
    }

    .search input {
        width: 100%;
        font: inherit;
        color: var(--fg0);
        padding: 0.7rem 1rem 0.7rem 2.6rem;
        border-radius: var(--radius-sm);
        background: color-mix(in srgb, var(--fg0) 5%, transparent);
        border: 1px solid var(--line);
    }

    .search input:focus {
        outline: none;
        border-color: var(--accentPurple);
        box-shadow: 0 0 0 4px color-mix(in srgb, var(--accentPurple) 22%, transparent);
    }

    .criteria {
        display: flex;
        flex-wrap: wrap;
        gap: 0.4rem;
    }

    .criteria label {
        display: inline-flex;
        align-items: center;
        gap: 0.4em;
        padding: 0.45rem 0.85rem;
        border-radius: 999px;
        font-size: 0.88rem;
        font-weight: 600;
        cursor: pointer;
        white-space: nowrap;
        border: 1px solid var(--line);
        color: var(--grey2);
        transition:
            background-color 150ms ease,
            color 150ms ease;
    }

    .criteria label.on {
        color: var(--fg1);
        background: color-mix(in srgb, var(--accentPurple) 22%, transparent);
        border-color: color-mix(in srgb, var(--accentPurple) 40%, transparent);
    }

    .criteria input {
        accent-color: var(--accentPurple);
    }

    .count {
        margin-left: auto;
        padding-right: 0.4rem;
        font-size: 0.88rem;
        color: var(--grey1);
    }

    .plugins-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(min(100%, 17rem), 1fr));
        gap: 1rem;
    }

    .plugin {
        display: flex;
        flex-direction: column;
        background: var(--glass);
        border: 1px solid var(--line);
        border-radius: var(--radius-lg);
        padding: 1.15rem 1.2rem;
        backdrop-filter: blur(14px);
        transition:
            transform 240ms var(--ease-out),
            box-shadow 240ms var(--ease-out),
            border-color 240ms ease;
    }

    .plugin:hover {
        transform: translateY(-3px);
        box-shadow: var(--glow), var(--shadow-lg);
        border-color: color-mix(in srgb, var(--accentPurple) 40%, transparent);
    }

    .plugin-link {
        color: unset;
        text-decoration: unset;
    }

    .plugin-content {
        display: flex;
        flex-direction: column;
        position: relative;
        height: 100%;
    }

    h3 {
        margin: 0;
        font-size: 1.08rem;
        word-wrap: break-word;
        line-height: 1.3;
    }

    .ellipsis-overflow {
        overflow: hidden;
        text-overflow: ellipsis;
    }

    .author {
        white-space: nowrap;
        font-size: 0.82rem;
        color: var(--accentPurple);
        font-weight: 600;
    }

    .author::before {
        content: "by ";
        color: var(--grey1);
        font-weight: 400;
    }

    .description {
        font-size: 0.9rem;
        color: var(--grey2);
        margin: 0.55rem 0 0;
        line-height: 1.5;
        display: -webkit-box;
        -webkit-line-clamp: 3;
        line-clamp: 3;
        -webkit-box-orient: vertical;
    }
</style>
