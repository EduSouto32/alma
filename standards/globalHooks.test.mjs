import assert from "node:assert/strict";
import { test } from "node:test";
import { withGlobalHooks, globalHooksOf } from "./globalHooks.mjs";

const FOLDER = "C:\\Users\\User\\.claude\\hooks";
const GUARD = { type: "command", command: 'python3 "C:\\Users\\User\\.claude\\hooks\\one-guard\\guard_destructive.py"', timeout: 5, onFailure: "block" };
const START = { type: "command", command: 'python3 "C:\\Users\\User\\.claude\\hooks\\one-guard\\session_start.py"', timeout: 5 };
const FROM_ORCA = { type: "command", command: "C:\\WINDOWS\\System32\\cmd.exe", args: ["/c", "orca-agent-hook.exe"] };

const SOURCE = {
  hooks: {
    SessionStart: [{ hooks: [FROM_ORCA] }, { hooks: [START] }],
    PreToolUse: [{ matcher: "Bash|Write|Edit", hooks: [GUARD] }],
  },
};

test("finds only the hooks that run scripts from the global folder, with the matcher", () => {
  const found = globalHooksOf(SOURCE, FOLDER);
  assert.deepEqual(found.map((a) => [a.event, a.matcher]), [["SessionStart", undefined], ["PreToolUse", "Bash|Write|Edit"]]);
});

test("carries the globals to the profile without removing the Orca ones", () => {
  const profile = { model: "opus", hooks: { SessionStart: [{ hooks: [FROM_ORCA] }] } };
  const { settings, changed } = withGlobalHooks(profile, globalHooksOf(SOURCE, FOLDER), FOLDER);
  assert.equal(changed, true);
  assert.equal(settings.model, "opus");
  assert.deepEqual(settings.hooks.SessionStart[0].hooks[0], FROM_ORCA);
  assert.deepEqual(settings.hooks.PreToolUse, [{ matcher: "Bash|Write|Edit", hooks: [GUARD] }]);
  assert.deepEqual(profile.hooks.SessionStart.length, 1, "does not change the object it received");
});

test("does not duplicate when the profile is already up to date", () => {
  const globals = globalHooksOf(SOURCE, FOLDER);
  const once = withGlobalHooks({}, globals, FOLDER).settings;
  const { settings, changed } = withGlobalHooks(once, globals, FOLDER);
  assert.equal(changed, false);
  assert.equal(settings.hooks.PreToolUse.length, 1);
});

test("replaces the old version of the same hook with the one from the source", () => {
  const old = { ...GUARD, timeout: 2 };
  delete old.onFailure;
  const profile = { hooks: { PreToolUse: [{ matcher: "Bash", hooks: [old] }] } };
  const { settings, changed } = withGlobalHooks(profile, globalHooksOf(SOURCE, FOLDER), FOLDER);
  assert.equal(changed, true);
  assert.deepEqual(settings.hooks.PreToolUse, [{ matcher: "Bash|Write|Edit", hooks: [GUARD] }]);
});

test("a global hook that left the source leaves the profile, and the Orca ones stay", () => {
  const profile = withGlobalHooks({ hooks: { SessionStart: [{ hooks: [FROM_ORCA] }] } }, globalHooksOf(SOURCE, FOLDER), FOLDER).settings;
  const withoutGuard = { hooks: { SessionStart: [{ hooks: [FROM_ORCA] }] } };
  const { settings, changed } = withGlobalHooks(profile, globalHooksOf(withoutGuard, FOLDER), FOLDER);
  assert.equal(changed, true);
  assert.deepEqual(settings.hooks, { SessionStart: [{ hooks: [FROM_ORCA] }] });
});

test("with no global hook in the source, a profile without global hooks stays as it is", () => {
  const profile = { hooks: { SessionStart: [{ hooks: [FROM_ORCA] }] } };
  const { settings, changed } = withGlobalHooks(profile, [], FOLDER);
  assert.equal(changed, false);
  assert.deepEqual(settings, profile);
});
