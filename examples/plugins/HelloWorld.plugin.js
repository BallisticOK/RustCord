/**
 * @name HelloWorld
 * @description Adds a /hello command and a wave button to the chat bar
 * @version 1.0.0
 * @author RustCord
 * @permissions commands, ui.buttons
 */

module.exports = class HelloWorld {
    async start(RC) {
        await RC.settings.define([
            { key: "greeting", type: "string", label: "Greeting", default: "Hello" }
        ]);

        RC.commands.register({
            name: "hello",
            description: "Say hello (only you see it)",
            options: [{ name: "name", type: "string", description: "Who to greet" }],
            execute: async ({ options }) => {
                const { greeting } = await RC.settings.get();
                return { reply: `${greeting}, ${options.name ?? "friend"}! 👋` };
            }
        });

        RC.ui.addChatBarButton({
            tooltip: "Wave",
            icon: "👋",
            onClick: () => RC.ui.toast("Wave!", "success")
        });
    }
};
