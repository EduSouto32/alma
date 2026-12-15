import assert from "node:assert/strict";
import { test } from "node:test";
import { buildSession } from "./buildSession.mjs";

const NOW = 1_700_000_000_000;

test("session with no subagents and recent activity is working, with a name derived from the cwd", () => {
  const session = buildSession({
    id: "sessao-1",
    cwd: "C:\\Users\\edu\\workspaces\\soul-agents\\arvore",
    ultimaAtividade: NOW - 119_999,
    agentes: [],
    agora: NOW,
  });

  assert.deepEqual(session, {
    id: "sessao-1",
    nome: "soul-agents · arvore",
    titulo: "",
    cwd: "C:\\Users\\edu\\workspaces\\soul-agents\\arvore",
    estado: "trabalhando",
    ultimaAtividade: NOW - 119_999,
    agentes: [],
  });
});

test("the exact 120000 ms limit marks the session as idle", () => {
  const idleAtLimit = buildSession({
    id: "sessao-2",
    cwd: "/projetos/api",
    ultimaAtividade: NOW - 120_000,
    agentes: [],
    agora: NOW,
  });

  assert.equal(idleAtLimit.estado, "parada");
  assert.equal(idleAtLimit.nome, "api");
});

test("sorts agents by ascending start without mutating the original array, and leaves a null start last", () => {
  const originals = [
    { id: "c", inicio: 300 },
    { id: "sem-inicio", inicio: null },
    { id: "a", inicio: 100 },
    { id: "b", inicio: 200 },
  ];

  const session = buildSession({
    id: "sessao-3",
    cwd: null,
    ultimaAtividade: NOW - 10_000,
    agentes: originals,
    agora: NOW,
  });

  assert.equal(session.nome, "session");
  assert.deepEqual(
    session.agentes.map((a) => a.id),
    ["a", "b", "c", "sem-inicio"],
  );
  assert.deepEqual(
    originals.map((a) => a.id),
    ["c", "sem-inicio", "a", "b"],
  );
});

test("a session with a running agent is working even when the conversation is idle", () => {
  const session = buildSession({
    id: "s",
    cwd: "/p/x",
    ultimaAtividade: 0,
    agentes: [{ inicio: 1, estado: "pronto" }, { inicio: 2, estado: "rodando" }],
    agora: 10 * 60 * 1000,
  });
  assert.equal(session.estado, "trabalhando");
});
