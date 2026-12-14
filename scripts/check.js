// Builds every command definition so mistakes show up in CI instead of on start
import * as community from "../src/commands/community.js";
import * as info from "../src/commands/info.js";
import * as moderation from "../src/commands/moderation.js";

const all = [...info.commands, ...community.commands, ...moderation.commands];
const names = new Set();
for (const c of all) {
    const json = c.data.toJSON();
    if (names.has(json.name)) throw new Error(`Duplicate command ${json.name}`);
    names.add(json.name);
}
console.log(`${all.length} commands OK: ${[...names].join(", ")}`);
