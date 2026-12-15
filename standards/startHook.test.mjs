import assert from "node:assert/strict";
import { test } from "node:test";
import { withStartHook } from "./startHook.mjs";

const SCRIPT = "C:\\Users\\User\\.claude\\standards\\sync.mjs";
const IN_SOUL_AGENTS = "C:\\Users\\User\\soul-agents\\standards\\sync.mjs";
const FROM_ORCA = { hooks: [{ type: "command", command: "C:\\WINDOWS\\System32\\cmd.exe", args: ["/c", "orca-agent-hook.exe"] }] };

test("replaces the hook that points to another folder and keeps the Orca ones", () => {
  const before = withStartHook({ hooks: { SessionStart: [FROM_ORCA] } }, SCRIPT).settings;
  const { settings, changed } = withStartHook(before, IN_SOUL_AGENTS);
  assert.equal(changed, true);
  assert.deepEqual(settings.hooks.SessionStart[0], FROM_ORCA);
  assert.equal(settings.hooks.SessionStart.length, 2);
  assert.deepEqual(settings.hooks.SessionStart[1].hooks[0].args, ["C:/Users/User/soul-agents/standards/sync.mjs"]);
});

test("one of our hooks inside another's group leaves without taking the other's", () => {
  const mixed = { hooks: { SessionStart: [{ hooks: [FROM_ORCA.hooks[0], { type: "command", command: "node", args: ["x/standards/sync.mjs"] }] }] } };
  const { settings } = withStartHook(mixed, IN_SOUL_AGENTS);
  assert.deepEqual(settings.hooks.SessionStart[0].hooks, [FROM_ORCA.hooks[0]]);
  assert.equal(settings.hooks.SessionStart[1].hooks[0].args[0], "C:/Users/User/soul-agents/standards/sync.mjs");
});

test("a hook from an old version (padroes/sincronizar.mjs) is replaced, not duplicated", () => {
  const old = { hooks: { SessionStart: [FROM_ORCA, { hooks: [{ type: "command", command: "node", args: ["C:/Users/User/alma/padroes/sincronizar.mjs"] }] }] } };
  const { settings, changed } = withStartHook(old, IN_SOUL_AGENTS);
  assert.equal(changed, true);
  assert.equal(settings.hooks.SessionStart.length, 2);
  assert.deepEqual(settings.hooks.SessionStart[1].hooks[0].args, ["C:/Users/User/soul-agents/standards/sync.mjs"]);
});

test("adds the hook without removing the Orca ones or the other keys", () => {
  const { settings, changed } = withStartHook(
    { model: "opus", hooks: { SessionStart: [FROM_ORCA], Stop: [FROM_ORCA] } },
    SCRIPT,
  );
  assert.equal(changed, true);
  assert.equal(settings.model, "opus");
  assert.deepEqual(settings.hooks.Stop, [FROM_ORCA]);
  assert.equal(settings.hooks.SessionStart.length, 2);
  assert.deepEqual(settings.hooks.SessionStart[0], FROM_ORCA);
  assert.deepEqual(settings.hooks.SessionStart[1].hooks[0].args, ["C:/Users/User/.claude/standards/sync.mjs"]);
});

test("does not duplicate when the hook is already there", () => {
  const once = withStartHook({}, SCRIPT).settings;
  const { settings, changed } = withStartHook(once, SCRIPT);
  assert.equal(changed, false);
  assert.equal(settings.hooks.SessionStart.length, 1);
});

test("works with an empty or missing settings", () => {
  assert.equal(withStartHook(undefined, SCRIPT).settings.hooks.SessionStart.length, 1);
});
