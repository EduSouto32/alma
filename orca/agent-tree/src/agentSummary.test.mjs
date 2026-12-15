import assert from "node:assert/strict";
import { test } from "node:test";
import { agentSummary } from "./agentSummary.mjs";

const NOW = Date.parse("2026-12-11T20:00:00.000Z");

function userLine(content, timestamp) {
  return JSON.stringify({ type: "user", message: { content }, timestamp });
}

function assistantLine(content, timestamp) {
  return JSON.stringify({ type: "assistant", message: { content }, timestamp });
}

test("a finished agent extracts metadata, times in ms, tool count, task and output", () => {
  const meta = {
    agentType: "implementer",
    description: "Creates pure module",
    toolUseId: "toolu_123",
    model: "claude-sonnet-4-6",
    spawnDepth: 2,
    finished: true,
  };

  const lines = [
    userLine("Implement the session module.", "2026-12-11T19:50:00.000Z"),
    assistantLine(
      [
        { type: "text", text: "I'll read the files first." },
        { type: "tool_use", id: "t1", name: "Read" },
        { type: "tool_use", id: "t2", name: "Write" },
      ],
      "2026-12-11T19:52:00.000Z",
    ),
    assistantLine(
      [
        { type: "tool_use", id: "t3", name: "Bash" },
        { type: "text", text: "Done. All tests passed." },
      ],
      "2026-12-11T19:55:00.000Z",
    ),
  ].join("\n");

  const summary = agentSummary({ meta, linhas: lines, agora: NOW });

  assert.deepEqual(summary, {
    id: "toolu_123",
    tipo: "implementer",
    ia: "claude",
    descricao: "Creates pure module",
    modelo: "claude-sonnet-4-6",
    profundidade: 2,
    inicio: Date.parse("2026-12-11T19:50:00.000Z"),
    fim: Date.parse("2026-12-11T19:55:00.000Z"),
    estado: "pronto",
    ferramentas: 3,
    tarefa: "Implement the session module.",
    retorno: "Done. All tests passed.",
    acoes: [
      { ferramenta: "Read", alvo: "" },
      { ferramenta: "Write", alvo: "" },
      { ferramenta: "Bash", alvo: "" },
    ],
  });
});

test("a gemini-type agent marks ia as gemini and assumes depth 1 when spawnDepth is missing", () => {
  const meta = {
    agentType: "gemini",
    description: "Explores the repository",
    toolUseId: "toolu_gem",
    model: "gemini-2.5-pro",
    finished: true,
  };

  const lines = [
    userLine("List the modules.", "2026-12-11T19:58:00.000Z"),
    assistantLine([{ type: "text", text: "Modules listed." }], "2026-12-11T19:59:00.000Z"),
  ].join("\n");

  const summary = agentSummary({ meta, linhas: lines, agora: NOW });
  assert.equal(summary.ia, "gemini");
  assert.equal(summary.profundidade, 1);
  assert.equal(summary.estado, "pronto");
});

test("a running agent keeps fim null while the last event is within 15 minutes", () => {
  const meta = {
    agentType: "implementer",
    description: "Writes tests",
    toolUseId: "toolu_run",
    model: "claude-sonnet-4-6",
    finished: false,
  };

  // Exactly 15 minutes before NOW is still running (interrupted requires more than 15 min).
  const exactLimit = new Date(NOW - 15 * 60 * 1000).toISOString();
  const lines = [
    userLine("Write tests.", "2026-12-11T19:40:00.000Z"),
    assistantLine([{ type: "text", text: "In progress." }], exactLimit),
  ].join("\n");

  const summary = agentSummary({ meta, linhas: lines, agora: NOW });
  assert.equal(summary.estado, "rodando");
  assert.equal(summary.fim, null);
  assert.equal(summary.inicio, Date.parse("2026-12-11T19:40:00.000Z"));
});

test("an unfinished agent with no activity for more than 15 minutes is interrupted", () => {
  const meta = {
    agentType: "reviewer",
    description: "Reviews diff",
    toolUseId: "toolu_int",
    model: "claude-sonnet-4-6",
    finished: false,
  };

  const moreThan15Min = new Date(NOW - (15 * 60 * 1000 + 1)).toISOString();
  const lines = [
    userLine("Review the diff.", "2026-12-11T19:30:00.000Z"),
    assistantLine([{ type: "tool_use", id: "t1", name: "Read" }], moreThan15Min),
  ].join("\n");

  const summary = agentSummary({ meta, linhas: lines, agora: NOW });
  assert.equal(summary.estado, "interrompido");
  assert.equal(summary.fim, null);
});

