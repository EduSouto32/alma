import assert from "node:assert/strict";
import { test } from "node:test";
import { buildClaudeNotice } from "./claudeNotice.mjs";

test("with a check: only the exact check, without redirecting, without commit, without leaving the folder, without secrets", () => {
  const notice = buildClaudeNotice({ temTerminal: true, check: "npm test" });
  assert.match(notice, /run the check exactly as it is, `npm test`, with no extra argument and without redirecting/);
  assert.match(notice, /Do not commit/);
  assert.match(notice, /Do not leave this folder/);
  assert.match(notice, /Do not read \.env, keys or certificates/);
});

test("does not repeat the agy notice: no 'do not run tests' nor 'git does not work'", () => {
  const notice = buildClaudeNotice({ temTerminal: true, check: "npm test" });
  assert.doesNotMatch(notice, /git does not work|Do not run build/);
});

test("terminal without a check: only git status and git diff", () => {
  assert.match(buildClaudeNotice({ temTerminal: true }), /only git status, git status --short, git diff and git diff HEAD/);
});

test("without a terminal, does not mention commands or commits", () => {
  const notice = buildClaudeNotice({ temTerminal: false, check: "npm test" });
  assert.doesNotMatch(notice, /check|commit/);
  assert.match(notice, /Do not leave this folder/);
});

test("with a check, lists only the exact forms of git", () => {
  assert.match(buildClaudeNotice({ temTerminal: true, check: "npm test" }), /only git status, git status --short, git diff and git diff HEAD/);
});
