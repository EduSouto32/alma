import assert from "node:assert/strict";
import { test } from "node:test";
import { sameSlug, pathSlug } from "./pathSlug.mjs";

test("replaces everything that is not a letter or digit with a dash", () => {
  assert.equal(pathSlug("C:\\Projetos\\soul-agents"), "C--Projetos-soul-agents");
  assert.equal(pathSlug("C:/Users/fulano/orca/workspaces/projeto/arvore"), "C--Users-fulano-orca-workspaces-projeto-arvore");
  assert.equal(pathSlug("/home/ana/meu.app_v2"), "-home-ana-meu-app-v2");
});

test("the comparison ignores uppercase and lowercase", () => {
  assert.ok(sameSlug("C--Projetos-soul-agents", "c--projetos-soul-agents"));
  assert.ok(!sameSlug("C--Projetos-soul-agents", "C--Projetos-soul-agentss"));
});