test("a finished agent with STATUS: BLOQUEADO or STATUS: FALTA_CONTEXTO reflects the state in its output", () => {
  const baseMeta = {
    agentType: "implementer",
    description: "Adjusts contract",
    toolUseId: "toolu_st",
    model: "claude-sonnet-4-6",
    finished: true,
  };

  const blocked = agentSummary({
    meta: baseMeta,
    linhas: assistantLine([{ type: "text", text: "STATUS: BLOQUEADO\nMissing credential." }], "2026-12-11T19:59:00.000Z"),
    agora: NOW,
  });
  assert.equal(blocked.estado, "bloqueado");

  const missingContext = agentSummary({
    meta: baseMeta,
    linhas: assistantLine(
      [{ type: "text", text: "I need more details.\nSTATUS: FALTA_CONTEXTO" }],
      "2026-12-11T19:59:00.000Z",
    ),
    agora: NOW,
  });
  assert.equal(missingContext.estado, "falta-contexto");
});

test("meta without a jsonl returns null times, empty texts and a consistent state", () => {
  const runningMeta = {
    agentType: "gemini",
    description: "Just started",
    toolUseId: "toolu_vazio",
    model: "gemini-2.5-pro",
    finished: false,
  };

  assert.deepEqual(agentSummary({ meta: runningMeta, linhas: null, agora: NOW }), {
    id: "toolu_vazio",
    tipo: "gemini",
    ia: "gemini",
    descricao: "Just started",
    modelo: "gemini-2.5-pro",
    profundidade: 1,
    inicio: null,
    fim: null,
    estado: "rodando",
    ferramentas: 0,
    tarefa: "",
    retorno: "",
    acoes: [],
  });

  const finishedSummary = agentSummary({
    meta: { ...runningMeta, finished: true },
    linhas: "",
    agora: NOW,
  });
  assert.equal(finishedSummary.estado, "pronto");
  assert.equal(finishedSummary.fim, null);
});

test("a broken JSON line is ignored without losing the valid events around it", () => {
  const meta = {
    agentType: "tester",
    description: "Covers limits",
    toolUseId: "toolu_quebrado",
    model: "claude-haiku-4-5",
    finished: true,
  };

  const lines = [
    userLine("Test the limits.", "2026-12-11T19:50:00.000Z"),
    "{linha json incompleta sem fechar",
    assistantLine(
      [
        { type: "tool_use", id: "t1", name: "Bash" },
        { type: "text", text: "Coverage complete." },
      ],
      "2026-12-11T19:54:00.000Z",
    ),
    "{\"type\":\"assistant\",",
  ].join("\n");

  const summary = agentSummary({ meta, linhas: lines, agora: NOW });
  assert.equal(summary.tarefa, "Test the limits.");
  assert.equal(summary.retorno, "Coverage complete.");
  assert.equal(summary.ferramentas, 1);
  assert.equal(summary.inicio, Date.parse("2026-12-11T19:50:00.000Z"));
  assert.equal(summary.fim, Date.parse("2026-12-11T19:54:00.000Z"));
  assert.equal(summary.estado, "pronto");
});

test("task and output are cut at 4000 characters, and a turn with only tool_use keeps the last text", () => {
  const meta = {
    agentType: "implementer",
    description: "Long texts",
    toolUseId: "toolu_longo",
    model: "claude-sonnet-4-6",
    finished: true,
  };

  const longTask = "T".repeat(4500);
  const longOutput = "R".repeat(4500);
  const lines = [
    userLine(longTask, "2026-12-11T19:50:00.000Z"),
    assistantLine([{ type: "text", text: longOutput }], "2026-12-11T19:51:00.000Z"),
    assistantLine([{ type: "tool_use", id: "t1", name: "Read" }], "2026-12-11T19:52:00.000Z"),
  ].join("\n");

  const summary = agentSummary({ meta, linhas: lines, agora: NOW });
  assert.equal(summary.tarefa.length, 4000);
  assert.equal(summary.retorno.length, 4000);
  assert.equal(summary.ferramentas, 1);
});
