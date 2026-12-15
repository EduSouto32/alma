import assert from "node:assert/strict";
import { test } from "node:test";
import { resumoDoAgente } from "./resumoDoAgente.mjs";

const AGORA = Date.parse("2026-12-11T20:00:00.000Z");

function linhaUser(content, timestamp) {
  return JSON.stringify({ type: "user", message: { content }, timestamp });
}

function linhaAssistant(content, timestamp) {
  return JSON.stringify({ type: "assistant", message: { content }, timestamp });
}

test("agente pronto extrai metadados, tempos em ms, contagem de ferramentas, tarefa e retorno", () => {
  const meta = {
    agentType: "implementador",
    description: "Cria módulo puro",
    toolUseId: "toolu_123",
    model: "claude-sonnet-4-6",
    spawnDepth: 2,
    finished: true,
  };

  const linhas = [
    linhaUser("Implemente o módulo de sessão.", "2026-12-11T19:50:00.000Z"),
    linhaAssistant(
      [
        { type: "text", text: "Vou ler os arquivos primeiro." },
        { type: "tool_use", id: "t1", name: "Read" },
        { type: "tool_use", id: "t2", name: "Write" },
      ],
      "2026-12-11T19:52:00.000Z",
    ),
    linhaAssistant(
      [
        { type: "tool_use", id: "t3", name: "Bash" },
        { type: "text", text: "Pronto. Todos os testes passaram." },
      ],
      "2026-12-11T19:55:00.000Z",
    ),
  ].join("\n");

  const resumo = resumoDoAgente({ meta, linhas, agora: AGORA });

  assert.deepEqual(resumo, {
    id: "toolu_123",
    tipo: "implementador",
    ia: "claude",
    descricao: "Cria módulo puro",
    modelo: "claude-sonnet-4-6",
    profundidade: 2,
    inicio: Date.parse("2026-12-11T19:50:00.000Z"),
    fim: Date.parse("2026-12-11T19:55:00.000Z"),
    estado: "pronto",
    ferramentas: 3,
    tarefa: "Implemente o módulo de sessão.",
    retorno: "Pronto. Todos os testes passaram.",
    acoes: [
      { ferramenta: "Read", alvo: "" },
      { ferramenta: "Write", alvo: "" },
      { ferramenta: "Bash", alvo: "" },
    ],
  });
});

test("agente do tipo gemini marca ia como gemini e assume profundidade 1 quando spawnDepth falta", () => {
  const meta = {
    agentType: "gemini",
    description: "Explora o repositório",
    toolUseId: "toolu_gem",
    model: "gemini-2.5-pro",
    finished: true,
  };

  const linhas = [
    linhaUser("Liste os módulos.", "2026-12-11T19:58:00.000Z"),
    linhaAssistant([{ type: "text", text: "Módulos listados." }], "2026-12-11T19:59:00.000Z"),
  ].join("\n");

  const resumo = resumoDoAgente({ meta, linhas, agora: AGORA });
  assert.equal(resumo.ia, "gemini");
  assert.equal(resumo.profundidade, 1);
  assert.equal(resumo.estado, "pronto");
});

test("agente rodando mantém fim null enquanto o último evento estiver dentro de 15 minutos", () => {
  const meta = {
    agentType: "implementador",
    description: "Escreve testes",
    toolUseId: "toolu_run",
    model: "claude-sonnet-4-6",
    finished: false,
  };

  // Exatamente 15 minutos antes de AGORA ainda é rodando (interrompido exige mais de 15 min).
  const limiteExato = new Date(AGORA - 15 * 60 * 1000).toISOString();
  const linhas = [
    linhaUser("Escreva testes.", "2026-12-11T19:40:00.000Z"),
    linhaAssistant([{ type: "text", text: "Em andamento." }], limiteExato),
  ].join("\n");

  const resumo = resumoDoAgente({ meta, linhas, agora: AGORA });
  assert.equal(resumo.estado, "rodando");
  assert.equal(resumo.fim, null);
  assert.equal(resumo.inicio, Date.parse("2026-12-11T19:40:00.000Z"));
});

test("agente não finalizado sem atividade há mais de 15 minutos fica interrompido", () => {
  const meta = {
    agentType: "revisor",
    description: "Revisa diff",
    toolUseId: "toolu_int",
    model: "claude-sonnet-4-6",
    finished: false,
  };

  const haMaisDe15Min = new Date(AGORA - (15 * 60 * 1000 + 1)).toISOString();
  const linhas = [
    linhaUser("Revise o diff.", "2026-12-11T19:30:00.000Z"),
    linhaAssistant([{ type: "tool_use", id: "t1", name: "Read" }], haMaisDe15Min),
  ].join("\n");

  const resumo = resumoDoAgente({ meta, linhas, agora: AGORA });
  assert.equal(resumo.estado, "interrompido");
  assert.equal(resumo.fim, null);
});

