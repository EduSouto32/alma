import assert from "node:assert/strict";
import { test } from "node:test";
import { sessionName } from "./sessionName.mjs";

test("workspaces path with POSIX separators returns the two following segments joined by a dot", () => {
  assert.equal(sessionName("/home/edu/workspaces/soul-agents/agent-tree"), "soul-agents · agent-tree");
  assert.equal(sessionName("/home/edu/workspaces/soul-agents/agent-tree/subpasta/"), "soul-agents · agent-tree");
});

test("workspaces path with Windows separators returns the two following segments joined by a dot", () => {
  assert.equal(
    sessionName("C:\\Users\\edu\\workspaces\\produto\\feature-painel\\"),
    "produto · feature-painel",
  );
});

test("path without workspaces returns the last segment, ignoring the trailing separator", () => {
  assert.equal(sessionName("C:\\Projetos\\soul-agents"), "soul-agents");
  assert.equal(sessionName("/Users/edu/projetos/api/"), "api");
  assert.equal(sessionName("projeto-solo"), "projeto-solo");
});

test("workspaces path without two segments after it falls back to the last segment", () => {
  assert.equal(sessionName("/home/edu/workspaces/soul-agents"), "soul-agents");
  assert.equal(sessionName("/home/edu/workspaces"), "workspaces");
});

test("empty, separator-only or missing path returns session", () => {
  for (const input of ["", "   ", "/", "\\\\", null, undefined]) {
    assert.equal(sessionName(input), "session");
  }
});
