import assert from "node:assert/strict";
import { test } from "node:test";
import { buildSession } from "./buildSession.mjs";

const AGORA = 1_700_000_000_000;

test("sessão sem subagentes e atividade recente fica trabalhando com nome derivado do cwd", () => {
  const sessao = buildSession({
    id: "sessao-1",
    cwd: "C:\\Users\\edu\\workspaces\\soul-agents\\arvore",
    ultimaAtividade: AGORA - 119_999,
    agentes: [],
    agora: AGORA,
  });

  assert.deepEqual(sessao, {
    id: "sessao-1",
    nome: "soul-agents · arvore",
    titulo: "",
    cwd: "C:\\Users\\edu\\workspaces\\soul-agents\\arvore",
    estado: "trabalhando",
    ultimaAtividade: AGORA - 119_999,
    agentes: [],
  });
});

test("limite exato de 120000 ms marca a sessão como parada", () => {
  const paradaNoLimite = buildSession({
    id: "sessao-2",
    cwd: "/projetos/api",
    ultimaAtividade: AGORA - 120_000,
    agentes: [],
    agora: AGORA,
  });

  assert.equal(paradaNoLimite.estado, "parada");
  assert.equal(paradaNoLimite.nome, "api");
});

test("ordena os agentes por início crescente sem mutar o array original e deixa início nulo por último", () => {
  const originais = [
    { id: "c", inicio: 300 },
    { id: "sem-inicio", inicio: null },
    { id: "a", inicio: 100 },
    { id: "b", inicio: 200 },
  ];

  const sessao = buildSession({
    id: "sessao-3",
    cwd: null,
    ultimaAtividade: AGORA - 10_000,
    agentes: originais,
    agora: AGORA,
  });

  assert.equal(sessao.nome, "sessão");
  assert.deepEqual(
    sessao.agentes.map((a) => a.id),
    ["a", "b", "c", "sem-inicio"],
  );
  assert.deepEqual(
    originais.map((a) => a.id),
    ["c", "sem-inicio", "a", "b"],
  );
});

test("sessão com agente rodando está trabalhando mesmo com a conversa parada", () => {
  const sessao = buildSession({
    id: "s",
    cwd: "/p/x",
    ultimaAtividade: 0,
    agentes: [{ inicio: 1, estado: "pronto" }, { inicio: 2, estado: "rodando" }],
    agora: 10 * 60 * 1000,
  });
  assert.equal(sessao.estado, "trabalhando");
});