test("agente finalizado com STATUS: BLOQUEADO ou STATUS: FALTA_CONTEXTO reflete o estado no retorno", () => {
  const metaBase = {
    agentType: "implementador",
    description: "Ajusta contrato",
    toolUseId: "toolu_st",
    model: "claude-sonnet-4-6",
    finished: true,
  };

  const bloqueado = resumoDoAgente({
    meta: metaBase,
    linhas: linhaAssistant([{ type: "text", text: "STATUS: BLOQUEADO\nFalta credencial." }], "2026-12-11T19:59:00.000Z"),
    agora: AGORA,
  });
  assert.equal(bloqueado.estado, "bloqueado");

  const faltaContexto = resumoDoAgente({
    meta: metaBase,
    linhas: linhaAssistant(
      [{ type: "text", text: "Preciso de mais detalhes.\nSTATUS: FALTA_CONTEXTO" }],
      "2026-12-11T19:59:00.000Z",
    ),
    agora: AGORA,
  });
  assert.equal(faltaContexto.estado, "falta-contexto");
});

test("meta sem jsonl devolve tempos nulos, textos vazios e estado coerente", () => {
  const metaRodando = {
    agentType: "gemini",
    description: "Recém iniciado",
    toolUseId: "toolu_vazio",
    model: "gemini-2.5-pro",
    finished: false,
  };

  assert.deepEqual(resumoDoAgente({ meta: metaRodando, linhas: null, agora: AGORA }), {
    id: "toolu_vazio",
    tipo: "gemini",
    ia: "gemini",
    descricao: "Recém iniciado",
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

  const resumoFinalizado = resumoDoAgente({
    meta: { ...metaRodando, finished: true },
    linhas: "",
    agora: AGORA,
  });
  assert.equal(resumoFinalizado.estado, "pronto");
  assert.equal(resumoFinalizado.fim, null);
});

test("linha JSON quebrada é ignorada sem perder os eventos válidos ao redor", () => {
  const meta = {
    agentType: "testador",
    description: "Cobre limites",
    toolUseId: "toolu_quebrado",
    model: "claude-haiku-4-5",
    finished: true,
  };

  const linhas = [
    linhaUser("Teste os limites.", "2026-12-11T19:50:00.000Z"),
    "{linha json incompleta sem fechar",
    linhaAssistant(
      [
        { type: "tool_use", id: "t1", name: "Bash" },
        { type: "text", text: "Cobertura concluída." },
      ],
      "2026-12-11T19:54:00.000Z",
    ),
    "{\"type\":\"assistant\",",
  ].join("\n");

  const resumo = resumoDoAgente({ meta, linhas, agora: AGORA });
  assert.equal(resumo.tarefa, "Teste os limites.");
  assert.equal(resumo.retorno, "Cobertura concluída.");
  assert.equal(resumo.ferramentas, 1);
  assert.equal(resumo.inicio, Date.parse("2026-12-11T19:50:00.000Z"));
  assert.equal(resumo.fim, Date.parse("2026-12-11T19:54:00.000Z"));
  assert.equal(resumo.estado, "pronto");
});

test("tarefa e retorno são truncados em 4000 caracteres e turno só com tool_use preserva último texto", () => {
  const meta = {
    agentType: "implementador",
    description: "Textos longos",
    toolUseId: "toolu_longo",
    model: "claude-sonnet-4-6",
    finished: true,
  };

  const tarefaLonga = "T".repeat(4500);
  const retornoLongo = "R".repeat(4500);
  const linhas = [
    linhaUser(tarefaLonga, "2026-12-11T19:50:00.000Z"),
    linhaAssistant([{ type: "text", text: retornoLongo }], "2026-12-11T19:51:00.000Z"),
    linhaAssistant([{ type: "tool_use", id: "t1", name: "Read" }], "2026-12-11T19:52:00.000Z"),
  ].join("\n");

  const resumo = resumoDoAgente({ meta, linhas, agora: AGORA });
  assert.equal(resumo.tarefa.length, 4000);
  assert.equal(resumo.retorno.length, 4000);
  assert.equal(resumo.ferramentas, 1);
});
