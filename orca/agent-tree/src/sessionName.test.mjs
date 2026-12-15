import assert from "node:assert/strict";
import { test } from "node:test";
import { sessionName } from "./sessionName.mjs";

test("caminho com workspaces usando barras POSIX devolve os dois segmentos seguintes unidos por ponto", () => {
  assert.equal(sessionName("/home/edu/workspaces/soul-agents/agent-tree"), "soul-agents · agent-tree");
  assert.equal(sessionName("/home/edu/workspaces/soul-agents/agent-tree/subpasta/"), "soul-agents · agent-tree");
});

test("caminho com workspaces usando barras do Windows devolve os dois segmentos seguintes unidos por ponto", () => {
  assert.equal(
    sessionName("C:\\Users\\edu\\workspaces\\produto\\feature-painel\\"),
    "produto · feature-painel",
  );
});

test("caminho sem workspaces devolve o último segmento, ignorando barra final", () => {
  assert.equal(sessionName("C:\\Projetos\\soul-agents"), "soul-agents");
  assert.equal(sessionName("/Users/edu/projetos/api/"), "api");
  assert.equal(sessionName("projeto-solo"), "projeto-solo");
});

test("caminho com workspaces sem dois segmentos depois recorre ao último segmento", () => {
  assert.equal(sessionName("/home/edu/workspaces/soul-agents"), "soul-agents");
  assert.equal(sessionName("/home/edu/workspaces"), "workspaces");
});

test("caminho vazio, só com separadores ou ausente devolve sessão", () => {
  for (const entrada of ["", "   ", "/", "\\\\", null, undefined]) {
    assert.equal(sessionName(entrada), "sessão");
  }
});
