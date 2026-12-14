<script module lang="ts">
    export const enum CardKind {
        Warning = "#f0b232",
        Error = "#ec4144",
        Success = "#2d7c46",
        Info = "#5865f2",
        Blank = "#aaaaaa"
    }
</script>

<script lang="ts">
    export let kind: CardKind;

    const border = kind;
    const background = kind + Math.floor(0xff / 12).toString(16);
</script>

<div style="--border:{border};--background:{background}">
    <slot />
</div>

<style>
    div {
        width: 100%;
        border: 1px solid color-mix(in srgb, var(--border) 45%, transparent);
        border-left: 4px solid var(--border);
        border-radius: var(--radius-md);
        padding: 0.4rem 1.1rem;
        margin: 0.5rem 0;
        box-sizing: border-box;
        background: color-mix(in srgb, var(--border) 10%, var(--glass));
    }

    div:last-child {
        margin-bottom: 0;
    }
</style>
