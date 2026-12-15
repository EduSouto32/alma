import assert from "node:assert/strict";
import { test } from "node:test";
import { sameSlug, pathSlug } from "./pathSlug.mjs";

test("troca tudo que não é letra ou número por traço", () => {
  assert.equal(pathSlug("C:\\Projetos\\soul-agents"), "C--Projetos-soul-agents");
  assert.equal(pathSlug("C:/Users/fulano/orca/workspaces/projeto/arvore"), "C--Users-fulano-orca-workspaces-projeto-arvore");
  assert.equal(pathSlug("/home/ana/meu.app_v2"), "-home-ana-meu-app-v2");
});

test("a comparação ignora maiúsculas e minúsculas", () => {
  assert.ok(sameSlug("C--Projetos-soul-agents", "c--projetos-soul-agents"));
  assert.ok(!sameSlug("C--Projetos-soul-agents", "C--Projetos-soul-agentss"));
});
