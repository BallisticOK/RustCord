// Runs on Discord's page right after RustCord itself. Talks to the app through RustCordAndroidNative (NativeBridge.java).
(() => {
    const {
        Webpack: { findLazy, onceReady, Common },
        Components: { Button, Flex, WebsiteIcon },
        Plugins: { addPatch, plugins }
    } = RustCord;
    const native = RustCordAndroidNative;

    const ModalEscapeHandler = findLazy(m => m.binds?.length === 1 && m.binds[0] === "esc");

    let isSidebarOpen = false;

    function PocketSettings() {
        const { createElement } = Common.React;

        return createElement(
            Flex,
            { flexDirection: "column" },
            createElement(Button, { onClick: () => native.openSettings() }, "App settings"),
            createElement(Button, { onClick: () => native.openUpdater() }, "Check for updates")
        );
    }

    plugins.Settings.customEntries.push({
        key: "rustcord_android",
        title: "Pocket",
        panelTitle: "RustCord Pocket",
        Icon: WebsiteIcon,
        Component: PocketSettings
    });

    // Discord allows voice and video in "Chrome" but not in "Chrome Mobile", although both work the same
    addPatch({
        find: 'indexOf("OculusBrowser")',
        replacement: {
            match: /"Chrome"===(\i\(\)\.name)/g,
            replace: '"Chrome"===$1?.replace(" Mobile","")'
        }
    }, "RustCordPocket");

    RustCordNative.quickCss.openEditor = async () => native.openQuickCss(await RustCordNative.quickCss.get());

    // A WebView can't download files the page made itself, such as backups, so hand those to the app
    const click = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () {
        if (!this.download || !this.href.startsWith("blob:")) return click.call(this);

        const name = this.download;
        fetch(this.href)
            .then(res => res.blob())
            .then(blob => {
                const reader = new FileReader();
                reader.onload = () => native.saveFile(name, blob.type, reader.result.slice(reader.result.indexOf(",") + 1));
                reader.readAsDataURL(blob);
            })
            .catch(e => console.error("Failed to save file", e));
    };

    onceReady.then(() => {
        const { FluxDispatcher } = Common;

        FluxDispatcher.subscribe("MOBILE_WEB_SIDEBAR_OPEN", () => {
            isSidebarOpen = true;
        });
        FluxDispatcher.subscribe("MOBILE_WEB_SIDEBAR_CLOSE", () => {
            isSidebarOpen = false;
        });
    });

    // Makes the areas behind the status and navigation bars match Discord's theme
    const canvas = new OffscreenCanvas(1, 1).getContext("2d", { willReadFrequently: true });
    function updateBarColor() {
        canvas.clearRect(0, 0, 1, 1);
        canvas.fillStyle = getComputedStyle(document.body).backgroundColor;
        canvas.fillRect(0, 0, 1, 1);
        const [red, green, blue, alpha] = canvas.getImageData(0, 0, 1, 1).data;
        if (alpha === 255) native.setBarColor(red, green, blue);
    }
    addEventListener("load", () => {
        updateBarColor();
        new MutationObserver(updateBarColor).observe(document.documentElement, { attributeFilter: ["class", "style"] });
    });

    window.RustCordMobile = {
        // Returns true if this did something, false if the app should move to the background
        onBackPress() {
            try {
                if (!Common.UserStore.getCurrentUser()) return false;

                // Discord returns false when it closed something
                if (ModalEscapeHandler.action() === false) return true;

                if (!isSidebarOpen) {
                    Common.FluxDispatcher.dispatch({ type: "MOBILE_WEB_SIDEBAR_OPEN" });
                    return true;
                }
            } catch (e) {
                console.error("Failed to handle the back button", e);
            }

            return false;
        }
    };

    document.addEventListener("DOMContentLoaded", () => document.documentElement.appendChild(
        Object.assign(document.createElement("style"), {
            id: "rustcord-android-css",
            textContent: native.getClientCss()
        })
    ), { once: true });
})();
