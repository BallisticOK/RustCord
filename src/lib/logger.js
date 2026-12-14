// Timestamped console logging with a tag per part of the bot
const stamp = () => new Date().toISOString().replace("T", " ").slice(0, 19);

export function createLogger(tag) {
    return {
        info: (...a) => console.log(`${stamp()} [${tag}]`, ...a),
        warn: (...a) => console.warn(`${stamp()} [${tag}] WARN`, ...a),
        error: (...a) => console.error(`${stamp()} [${tag}] ERROR`, ...a)
    };
}
