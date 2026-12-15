import assert from "node:assert/strict";
import { test } from "node:test";
import { mesmoSlug, slugDoCaminho } from "./slugDoCaminho.mjs";

test("troca tudo que não é letra ou número por traço", () => {
  assert.equal(slugDoCaminho("C:\\Projetos\\alma"), "C--Projetos-alma");
  assert.equal(slugDoCaminho("C:/Users/fulano/orca/workspaces/projeto/arvore"), "C--Users-fulano-orca-workspaces-projeto-arvore");
  assert.equal(slugDoCaminho("/home/ana/meu.app_v2"), "-home-ana-meu-app-v2");
});

test("a comparação ignora maiúsculas e minúsculas", () => {
  assert.ok(mesmoSlug("C--Projetos-alma", "c--projetos-alma"));
  assert.ok(!mesmoSlug("C--Projetos-alma", "C--Projetos-almas"));
});
