// A pretend Discord for trying themes. It runs in a sandboxed frame with no network access of its own,
// and everything in it is made up. Elements carry Discord's real class names (name_XXXXXX) so themes
// find them, plus an r- class that frame.css uses for the default look. Names ending in _preview stand
// in for classes whose ending themes don't rely on.
(() => {
    const ICONS = {
        hash: "M10 3 8 21M16 3l-2 18M4 8h17M3 16h17",
        voice: "M11 5 6 9H3v6h3l5 4zM15 9a4 4 0 0 1 0 6M18 6a8 8 0 0 1 0 12",
        plus: "M12 5v14M5 12h14",
        compass: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM15.5 8.5l-2 5-5 2 2-5z",
        chevron: "m6 9 6 6 6-6",
        close: "M6 6l12 12M18 6 6 18",
        mic: "M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5 11a7 7 0 0 0 14 0M12 18v3",
        headphones: "M4 15v-3a8 8 0 0 1 16 0v3M4 14h3v6H5a1 1 0 0 1-1-1zM20 14h-3v6h2a1 1 0 0 0 1-1z",
        cog: "M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.2 2.2M16.2 16.2l2.2 2.2M5.6 18.4l2.2-2.2M16.2 7.8l2.2-2.2",
        people: "M9 5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM2.5 20a6.5 6.5 0 0 1 13 0M16 5.5a3.5 3.5 0 0 1 0 6.5M18 14.5a6.5 6.5 0 0 1 3.5 5.5",
        bell: "M6 10a6 6 0 0 1 12 0c0 6 2 7 2 7H4s2-1 2-7M10 20a2 2 0 0 0 4 0",
        pin: "M9 3h6l-1 6 4 4H6l4-4zM12 13v8",
        inbox: "M4 5h16v14H4zM4 13h5l1 2h4l1-2h5",
        smile: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM8.5 14a4 4 0 0 0 7 0M9 9.5v.5M15 9.5v.5",
        gift: "M4 10h16v10H4zM3 7h18v3H3zM12 7v13M12 7S9 2 7 4s5 3 5 3 3-5 5-3-5 3-5 3",
        dots: "M6 12h.01M12 12h.01M18 12h.01",
        reply: "M10 6 4 12l6 6M4 12h10a6 6 0 0 1 6 6",
        menu: "M4 6h16M4 12h16M4 18h16"
    };

    const svgEl = (tag, attrs) => {
        const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
        for (const key in attrs) node.setAttribute(key, attrs[key]);
        return node;
    };

    function icon(name, size = 20) {
        const svg = svgEl("svg", { viewBox: "0 0 24 24", width: size, height: size, "aria-hidden": "true" });
        svg.append(
            svgEl("path", {
                d: ICONS[name],
                fill: "none",
                stroke: "currentColor",
                "stroke-width": name === "dots" ? 3.5 : 2,
                "stroke-linecap": "round",
                "stroke-linejoin": "round"
            })
        );
        return svg;
    }

    /** el("div", "classes", { onclick, title, … }, ...children). Falsy children are skipped. */
    function el(tag, className, props, ...children) {
        const node = document.createElement(tag);
        if (className) node.className = className;
        for (const key in props) {
            if (props[key] === undefined) continue;
            if (key.startsWith("on")) node.addEventListener(key.slice(2), props[key]);
            else node.setAttribute(key, props[key]);
        }
        node.append(...children.flat(Infinity).filter(Boolean));
        return node;
    }

    /** A clickable element that also works from the keyboard */
    function press(tag, className, label, onpress, props, ...children) {
        return el(
            tag,
            className,
            {
                role: "button",
                tabindex: "0",
                "aria-label": label,
                onclick: onpress,
                onkeydown: e => {
                    if (e.target !== e.currentTarget || (e.key !== "Enter" && e.key !== " ")) return;
                    e.preventDefault();
                    onpress(e);
                },
                ...props
            },
            ...children
        );
    }

    // ---------- made-up people, servers and messages ----------

    const PEOPLE = {
        you: {
            name: "You",
            color: "#8b5cf6",
            status: "online",
            role: "Crew",
            about: "Just looking at a theme.",
            activity: "Trying on themes"
        },
        juniper: {
            name: "juniper",
            color: "#e2458c",
            status: "online",
            role: "Crew",
            about: "Grows too many tomatoes.",
            activity: "Watering the plants"
        },
        marlow: {
            name: "Marlow",
            color: "#1f9a66",
            status: "online",
            role: "Helper",
            about: "Ask me about sourdough.",
            activity: "Listening to rain sounds"
        },
        pixel: {
            name: "pixel.pea",
            color: "#f0a020",
            status: "idle",
            role: "Helper",
            about: "Draws tiny frogs.",
            activity: "brb, tea"
        },
        otto: {
            name: "Otto",
            color: "#3b82f6",
            status: "dnd",
            role: "Member",
            about: "Trains, mostly.",
            activity: "Building a model railway"
        },
        wren: { name: "wren", color: "#14b8a6", status: "online", role: "Member", about: "Night owl." },
        basil: { name: "Basil", color: "#ef4444", status: "offline", role: "Member", about: "Back on Monday." },
        toast: {
            name: "ToastBot",
            color: "#6366f1",
            status: "online",
            role: "Member",
            about: "Beep. Toast is ready.",
            bot: true
        }
    };
    for (const id in PEOPLE) PEOPLE[id].id = id;

    const ROLE_COLORS = { Crew: "#e879a8", Helper: "#4fb58a" };

    const msg = (by, time, ...parts) => ({ by, time, parts });

    const SERVERS = [
        {
            id: "garden",
            name: "Greenhouse Club",
            short: "GC",
            color: "#1f9a66",
            members: ["juniper", "you", "marlow", "pixel", "otto", "wren", "toast", "basil"],
            groups: [
                {
                    name: "Welcome",
                    channels: [
                        {
                            id: "rules",
                            name: "house-rules",
                            topic: "Short ones, promise",
                            messages: [
                                msg(
                                    "juniper",
                                    "9:02 AM",
                                    { heading: "House rules" },
                                    "Be kind, label your seedlings and close the door behind you."
                                ),
                                msg("juniper", "9:03 AM", {
                                    quote: "If the cat is asleep in a pot, that pot is taken."
                                })
                            ]
                        },
                        {
                            id: "news",
                            name: "announcements",
                            topic: "News from the crew",
                            unread: true,
                            messages: [
                                msg(
                                    "juniper",
                                    "Yesterday at 4:20 PM",
                                    "Seed swap is this Saturday. Bring envelopes!",
                                    {
                                        embed: {
                                            by: "Greenhouse Club",
                                            title: "Seed swap, Saturday at 2",
                                            text: "Tomatoes, beans, and one mystery squash nobody will admit to growing.",
                                            fields: [
                                                ["Where", "The big table"],
                                                ["Bring", "Envelopes and a pen"]
                                            ]
                                        }
                                    },
                                    {
                                        reactions: [
                                            ["🌱", 12, true],
                                            ["🍅", 7]
                                        ]
                                    }
                                )
                            ]
                        }
                    ]
                },
                {
                    name: "Chatter",
                    channels: [
                        {
                            id: "general",
                            name: "general",
                            topic: "Plants, snacks and everything else",
                            typing: "Marlow",
                            messages: [
                                msg("marlow", "10:14 AM", "Morning all! The basil finally sprouted."),
                                msg("marlow", "10:14 AM", "Only took three weeks and a pep talk."),
                                msg(
                                    "pixel",
                                    "10:17 AM",
                                    { reply: ["marlow", "Only took three weeks and a pep talk."] },
                                    "what did you say to it",
                                    {
                                        reactions: [
                                            ["😂", 4, true],
                                            ["🌿", 2]
                                        ]
                                    }
                                ),
                                msg(
                                    "otto",
                                    "10:21 AM",
                                    "Here's the watering script I mentioned:",
                                    {
                                        code: "for (const plant of shelf) {\n    if (plant.soil < 0.3) water(plant);\n}"
                                    },
                                    [
                                        "Run it with ",
                                        { inline: "npm run water" },
                                        " and read ",
                                        { link: "the notes" },
                                        " first."
                                    ]
                                ),
                                { divider: "New" },
                                msg(
                                    "juniper",
                                    "10:32 AM",
                                    [
                                        { mention: "you" },
                                        " could you pick the photo for the poster? It's between the frog and the fern."
                                    ],
                                    { mentioned: true }
                                ),
                                msg("wren", "10:35 AM", [
                                    "Spoiler: ",
                                    { spoiler: "it's the frog" },
                                    ". It's always the frog."
                                ]),
                                msg("toast", "10:36 AM", {
                                    embed: {
                                        by: "ToastBot",
                                        title: "Today in the greenhouse",
                                        text: "Sunny until four, then a light drizzle. Vents are open.",
                                        fields: [
                                            ["Inside", "24°C"],
                                            ["Humidity", "61%"]
                                        ]
                                    }
                                })
                            ]
                        },
                        {
                            id: "photos",
                            name: "plant-photos",
                            topic: "Proof or it didn't grow",
                            mentions: 2,
                            messages: [
                                msg(
                                    "pixel",
                                    "Yesterday at 6:41 PM",
                                    "New leaf! Look at it!",
                                    { picture: true },
                                    {
                                        reactions: [
                                            ["💚", 9],
                                            ["📸", 3, true]
                                        ]
                                    }
                                ),
                                msg("you", "Yesterday at 6:50 PM", "That is an excellent leaf.")
                            ]
                        }
                    ]
                },
                {
                    name: "Voice",
                    channels: [
                        { id: "potting", name: "Potting bench", voice: ["marlow", "wren"] },
                        { id: "quiet", name: "Quiet corner", voice: [] }
                    ]
                }
            ]
        },
        {
            id: "trains",
            name: "Tiny Trains",
            short: "TT",
            color: "#3b82f6",
            unread: true,
            members: ["otto", "wren", "you", "basil"],
            groups: [
                {
                    name: "Platform 1",
                    channels: [
                        {
                            id: "layouts",
                            name: "layouts",
                            topic: "Show us your track",
                            messages: [
                                msg("otto", "8:30 AM", "The tunnel is in. It only collapsed twice."),
                                msg(
                                    "wren",
                                    "8:34 AM",
                                    { reply: ["otto", "The tunnel is in. It only collapsed twice."] },
                                    "Third time's a landslide."
                                )
                            ]
                        },
                        {
                            id: "timetable",
                            name: "timetable",
                            topic: "Who's hosting next",
                            messages: [
                                msg(
                                    "otto",
                                    "Monday at 7:00 PM",
                                    "Next meetup is at mine. Mind the gap (there's a gap)."
                                )
                            ]
                        }
                    ]
                },
                { name: "Voice", channels: [{ id: "signal", name: "Signal box", voice: ["otto"] }] }
            ]
        },
        {
            id: "books",
            name: "Late Night Book Club",
            short: "LB",
            color: "#a855f7",
            mentions: 3,
            members: ["wren", "marlow", "juniper", "you"],
            groups: [
                {
                    name: "Reading",
                    channels: [
                        {
                            id: "this-month",
                            name: "this-month",
                            topic: "No spoilers past chapter 9",
                            messages: [
                                msg("wren", "11:48 PM", "I said one chapter. It's now chapter eleven."),
                                msg("marlow", "11:52 PM", [
                                    "The lighthouse keeper is ",
                                    { spoiler: "the sister" },
                                    " and I'm not okay."
                                ])
                            ]
                        }
                    ]
                }
            ]
        }
    ];

    const DMS = [
        {
            id: "dm-juniper",
            with: "juniper",
            messages: [
                msg("juniper", "10:40 AM", "So... frog or fern?"),
                msg("you", "10:41 AM", "Frog. Obviously."),
                msg("juniper", "10:41 AM", "Knew it. Thank you!", { reactions: [["🐸", 1, true]] })
            ]
        },
        {
            id: "dm-otto",
            with: "otto",
            messages: [msg("otto", "Sunday at 3:12 PM", "Do you still have that tiny bridge?")]
        },
        {
            id: "dm-pixel",
            with: "pixel",
            messages: [
                msg("pixel", "Friday at 9:05 PM", "sent you a frog"),
                msg("you", "Friday at 9:06 PM", "Best post all week.")
            ]
        }
    ];

    // ---------- state ----------

    const state = {
        server: SERVERS[0],
        channel: SERVERS[0].groups[1].channels[0],
        home: false,
        members: true,
        sidebar: false,
        muted: false,
        deafened: false,
        settings: null,
        light: false,
        collapsed: new Set(),
        switches: { sounds: true, badges: true, previews: false, compact: false, animate: true },
        volume: 70
    };

    const app = document.getElementById("app-mount");
    const find = selector => document.querySelector(selector);
    // The frame has no origin of its own, so the page checks the sender's window instead
    const send = (type, data) => parent.postMessage({ source: "rustcord-theme-preview", type, ...data }, "*");

    // ---------- shared pieces ----------

    const pictureOf = ({ color }) =>
        `data:image/svg+xml,${encodeURIComponent(
            `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><rect width="40" height="40" fill="${color}"/><g fill="#fff" fill-opacity=".9"><circle cx="20" cy="16" r="7"/><path d="M6 40a14 14 0 0 1 28 0"/></g></svg>`
        )}`;

    function face(p, size, withStatus) {
        return el(
            "div",
            "wrapper_XpIUHy r-face",
            { role: "img", "aria-label": `${p.name}, ${p.status}`, style: `width:${size}px;height:${size}px` },
            el("img", "avatar_XpIUHy r-face-img", { src: pictureOf(p), alt: "" }),
            withStatus && el("span", `status_XpIUHy pointerEvents_XpIUHy r-dot r-dot-${p.status}`)
        );
    }

    const toast = el("div", "toast_preview r-toast", { role: "status" });
    let toastTimer;
    function notify(text) {
        toast.textContent = text;
        toast.classList.add("r-on");
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => toast.classList.remove("r-on"), 2200);
    }
    const noop = () => notify("That does nothing in the preview");

    const TOP_ICON = "iconWrapper_ybUK7Z clickable_ybUK7Z";
    const iconPress = (name, label, onpress = noop, className = TOP_ICON) =>
        press("div", `${className} r-icon`, label, onpress, { title: label }, icon(name));

    // ---------- popouts and menus ----------

    let floating;
    let opener;

    function closeFloating(refocus) {
        if (!floating) return false;
        floating.remove();
        floating = undefined;
        if (refocus) opener?.focus?.();
        return true;
    }

    function float(node, x, y) {
        closeFloating();
        opener = document.activeElement;
        floating = el("div", "layer_VVADeK r-layer", null, node);
        find(".r-layers-top").append(floating);
        const { width, height } = floating.getBoundingClientRect();
        floating.style.left = `${Math.max(8, Math.min(x, innerWidth - width - 8))}px`;
        floating.style.top = `${Math.max(8, Math.min(y, innerHeight - height - 8))}px`;
        floating.querySelector("[tabindex]")?.focus({ preventScroll: true });
    }

    /** Items are [label, action, danger], or null for a line */
    function openMenu(e, items) {
        e.preventDefault();
        e.stopPropagation();
        const box = e.currentTarget.getBoundingClientRect();
        const [x, y] = e.type === "contextmenu" ? [e.clientX, e.clientY] : [box.left, box.bottom + 4];

        const menu = el("div", "menu_M3qk4j r-menu", { role: "menu" });
        for (const item of items) {
            if (!item) {
                menu.append(el("div", "separator_M3qk4j r-menu-line", { role: "separator" }));
                continue;
            }
            const [label, action = noop, danger] = item;
            menu.append(
                press(
                    "div",
                    `item_M3qk4j labelContainer_M3qk4j ${danger ? "colorDanger_M3qk4j" : "colorDefault_M3qk4j"} r-menu-row${danger ? " r-danger" : ""}`,
                    label,
                    () => {
                        closeFloating(true);
                        action();
                    },
                    { role: "menuitem" },
                    el("div", "label_M3qk4j", null, label)
                )
            );
        }
        menu.addEventListener("keydown", event => {
            const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
            if (!step) return;
            event.preventDefault();
            const rows = [...menu.querySelectorAll("[role=menuitem]")];
            rows[(rows.indexOf(document.activeElement) + step + rows.length) % rows.length].focus();
        });
        float(menu, x, y);
    }

    function openProfile(anchor, p) {
        const box = anchor.getBoundingClientRect();
        const message = el("input", "input_preview r-field", {
            placeholder: `Message @${p.name}`,
            "aria-label": `Message ${p.name}`
        });
        message.addEventListener("keydown", event => {
            if (event.key !== "Enter" || !message.value.trim()) return;
            const dm = DMS.find(d => d.with === p.id);
            dm?.messages.push(msg("you", "Just now", message.value.trim()));
            openDm(dm);
        });

        const part = (label, ...children) =>
            el("div", "section_preview r-profile-part", null, el("h2", "r-tiny", null, label), ...children);

        const card = el(
            "div",
            "outer_P1YEjQ userPopout_preview user-profile-popout r-profile",
            { role: "dialog", "aria-label": `${p.name}'s profile` },
            el(
                "div",
                "inner_P1YEjQ",
                null,
                el("div", "banner_preview r-banner", { style: `background:${p.color}` }),
                el("div", "r-profile-face", null, face(p, 80, true)),
                el(
                    "div",
                    "body_preview r-profile-body",
                    null,
                    el("div", "nickname_preview r-profile-who", { tabindex: "-1" }, p.name),
                    el("div", "userTag_preview r-sub", null, `@${p.id}`),
                    p.activity && el("div", "customStatus_preview r-bubble", null, p.activity),
                    part("About me", el("div", "markup_ku1OHH", null, p.about)),
                    part(
                        "Role",
                        el(
                            "span",
                            "role_preview r-role",
                            null,
                            el("i", "roleCircle_preview", { style: `background:${ROLE_COLORS[p.role] ?? "#9ca3af"}` }),
                            p.role
                        )
                    ),
                    p.id !== "you" && message
                )
            )
        );
        float(card, box.right + 320 > innerWidth ? box.left - 316 : box.right + 12, box.top - 20);
    }

    const profileOf = p => e => {
        e.stopPropagation();
        openProfile(e.currentTarget, p);
    };

    const userMenu = p => e => {
        const anchor = e.currentTarget;
        openMenu(e, [
            ["Profile", () => openProfile(anchor, p)],
            ["Message", () => openDm(DMS.find(d => d.with === p.id))],
            null,
            ["Mute"],
            ["Block", noop, true]
        ]);
    };

    // ---------- servers ----------

    function serverRow({ label, on, unread, mentions, onpress, color, content }) {
        const size = on ? " r-tall" : unread || mentions ? " r-small" : "";
        return el(
            "div",
            "listItem_preview r-server",
            null,
            el(
                "div",
                "pill_preview wrapper_preview r-pill",
                { "aria-hidden": "true" },
                el("span", `item_preview r-pill-bar${size}`)
            ),
            press(
                "div",
                `wrapper_JJ-hgR childWrapper_JJ-hgR${on ? " selected_JJ-hgR" : ""} r-blob${on ? " r-blob-on" : ""}`,
                label,
                onpress,
                {
                    role: "treeitem",
                    title: label,
                    "aria-selected": String(!!on),
                    style: color && `background:${color};color:#fff`
                },
                content
            ),
            mentions &&
                el(
                    "div",
                    "numberBadge_preview badge_preview r-count",
                    { "aria-label": `${mentions} mentions` },
                    String(mentions)
                )
        );
    }

    function renderServers() {
        const round = name => el("div", "circleIconButton_g8YUxD r-green", null, icon(name, 22));
        return el(
            "nav",
            "wrapper_5dqHTG guilds_pog62O r-servers",
            { "aria-label": "Servers" },
            el(
                "ul",
                "tree_5dqHTG r-plain r-fill",
                { role: "tree", "aria-label": "Servers" },
                el(
                    "div",
                    "itemsContainer_5dqHTG r-fill",
                    null,
                    el(
                        "div",
                        "scroller_5dqHTG r-scroll r-server-list",
                        null,
                        serverRow({
                            label: "Direct Messages",
                            on: state.home,
                            onpress: openHome,
                            content: icon("smile", 26)
                        }),
                        el("div", "listItem_preview r-server", null, el("div", "guildSeparator_3WHVfy r-server-line")),
                        SERVERS.map(s =>
                            serverRow({
                                label: s.name,
                                on: !state.home && s === state.server,
                                unread: s.unread,
                                mentions: s.mentions,
                                onpress: () => openServer(s),
                                color: s.color,
                                content: el("div", "acronym_JJ-hgR", null, s.short)
                            })
                        ),
                        serverRow({ label: "Add a Server", onpress: noop, content: round("plus") }),
                        serverRow({ label: "Discover", onpress: noop, content: round("compass") })
                    )
                )
            )
        );
    }

    // ---------- channel list ----------

    function channelRow(channel) {
        const on = !state.home && channel === state.channel;
        const unread = channel.unread && !on;
        const voice = !!channel.voice;
        const mode = on ? "modeSelected_preview" : unread ? "modeUnread_preview" : "modeRead_preview";

        return [
            el(
                "li",
                `containerDefault_preview wrapper_preview r-plain${on ? " selected_preview" : ""}`,
                null,
                el(
                    "div",
                    `iconVisibility_preview ${mode} ${voice ? "typeVoice_preview" : "typeText_preview"} r-chan-wrap`,
                    null,
                    unread && el("div", "unread_preview r-chan-dot"),
                    press(
                        "a",
                        `link_preview mainContent_preview r-chan${on ? " r-chan-on" : ""}${unread ? " r-chan-new" : ""}`,
                        `${channel.name}${voice ? " (voice channel)" : ""}`,
                        () => (voice ? joinVoice(channel) : openChannel(channel)),
                        {
                            role: "link",
                            "aria-current": on ? "page" : undefined,
                            "data-selected": on ? "true" : undefined,
                            oncontextmenu: e =>
                                openMenu(e, [
                                    ["Mark As Read"],
                                    null,
                                    ["Mute Channel"],
                                    ["Notification Settings"],
                                    null,
                                    ["Copy Link"]
                                ])
                        },
                        el("div", "iconContainer_preview r-chan-icon", null, icon(voice ? "voice" : "hash", 18)),
                        el("div", "name_preview overflow_preview r-clip", null, channel.name),
                        !on &&
                            channel.mentions &&
                            el(
                                "div",
                                "numberBadge_preview badge_preview r-count r-count-in",
                                null,
                                String(channel.mentions)
                            )
                    )
                )
            ),
            voice &&
                el(
                    "ul",
                    "list_preview listDefault_preview r-plain r-voice",
                    { role: "group" },
                    channel.voice.map(id =>
                        press(
                            "li",
                            "voiceUser_preview clickable_preview r-voice-row",
                            PEOPLE[id].name,
                            profileOf(PEOPLE[id]),
                            null,
                            el(
                                "div",
                                "content_preview r-row",
                                null,
                                face(PEOPLE[id], 22),
                                el("div", "username_preview usernameFont_preview r-clip", null, PEOPLE[id].name)
                            )
                        )
                    )
                )
        ];
    }

    function joinVoice(channel) {
        const leaving = channel.voice.includes("you");
        for (const { channels } of state.server.groups) {
            for (const c of channels) c.voice = c.voice?.filter(id => id !== "you");
        }
        if (!leaving) channel.voice.push("you");
        render();
    }

    function renderChannels() {
        const { server } = state;
        return el(
            "nav",
            "container_preview r-column",
            { "aria-label": `${server.name} channels` },
            press(
                "div",
                "container_XH4OpX clickable_XH4OpX r-server-head",
                `${server.name}, server actions`,
                e =>
                    openMenu(e, [
                        ["Invite People"],
                        ["Server Settings"],
                        ["Create Channel"],
                        null,
                        ["Notification Settings"],
                        ["Privacy Settings"],
                        null,
                        ["Leave Server", noop, true]
                    ]),
                { "aria-haspopup": "menu" },
                el(
                    "header",
                    "header_XH4OpX r-row r-grow",
                    null,
                    el(
                        "div",
                        "headerContent_XH4OpX primaryInfo_XH4OpX r-row r-grow",
                        null,
                        el("h2", "name_XH4OpX r-clip", null, server.name)
                    ),
                    icon("chevron", 18)
                )
            ),
            el(
                "div",
                "scroller_preview r-scroll r-channels",
                null,
                el(
                    "ul",
                    "content_preview r-plain",
                    { "aria-label": "Channels" },
                    server.groups.map(group => {
                        const key = `${server.id}/${group.name}`;
                        const closed = state.collapsed.has(key);
                        return [
                            el(
                                "li",
                                "containerDefault_preview r-plain",
                                null,
                                press(
                                    "div",
                                    "wrapper_preview clickable_preview r-group",
                                    `${group.name} category`,
                                    () => {
                                        if (closed) state.collapsed.delete(key);
                                        else state.collapsed.add(key);
                                        render();
                                    },
                                    { "aria-expanded": String(!closed) },
                                    el("h3", "name_preview container_preview", null, group.name),
                                    el("span", `icon_preview${closed ? " r-turned" : ""}`, null, icon("chevron", 12))
                                )
                            ),
                            !closed && group.channels.map(channelRow)
                        ];
                    })
                )
            )
        );
    }

    function renderDms() {
        const row = (label, on, onpress, oncontextmenu, ...children) =>
            el(
                "li",
                "channel_zln_tS container_preview dm_zln_tS r-plain",
                null,
                press(
                    "div",
                    `interactive_zln_tS${on ? " interactiveSelected_zln_tS selected_preview" : ""} r-chan r-dm${on ? " r-chan-on" : ""}`,
                    label,
                    onpress,
                    { role: "link", oncontextmenu },
                    ...children
                )
            );

        return el(
            "nav",
            "privateChannels_preview r-column",
            { "aria-label": "Direct messages" },
            el(
                "div",
                "searchBar_preview r-dm-search",
                null,
                press(
                    "button",
                    "searchBarComponent_preview r-find",
                    "Find or start a conversation",
                    noop,
                    { type: "button" },
                    "Find or start a conversation"
                )
            ),
            el(
                "div",
                "scroller_Bce46W r-scroll r-channels",
                null,
                el(
                    "ul",
                    "content_preview r-plain",
                    null,
                    row(
                        "Friends",
                        !state.channel,
                        openHome,
                        undefined,
                        icon("people", 22),
                        el("div", "name_TBNqol", null, "Friends")
                    ),
                    el(
                        "h2",
                        "privateChannelsHeaderContainer_Bce46W r-group",
                        null,
                        el("span", "headerText_Bce46W", null, "Direct Messages")
                    ),
                    DMS.map(dm => {
                        const p = PEOPLE[dm.with];
                        return row(
                            `${p.name} (direct message)`,
                            dm === state.channel,
                            () => openDm(dm),
                            userMenu(p),
                            el(
                                "div",
                                "layout_TBNqol avatarWithText_zln_tS r-row r-grow",
                                null,
                                el("div", "avatar_TBNqol", null, face(p, 32, true)),
                                el(
                                    "div",
                                    "content_TBNqol r-grow",
                                    null,
                                    el(
                                        "div",
                                        "nameAndDecorators_TBNqol",
                                        null,
                                        el("div", "name_TBNqol r-clip", null, p.name)
                                    ),
                                    p.activity &&
                                        el("div", "subText_TBNqol subtext_zln_tS r-sub r-clip", null, p.activity)
                                )
                            )
                        );
                    })
                )
            )
        );
    }

    function renderPanels() {
        const { you } = PEOPLE;
        const control = (name, label, key) =>
            iconPress(
                name,
                label,
                () => {
                    state[key] = !state[key];
                    render();
                },
                `button_preview lookBlank_preview${state[key] ? " r-off" : ""}`
            );

        return el(
            "section",
            "panels_pog62O r-panels",
            { "aria-label": "User area" },
            el(
                "div",
                "container_g6VwXp r-me",
                null,
                press(
                    "div",
                    "avatarWrapper_g6VwXp accountPopoutButtonWrapper_g6VwXp r-row r-grow r-me-who",
                    "Your profile",
                    profileOf(you),
                    null,
                    el("div", "avatar_g6VwXp", null, face(you, 32, true)),
                    el(
                        "div",
                        "nameTag_g6VwXp canCopy_g6VwXp r-grow",
                        null,
                        el("div", "panelTitleContainer_g6VwXp r-clip r-strong", null, you.name),
                        el(
                            "div",
                            "panelSubtextContainer_g6VwXp r-sub r-clip",
                            null,
                            state.deafened ? "Deafened" : state.muted ? "Muted" : "Online"
                        )
                    )
                ),
                el(
                    "div",
                    "buttons_g6VwXp r-row",
                    null,
                    control("mic", state.muted ? "Unmute" : "Mute", "muted"),
                    control("headphones", state.deafened ? "Undeafen" : "Deafen", "deafened"),
                    iconPress(
                        "cog",
                        "User Settings",
                        () => openSettings("My Account"),
                        "button_preview lookBlank_preview"
                    )
                )
            )
        );
    }

    // ---------- messages ----------

    function inline(part) {
        if (typeof part === "string") return part;
        if (part.inline) return el("code", "inline", null, part.inline);
        if (part.link)
            return press(
                "a",
                "anchor_preview anchorUnderlineOnHover_preview r-anchor",
                part.link,
                noop,
                { role: "link" },
                part.link
            );
        if (part.mention) {
            const p = PEOPLE[part.mention];
            return press(
                "span",
                "mention wrapper_preview interactive r-ping",
                `@${p.name}`,
                profileOf(p),
                null,
                `@${p.name}`
            );
        }
        return press(
            "span",
            "spoilerContent_0_7_Rr spoilerMarkdownContent_0_7_Rr hidden_0_7_Rr r-secret",
            "Spoiler",
            e => e.currentTarget.classList.remove("hidden_0_7_Rr", "r-secret"),
            null,
            el("span", "obscuredTextContent_0_7_Rr", null, part.spoiler)
        );
    }

    function reaction(data) {
        const [emoji, count, mine] = data;
        const node = press(
            "div",
            `reaction_preview${mine ? " reactionMe_preview" : ""} r-react${mine ? " r-react-on" : ""}`,
            `${emoji}, ${count}`,
            () => {
                data[1] += mine ? -1 : 1;
                data[2] = !mine;
                const next = reaction(data);
                node.replaceWith(next);
                next.focus();
            },
            { "aria-pressed": String(!!mine) },
            el(
                "div",
                "reactionInner_preview r-row",
                null,
                el("span", "", null, emoji),
                el("div", "reactionCount_preview", null, String(count))
            )
        );
        return node;
    }

    function block(part) {
        if (typeof part === "string" || Array.isArray(part))
            return el("div", "r-para", null, [part].flat().map(inline));
        if (part.heading) return el("h1", "r-md-head", null, part.heading);
        if (part.quote) {
            return el(
                "div",
                "blockquoteContainer_ku1OHH r-quote",
                null,
                el("div", "blockquoteDivider_ku1OHH r-quote-bar"),
                el("blockquote", "", null, part.quote)
            );
        }
        if (part.code) {
            return el(
                "pre",
                "",
                null,
                el(
                    "div",
                    "codeContainer_ku1OHH codeBlockContainer_preview",
                    null,
                    el("code", "hljs scrollbarGhostHairline_preview", null, part.code)
                )
            );
        }
    }

    function extra(part) {
        if (part.reactions)
            return el("div", "reactions_preview r-row r-reacts", { role: "group" }, part.reactions.map(reaction));
        if (part.picture)
            return el("div", "imageContainer_preview r-photo", { role: "img", "aria-label": "A new leaf" }, "🌿");
        if (!part.embed) return;

        const { by, title, text, fields } = part.embed;
        return el(
            "article",
            "embedWrapper_preview embedFull_XyW1ZT embed_XyW1ZT markup_ku1OHH r-emb",
            null,
            el(
                "div",
                "grid_XyW1ZT r-emb-grid",
                null,
                el("div", "embedAuthor_XyW1ZT r-emb-by", null, el("span", "embedAuthorName_XyW1ZT", null, by)),
                el(
                    "div",
                    "embedTitle_XyW1ZT r-emb-head",
                    null,
                    press("a", "anchor_preview embedTitleLink_XyW1ZT r-anchor", title, noop, { role: "link" }, title)
                ),
                el("div", "embedDescription_XyW1ZT", null, text),
                el(
                    "div",
                    "embedFields_XyW1ZT r-emb-parts",
                    null,
                    fields.map(([name, value]) =>
                        el(
                            "div",
                            "embedField_XyW1ZT",
                            null,
                            el("div", "embedFieldName_XyW1ZT r-strong", null, name),
                            el("div", "embedFieldValue_XyW1ZT", null, value)
                        )
                    )
                )
            )
        );
    }

    const isBody = part => typeof part === "string" || Array.isArray(part) || part.heading || part.quote || part.code;
    const focusInput = () => find(".r-type")?.focus();

    function messageMenu(message) {
        return e =>
            openMenu(e, [
                ["Add Reaction"],
                ["Reply", focusInput],
                ["Pin Message"],
                ["Mark Unread"],
                null,
                [
                    "Delete Message",
                    () => {
                        state.channel.messages = state.channel.messages.filter(m => m !== message);
                        render();
                    },
                    true
                ]
            ]);
    }

    function messageRow(message, previous) {
        const p = PEOPLE[message.by];
        const reply = message.parts.find(part => part.reply)?.reply;
        const pinged = message.parts.some(part => part.mentioned);
        const first = reply || previous?.by !== message.by;
        const extras = message.parts.map(part => extra(part)).filter(Boolean);

        const header = [
            el("img", "avatar_2i8Bfm clickable_2i8Bfm r-msg-face", {
                src: pictureOf(p),
                alt: "",
                onclick: profileOf(p),
                oncontextmenu: userMenu(p)
            }),
            el(
                "h3",
                "header_2i8Bfm r-msg-head",
                null,
                el(
                    "span",
                    "headerText_2i8Bfm",
                    null,
                    press(
                        "span",
                        "username_2i8Bfm clickable_2i8Bfm r-who",
                        p.name,
                        profileOf(p),
                        { style: ROLE_COLORS[p.role] && `color:${ROLE_COLORS[p.role]}` },
                        p.name
                    )
                ),
                p.bot && el("span", "botTag_2i8Bfm r-app", null, "APP"),
                el("span", "timestamp_2i8Bfm timestampInline_2i8Bfm r-when", null, el("time", "", null, message.time))
            )
        ];

        return el(
            "li",
            "messageListItem_preview r-plain",
            null,
            el(
                "div",
                `message_preview cozyMessage_preview ${first ? "groupStart_preview " : ""}wrapper_2i8Bfm cozy_2i8Bfm zalgo_2i8Bfm${pinged ? " mentioned_preview" : ""} r-msg${first ? " r-first" : ""}${pinged ? " r-pinged" : ""}`,
                { role: "article", oncontextmenu: messageMenu(message) },
                reply &&
                    el(
                        "div",
                        "repliedMessage_2i8Bfm r-replied",
                        null,
                        face(PEOPLE[reply[0]], 16),
                        el("span", "username_2i8Bfm r-strong", null, PEOPLE[reply[0]].name),
                        el("div", "repliedTextPreview_2i8Bfm clickable_2i8Bfm r-clip", null, reply[1])
                    ),
                el(
                    "div",
                    "contents_2i8Bfm",
                    null,
                    first
                        ? header
                        : el(
                              "span",
                              "timestamp_2i8Bfm timestampVisibleOnHover_2i8Bfm r-side-time",
                              null,
                              el("time", "", null, message.time.replace(/^.* at /, ""))
                          ),
                    el(
                        "div",
                        "markup_ku1OHH messageContent_2i8Bfm r-text",
                        null,
                        message.parts.filter(isBody).map(block)
                    )
                ),
                extras.length > 0 && el("div", "container_preview r-extras", null, extras),
                el(
                    "div",
                    "buttonContainer_preview r-hover",
                    null,
                    el(
                        "div",
                        "buttons_preview container_preview r-row r-hover-bar",
                        { role: "group", "aria-label": "Message Actions" },
                        iconPress("smile", "Add Reaction", noop, "hoverBarButton_preview button_preview"),
                        iconPress("reply", "Reply", focusInput, "hoverBarButton_preview button_preview"),
                        iconPress("dots", "More", messageMenu(message), "hoverBarButton_preview button_preview")
                    )
                )
            )
        );
    }

    function renderMessages() {
        let previous;
        const rows = state.channel.messages.map(message => {
            if (message.divider) {
                previous = undefined;
                return el(
                    "div",
                    "divider_4TfzT5 isUnread_4TfzT5 hasContent_4TfzT5 r-new",
                    { role: "separator" },
                    el("span", "content_4TfzT5 unreadPill_4TfzT5", null, message.divider)
                );
            }
            const row = messageRow(message, previous);
            previous = message;
            return row;
        });

        return el(
            "div",
            "messagesWrapper_8AE1Qq group-spacing-16 r-msgs",
            null,
            el(
                "div",
                "scroller_8AE1Qq customTheme_preview auto_preview r-scroll r-msg-scroll",
                { tabindex: "0", role: "group", "aria-label": "Messages" },
                el(
                    "div",
                    "scrollerContent_8AE1Qq content_preview",
                    null,
                    el("ol", "scrollerInner_Xe75gx r-plain", null, rows, el("div", "scrollerSpacer_8AE1Qq r-gap"))
                )
            )
        );
    }

    function renderInput(place) {
        const box = el("textarea", "textArea_2x8-Qn slateTextArea_q99V_- r-type", {
            rows: "1",
            placeholder: `Message ${place}`,
            "aria-label": `Message ${place}`
        });
        box.addEventListener("keydown", e => {
            if (e.key !== "Enter" || e.shiftKey) return;
            e.preventDefault();
            const text = box.value.trim();
            if (!text) return;
            state.channel.messages.push(msg("you", "Just now", text.slice(0, 500)));
            lastPlace = undefined;
            render();
            focusInput();
        });

        const { typing } = state.channel;
        return el(
            "form",
            "form_z_gUBg r-form",
            { onsubmit: e => e.preventDefault() },
            el(
                "div",
                "channelTextArea_z_gUBg channelTextArea_2x8-Qn r-input",
                null,
                el(
                    "div",
                    "scrollableContainer_2x8-Qn themedBackground_2x8-Qn r-input-box",
                    null,
                    el(
                        "div",
                        "inner_2x8-Qn sansAttachButton_2x8-Qn r-row",
                        null,
                        el(
                            "div",
                            "attachWrapper_2x8-Qn",
                            null,
                            iconPress("plus", "Add a file", noop, "attachButton_2x8-Qn")
                        ),
                        box,
                        el(
                            "div",
                            "buttons_2x8-Qn r-row",
                            null,
                            iconPress("gift", "Gift", noop, "button_preview"),
                            iconPress("smile", "Emoji", noop, "emojiButton_2x8-Qn button_preview")
                        )
                    )
                )
            ),
            el(
                "div",
                "typing_z_gUBg base_z_gUBg r-typing",
                null,
                typing && el("span", "ellipsis_preview r-dots", null, el("i"), el("i"), el("i")),
                typing && el("span", "text_z_gUBg", null, el("strong", "", null, typing), " is typing…")
            )
        );
    }

    function memberRow(p) {
        const offline = p.status === "offline";
        return press(
            "div",
            `member_86es0b member_Iy0c7A container_preview clickable_preview${offline ? " offline_Iy0c7A" : ""} r-member`,
            p.name,
            profileOf(p),
            { role: "listitem", oncontextmenu: userMenu(p) },
            el(
                "div",
                "memberInner_Iy0c7A layout_TBNqol r-row",
                null,
                el("div", "avatar_TBNqol", null, face(p, 32, !offline)),
                el(
                    "div",
                    "content_TBNqol r-grow",
                    null,
                    el(
                        "div",
                        "nameAndDecorators_TBNqol r-row",
                        null,
                        el(
                            "span",
                            "name_TBNqol username_Iy0c7A r-clip",
                            { style: ROLE_COLORS[p.role] && `color:${ROLE_COLORS[p.role]}` },
                            p.name
                        ),
                        p.bot && el("span", "botTag_Iy0c7A r-app", null, "APP")
                    ),
                    p.activity && el("div", "subText_TBNqol r-sub r-clip", null, p.activity)
                )
            )
        );
    }

    function renderMembers() {
        const groups = {};
        for (const id of state.server.members) {
            const p = PEOPLE[id];
            (groups[p.status === "offline" ? "Offline" : p.role] ??= []).push(p);
        }
        return el(
            "div",
            "container_86es0b r-members-wrap",
            null,
            el(
                "aside",
                "membersWrap_86es0b r-members",
                { "aria-label": "Members" },
                el(
                    "div",
                    "members_86es0b r-scroll r-members-list",
                    { role: "list" },
                    Object.entries(groups).map(([role, people]) => [
                        el(
                            "h3",
                            "membersGroup_86es0b container_preview r-members-head",
                            null,
                            `${role} — ${people.length}`
                        ),
                        people.map(memberRow)
                    ])
                )
            )
        );
    }

    /** The bar above a chat or the friends list */
    function topBar(className, children, tools) {
        const burger = press(
            "div",
            "hamburger_ybUK7Z iconWrapper_ybUK7Z r-icon r-burger",
            "Show channels",
            () => {
                state.sidebar = true;
                render();
            },
            null,
            icon("menu")
        );
        return el(
            "section",
            `${className} container_ybUK7Z themed_ybUK7Z r-top`,
            { "aria-label": "Channel header" },
            el(
                "div",
                "upperContainer_ybUK7Z r-row r-grow",
                null,
                burger,
                el("div", "children_ybUK7Z r-row r-grow", null, children),
                tools && el("div", "toolbar_ybUK7Z r-row", null, tools)
            )
        );
    }

    function renderChat() {
        const dm = state.home && PEOPLE[state.channel.with];
        const place = dm ? `@${dm.name}` : `#${state.channel.name}`;
        const toggleMembers = () => {
            state.members = !state.members;
            render();
        };

        return el(
            "div",
            "chat_z_gUBg r-chat",
            null,
            el(
                "div",
                "subtitleContainer_z_gUBg",
                null,
                topBar(
                    "title_z_gUBg",
                    [
                        el("div", "iconWrapper_ybUK7Z r-top-icon", null, dm ? face(dm, 24, true) : icon("hash", 22)),
                        el(
                            "div",
                            "titleWrapper_ybUK7Z",
                            null,
                            el("h1", "title_ybUK7Z r-top-text r-clip", null, dm ? dm.name : state.channel.name)
                        ),
                        !dm && el("div", "divider_ybUK7Z r-top-line"),
                        !dm && el("div", "topic_ybUK7Z markup_ku1OHH r-topic r-clip", null, state.channel.topic)
                    ],
                    [
                        iconPress("bell", "Notification Settings"),
                        iconPress("pin", "Pinned Messages"),
                        !dm &&
                            iconPress(
                                "people",
                                state.members ? "Hide Member List" : "Show Member List",
                                toggleMembers,
                                `${TOP_ICON}${state.members ? " selected_ybUK7Z r-lit" : ""}`
                            ),
                        el(
                            "div",
                            "search_preview r-search",
                            null,
                            el("div", "searchBar_preview r-search-box", null, "Search")
                        )
                    ]
                )
            ),
            el(
                "div",
                "content_z_gUBg r-chat-row",
                null,
                el(
                    "main",
                    "chatContent_z_gUBg r-chat-main",
                    { "aria-label": place },
                    renderMessages(),
                    renderInput(place)
                ),
                !dm && state.members && renderMembers()
            )
        );
    }

    function renderFriends() {
        const tab = (label, className, selected) =>
            press(
                "div",
                `${className} r-tab`,
                label,
                selected ? () => {} : noop,
                { role: "tab", "aria-selected": String(selected) },
                label
            );

        return el(
            "main",
            "container_zrUwGA r-chat",
            { "aria-label": "Friends" },
            topBar("title_preview", [
                icon("people", 22),
                el("h1", "title_ybUK7Z r-top-text", null, "Friends"),
                el("div", "divider_ybUK7Z r-top-line"),
                el(
                    "div",
                    "tabBar_zrUwGA r-row",
                    { role: "tablist" },
                    tab("Online", "item_zrUwGA item_preview selected_preview r-tab-on", true),
                    tab("All", "item_zrUwGA item_preview", false),
                    tab("Add Friend", "addFriend_zrUwGA item_zrUwGA r-primary", false)
                )
            ]),
            el(
                "div",
                "tabBody_zrUwGA r-chat-row",
                null,
                el(
                    "div",
                    "peopleColumn_zrUwGA r-chat-main",
                    null,
                    el(
                        "div",
                        "searchBar_preview r-dm-search",
                        null,
                        el("input", "input_preview r-field", { placeholder: "Search", "aria-label": "Search friends" })
                    ),
                    el("h2", "title_preview r-group", null, `Online — ${DMS.length}`),
                    el(
                        "div",
                        "peopleList_preview r-scroll",
                        { role: "list" },
                        DMS.map(dm => {
                            const p = PEOPLE[dm.with];
                            return press(
                                "div",
                                "peopleListItem_preview r-friend",
                                p.name,
                                () => openDm(dm),
                                { role: "listitem", oncontextmenu: userMenu(p) },
                                face(p, 32, true),
                                el(
                                    "div",
                                    "r-grow",
                                    null,
                                    el("div", "username_preview r-strong", null, p.name),
                                    el("div", "subtext_preview r-sub r-clip", null, p.activity)
                                ),
                                iconPress("dots", "More", userMenu(p), "actionButton_preview")
                            );
                        })
                    )
                ),
                el(
                    "aside",
                    "nowPlayingColumn_zrUwGA r-now",
                    null,
                    el("h2", "header_preview r-now-head", null, "Active Now"),
                    el(
                        "div",
                        "itemCard_preview r-card r-row",
                        null,
                        face(PEOPLE.otto, 32, true),
                        el(
                            "div",
                            "r-grow",
                            null,
                            el("div", "r-strong", null, "Otto"),
                            el("div", "r-sub", null, PEOPLE.otto.activity)
                        )
                    )
                )
            )
        );
    }

    // ---------- settings ----------

    function toggle(key, label, note) {
        const on = state.switches[key];
        return el(
            "div",
            "container_VhFsFg r-setting",
            null,
            el(
                "div",
                "labelContainer_VhFsFg r-grow",
                null,
                el("div", "r-strong", null, label),
                note && el("div", "note_preview r-sub", null, note)
            ),
            press(
                "div",
                `switch_preview container_preview${on ? " checked_preview" : ""} r-switch${on ? " r-switch-on" : ""}`,
                label,
                () => {
                    state.switches[key] = !on;
                    render();
                },
                { role: "switch", "aria-checked": String(on) },
                el("span", "slider_preview r-knob")
            )
        );
    }

    const settingsButton = (label, className) =>
        press(
            "button",
            `button_preview lookFilled_preview ${className} r-press`,
            label,
            noop,
            { type: "button" },
            label
        );
    const subhead = text => el("h2", "r-tiny", null, text);

    const SETTINGS = {
        "My Account": () => [
            el(
                "div",
                "accountProfileCard_preview r-account",
                null,
                el("div", "banner_preview r-banner", { style: `background:${PEOPLE.you.color}` }),
                el(
                    "div",
                    "r-row r-account-row",
                    null,
                    face(PEOPLE.you, 64, true),
                    el("h2", "r-grow r-strong", null, PEOPLE.you.name),
                    settingsButton("Edit User Profile", "colorBrand_preview r-primary")
                )
            ),
            subhead("Email"),
            el("input", "input_preview r-field", { value: "you@example.com", "aria-label": "Email", readonly: "" }),
            el(
                "div",
                "r-row r-actions",
                null,
                settingsButton("Change Password", "r-second"),
                settingsButton("Delete Account", "colorRed_preview r-bad")
            )
        ],
        Appearance: () => [
            subhead("Theme"),
            el(
                "div",
                "group_oJuRbG",
                { role: "radiogroup", "aria-label": "Theme" },
                ["Dark", "Light"].map(label => {
                    const light = label === "Light";
                    const on = state.light === light;
                    return press(
                        "div",
                        `radioGroupOption_oJuRbG r-radio${on ? " r-radio-on" : ""}`,
                        label,
                        () => {
                            setLight(light);
                            render();
                            send("mode", { light });
                        },
                        { role: "radio", "aria-checked": String(on) },
                        el("span", "radioIndicator_oJuRbG r-radio-dot"),
                        label
                    );
                })
            ),
            toggle("compact", "Compact spacing", "Fit more messages on screen"),
            toggle("animate", "Play animated emoji")
        ],
        Notifications: () => [
            toggle("sounds", "Message sounds"),
            toggle("badges", "Unread badge", "Show a badge on the app icon"),
            toggle("previews", "Message previews")
        ],
        "Voice & Video": () => {
            const volume = el("input", "slider_p3RiOL r-range", {
                type: "range",
                min: "0",
                max: "100",
                value: String(state.volume),
                "aria-label": "Output volume"
            });
            volume.addEventListener("input", () => (state.volume = volume.value));
            return [
                subhead("Output volume"),
                volume,
                subhead("Input device"),
                el(
                    "select",
                    "select_preview r-field",
                    { "aria-label": "Input device" },
                    el("option", "", null, "Default"),
                    el("option", "", null, "Pretend microphone")
                )
            ];
        }
    };

    function renderSettings() {
        const row = (name, selected, onpress, className = "") =>
            press(
                "div",
                `item_6zZYhF themed_6zZYhF${selected ? " selected_6zZYhF r-chan-on" : ""} r-set-row ${className}`,
                name,
                onpress,
                { role: "tab", "aria-selected": String(selected) },
                name
            );

        return el(
            "div",
            "layer_Fd0FEH standardSidebarView_preview r-settings",
            { role: "dialog", "aria-label": "User Settings", "aria-modal": "true" },
            el(
                "div",
                "sidebarRegion_preview r-set-side",
                null,
                el(
                    "nav",
                    "side_6zZYhF r-set-nav",
                    { role: "tablist", "aria-orientation": "vertical" },
                    el("div", "header_6zZYhF r-tiny", null, "User Settings"),
                    Object.keys(SETTINGS).map(name => row(name, name === state.settings, () => openSettings(name))),
                    el("div", "separator_6zZYhF r-menu-line"),
                    row("Log Out", false, noop, "r-danger")
                )
            ),
            el(
                "div",
                "contentRegion_preview r-scroll r-set-main",
                null,
                el(
                    "main",
                    "contentColumn_preview r-set-col",
                    null,
                    el("h1", "r-set-head", null, state.settings),
                    SETTINGS[state.settings]()
                ),
                el(
                    "div",
                    "toolsContainer_preview r-set-close",
                    null,
                    press(
                        "div",
                        "closeButton_preview r-close",
                        "Close settings",
                        closeSettings,
                        null,
                        icon("close", 18)
                    ),
                    el("div", "keybind_preview r-sub", null, "ESC")
                )
            )
        );
    }

    // ---------- getting around ----------

    function openServer(server) {
        const channels = server.groups.flatMap(group => group.channels);
        Object.assign(state, {
            server,
            home: false,
            channel: channels.find(c => c.id === "general") ?? channels[0],
            sidebar: true
        });
        server.unread = server.mentions = undefined;
        render();
    }

    function openChannel(channel) {
        Object.assign(state, { channel, home: false, sidebar: false });
        channel.unread = channel.mentions = undefined;
        render();
    }

    function openHome() {
        Object.assign(state, { sidebar: !state.home, home: true, channel: null });
        render();
    }

    function openDm(dm) {
        if (!dm) return noop();
        Object.assign(state, { home: true, channel: dm, sidebar: false });
        render();
    }

    function openSettings(page) {
        state.settings = page;
        render();
    }

    const closeSettings = () => openSettings(null);

    function setLight(light) {
        state.light = light;
        const mode = light ? "light" : "dark";
        const classes = `visual-refresh theme-${mode} images-${mode} platform-win full-motion`;
        document.documentElement.className = classes;
        // Discord sets the theme again further down, and themes target it there too
        const inner = find(".r-themed");
        if (inner) inner.className = `${classes} r-themed`;
    }

    // ---------- drawing ----------

    function renderApp() {
        return el(
            "div",
            "r-themed",
            null,
            el(
                "div",
                "app_QbT-Jy r-fill",
                null,
                el("div", "bg_Fd0FEH r-bg"),
                el(
                    "div",
                    "layers_QbT-Jy layers_Fd0FEH r-fill",
                    null,
                    el(
                        "div",
                        "layer_Fd0FEH baseLayer_Fd0FEH r-fill",
                        state.settings && { inert: "", "aria-hidden": "true" },
                        el(
                            "div",
                            "container_pog62O r-fill",
                            null,
                            el(
                                "div",
                                "base_pog62O r-base",
                                null,
                                el(
                                    "div",
                                    "bar_3zSH5d r-bar",
                                    null,
                                    el(
                                        "div",
                                        "leading_3zSH5d r-row",
                                        { role: "tablist", "aria-label": "Open tabs" },
                                        el(
                                            "div",
                                            "tab_preview selected_preview r-page-tab r-clip",
                                            { role: "tab", "aria-selected": "true" },
                                            state.home ? "Direct Messages" : state.server.name
                                        )
                                    ),
                                    el(
                                        "div",
                                        "trailing_3zSH5d r-row",
                                        null,
                                        iconPress("inbox", "Inbox", noop, "button_preview"),
                                        ["–", "□", "×"].map(text =>
                                            el(
                                                "div",
                                                `winButton_3zSH5d ${text === "×" ? "winButtonClose_3zSH5d" : "winButtonMinMax_3zSH5d"} r-win`,
                                                { "aria-hidden": "true" },
                                                text
                                            )
                                        )
                                    )
                                ),
                                el(
                                    "div",
                                    "content_pog62O r-content",
                                    null,
                                    el(
                                        "div",
                                        `sidebar_pog62O r-side${state.sidebar ? " r-open" : ""}`,
                                        null,
                                        renderServers(),
                                        el(
                                            "div",
                                            "sidebarList_pog62O r-side-list",
                                            null,
                                            state.home ? renderDms() : renderChannels()
                                        ),
                                        renderPanels()
                                    ),
                                    el(
                                        "div",
                                        "page_pog62O r-page",
                                        null,
                                        state.channel ? renderChat() : renderFriends()
                                    )
                                )
                            )
                        )
                    ),
                    state.settings && renderSettings()
                ),
                el("div", "layerContainer_VVADeK r-layers-top"),
                toast
            )
        );
    }

    let lastPlace;

    function render() {
        closeFloating();
        const kept = [".r-channels", ".r-server-list", ".r-members-list"].map(s => [s, find(s)?.scrollTop]);
        const chatTop = find(".r-msg-scroll")?.scrollTop;
        const focused = document.activeElement?.getAttribute("aria-label");

        app.replaceChildren(renderApp());
        setLight(state.light);
        document.body.classList.toggle("r-tight", state.switches.compact);

        for (const [selector, top] of kept) if (top) find(selector)?.scrollTo(0, top);
        const chat = find(".r-msg-scroll");
        if (chat) chat.scrollTop = lastPlace === state.channel ? chatTop : chat.scrollHeight;
        lastPlace = state.channel;

        // Everything was redrawn, so put the keyboard back where it was
        const same =
            focused &&
            [...document.querySelectorAll("[aria-label]")].find(n => n.getAttribute("aria-label") === focused);
        (same || (state.settings && find(".r-settings [aria-selected=true]")))?.focus({ preventScroll: true });
    }

    // ---------- theme ----------

    const blocked = new Set();
    document.addEventListener("securitypolicyviolation", e => {
        if (!URL.canParse(e.blockedURI)) return;
        const { host } = new URL(e.blockedURI);
        if (!host || blocked.has(host)) return;
        blocked.add(host);
        send("blocked", { hosts: [...blocked].slice(0, 5) });
    });

    /** Whether a person could still use the app: it fills the frame, can be seen, and has room for the chat */
    function looksUsable() {
        const base = find(".r-base");
        const box = base.getBoundingClientRect();
        if (box.width < innerWidth / 3 || box.height < innerHeight / 3) return false;
        for (let node = base; node; node = node.parentElement) {
            const { display, visibility, opacity } = getComputedStyle(node);
            if (display === "none" || visibility === "hidden" || Number(opacity) < 0.05) return false;
        }
        return find(".r-msg-scroll").getBoundingClientRect().height > 20;
    }

    let themed = false;
    function applyTheme(css) {
        if (themed) return;
        themed = true;

        const style = document.createElement("style");
        let settled = false;
        const finish = missing => {
            if (settled) return;
            settled = true;
            // Give the styles a moment to settle before checking them
            setTimeout(() => {
                if (!style.sheet?.cssRules.length) send("broken", { reason: "empty" });
                else if (!looksUsable()) send("broken", { reason: "unusable" });
                else send("ready", { missing });
            }, 150);
        };
        style.addEventListener("load", () => finish(false));
        style.addEventListener("error", () => finish(true));
        // A slow or dead import shouldn't hold the preview up forever
        setTimeout(finish, 6000, true);
        style.textContent = css;
        document.head.append(style);
    }

    addEventListener("message", e => {
        if (e.source !== parent) return;
        const { type, css, light } = e.data ?? {};
        if (type === "theme" && typeof css === "string") {
            setLight(!!light);
            applyTheme(css);
        } else if (type === "mode") {
            setLight(!!light);
            if (state.settings) render();
        }
    });

    addEventListener("keydown", e => {
        if (e.key !== "Escape" || closeFloating(true)) return;
        if (state.settings) closeSettings();
        else send("escape");
    });
    addEventListener("pointerdown", e => {
        if (floating && !floating.contains(e.target)) closeFloating();
        else if (state.sidebar && !find(".r-side")?.contains(e.target) && innerWidth < 640) {
            state.sidebar = false;
            find(".r-side")?.classList.remove("r-open");
        }
    });
    addEventListener("contextmenu", e => e.preventDefault());
    addEventListener("dragstart", e => e.preventDefault());

    if (parent === window || window.origin !== "null") {
        app.textContent = "This page only works inside a theme's preview.";
        return;
    }
    render();
    send("loaded");
})();
