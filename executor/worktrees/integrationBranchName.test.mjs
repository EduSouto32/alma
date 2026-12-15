import assert from "node:assert/strict";
import { test } from "node:test";
import { WorktreeError } from "./worktreeError.mjs";
import { integrationBranchName } from "./integrationBranchName.mjs";

test("lives inside soul-agents/<execution>/ so it does not conflict with the parts' branches", () => {
  assert.equal(integrationBranchName("exec-1"), "soul-agents/exec-1/_integration");
});

test("never matches a part id", () => {
  const name = integrationBranchName("exec-1").split("/").pop();
  assert.equal(/^[a-z0-9]+(-[a-z0-9]+)*$/.test(name), false);
});

test("refuses an execution with an invalid id", () => {
  for (const bad of ["", "A", "a/b", "-x", undefined]) {
    assert.throws(() => integrationBranchName(bad), WorktreeError);
  }
});
