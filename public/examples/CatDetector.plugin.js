/**
 * @name CatDetector
 * @description Puts a little note under messages that mention cats
 * @version 1.0.0
 * @author RustCord
 * @permissions ui.messages
 */

module.exports = class CatDetector {
    start(RC) {
        RC.ui.addMessageAccessory(message => {
            if (!/\b(cats?|kitten|meow)\b/i.test(message.content)) return null;
            return { type: "small", props: { style: { color: "#c4b5fd" } }, children: "🐱 cat detected" };
        });
    }
};
