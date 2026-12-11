import assert from "node:assert/strict";
import { test } from "node:test";
import { nomeDaSessao } from "./nomeDaSessao.mjs";

test("caminho com workspaces usando barras POSIX devolve os dois segmentos seguintes unidos por ponto", () => {
  assert.equal(nomeDaSessao("/home/edu/workspaces/alma/arvore-de-agentes"), "alma · arvore-de-agentes");
  assert.equal(nomeDaSessao("/home/edu/workspaces/alma/arvore-de-agentes/subpasta/"), "alma · arvore-de-agentes");
});

test("caminho com workspaces usando barras do Windows devolve os dois segmentos seguintes unidos por ponto", () => {
  assert.equal(
    nomeDaSessao("C:\\Users\\edu\\workspaces\\produto\\feature-painel\\"),
    "produto · feature-painel",
  );
});

test("caminho sem workspaces devolve o último segmento, ignorando barra final", () => {
  assert.equal(nomeDaSessao("C:\\Projetos\\alma"), "alma");
  assert.equal(nomeDaSessao("/Users/edu/projetos/api/"), "api");
  assert.equal(nomeDaSessao("projeto-solo"), "projeto-solo");
});

test("caminho com workspaces sem dois segmentos depois recorre ao último segmento", () => {
  assert.equal(nomeDaSessao("/home/edu/workspaces/alma"), "alma");
  assert.equal(nomeDaSessao("/home/edu/workspaces"), "workspaces");
});

test("caminho vazio, só com separadores ou ausente devolve sessão", () => {
  for (const entrada of ["", "   ", "/", "\\\\", null, undefined]) {
    assert.equal(nomeDaSessao(entrada), "sessão");
  }
});
