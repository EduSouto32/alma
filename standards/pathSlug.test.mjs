import assert from "node:assert/strict";
import { test } from "node:test";
import { sameSlug, pathSlug } from "./pathSlug.mjs";

test("replaces everything that is not a letter or digit with a dash", () => {
  assert.equal(pathSlug("C:\\Projetos\\soul-agents"), "C--Projetos-soul-agents");
  assert.equal(pathSlug("C:/Users/fulano/orca/workspaces/project/tree"), "C--Users-fulano-orca-workspaces-project-tree");
  assert.equal(pathSlug("/home/ana/mine.app_v2"), "-home-ana-mine-app-v2");
});

test("the comparison ignores uppercase and lowercase", () => {
  assert.ok(sameSlug("C--Projetos-soul-agents", "c--projetos-soul-agents"));
  assert.ok(!sameSlug("C--Projetos-soul-agents", "C--Projetos-soul-agentss"));
});
