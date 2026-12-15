import assert from "node:assert/strict";
import { test } from "node:test";
import { backupName } from "./backupName.mjs";

const NOW = new Date("2026-12-09T15:30:12.345Z");
const nothing = () => false;

test("the name carries the date and the time down to the second", () => {
  assert.equal(backupName("/home/CLAUDE.md", NOW, nothing), "/home/CLAUDE.md.before-soul-agents-2026-12-09-153012");
});

test("in the same second, the second backup gets a counter instead of overwriting the first", () => {
  const taken = new Set(["/home/agents.before-soul-agents-2026-12-09-153012", "/home/agents.before-soul-agents-2026-12-09-153012-2"]);
  assert.equal(backupName("/home/agents", NOW, (name) => taken.has(name)), "/home/agents.before-soul-agents-2026-12-09-153012-3");
});
