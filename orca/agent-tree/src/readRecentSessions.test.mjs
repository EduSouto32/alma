import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { readRecentSessions } from "./readRecentSessions.mjs";

const AGORA = Date.parse("2026-12-11T20:00:00.000Z");
const pastasTemporarias = [];

after(() => {
  for (const pasta of pastasTemporarias) {
    rmSync(pasta, { recursive: true, force: true });
  }
});

function criarPastaDeProjetos(prefixo) {
  const raiz = mkdtempSync(join(tmpdir(), `arvore-agentes-${prefixo}-`));
  pastasTemporarias.push(raiz);
  return raiz;
}

function gravarComMtime(caminho, conteudo, mtimeMs) {
  writeFileSync(caminho, conteudo, "utf8");
  const data = new Date(mtimeMs);
  utimesSync(caminho, data, data);
}

function escreverSessao(pastaProjetos, slug, sessionId, { linhas, mtimeMs }) {
  const pastaProjeto = join(pastaProjetos, slug);
  mkdirSync(pastaProjeto, { recursive: true });
  const caminhoJsonl = join(pastaProjeto, `${sessionId}.jsonl`);
  gravarComMtime(caminhoJsonl, linhas.join("\n"), mtimeMs);
  return { pastaProjeto, caminhoJsonl };
}

function escreverAgente(pastaProjeto, sessionId, nomeBase, { meta, linhas }) {
  const pastaSubagentes = join(pastaProjeto, sessionId, "subagents");
  mkdirSync(pastaSubagentes, { recursive: true });
  const caminhoMeta = join(pastaSubagentes, `${nomeBase}.meta.json`);
  writeFileSync(caminhoMeta, typeof meta === "string" ? meta : JSON.stringify(meta), "utf8");
  if (linhas !== undefined) {
    const caminhoJsonl = join(pastaSubagentes, `${nomeBase}.jsonl`);
    writeFileSync(caminhoJsonl, linhas.join("\n"), "utf8");
    return { caminhoMeta, caminhoJsonl };
  }
  return { caminhoMeta, caminhoJsonl: join(pastaSubagentes, `${nomeBase}.jsonl`) };
}

function comUmAgente({ pastaProjeto }, sessionId) {
  escreverAgente(pastaProjeto, sessionId, "agent-x", {
    meta: { agentType: "explorer", description: "d", toolUseId: `t-${sessionId}`, finished: true },
  });
}

test("pasta dos projetos inexistente devolve lista vazia sem erro", () => {
  const raiz = criarPastaDeProjetos("inexistente");
  const erros = [];

  const sessoes = readRecentSessions({
    pastaDosProjetos: join(raiz, "nao-existe"),
    agora: AGORA,
    aoFalhar: (mensagem, erro) => erros.push({ mensagem, erro }),
    cache: new Map(),
  });

  assert.deepEqual(sessoes, []);
  assert.deepEqual(erros, []);
});

test("extrai cwd dos primeiros 64 KB, aplica janela, ordena por mais recente e ignora sessão sem agentes", () => {
  const pastaProjetos = criarPastaDeProjetos("sem-subagentes");

  // Sessão recente, mas sem nenhum agente: não entra na árvore.
  escreverSessao(pastaProjetos, "proj-d", "sessao-sem-agentes", {
    linhas: [JSON.stringify({ type: "user", cwd: "/projetos/vazio" })],
    mtimeMs: AGORA - 10_000,
  });

  // Sessão recente e grande (> 64 KB) com cwd na 2ª linha.
  const preenchimento = JSON.stringify({ type: "assistant", texto: "x".repeat(80_000) });
  comUmAgente(escreverSessao(pastaProjetos, "proj-a", "sessao-recente", {
    linhas: [
      JSON.stringify({ type: "file-history-snapshot", timestamp: "2026-12-11T19:59:00.000Z" }),
      JSON.stringify({ type: "user", cwd: "/home/edu/workspaces/soul-agents/painel", timestamp: "2026-12-11T19:59:01.000Z" }),
      preenchimento,
    ],
    mtimeMs: AGORA - 30_000,
  }), "sessao-recente");

  // Sessão dentro da janela, porém parada (> 120 s).
  comUmAgente(escreverSessao(pastaProjetos, "proj-b", "sessao-parada", {
    linhas: [JSON.stringify({ type: "user", cwd: "C:\\Projetos\\api", timestamp: "2026-12-11T18:00:00.000Z" })],
    mtimeMs: AGORA - 2 * 60 * 60 * 1000,
  }), "sessao-parada");

  // Sessão fora da janela de 6h deve ser ignorada.
  escreverSessao(pastaProjetos, "proj-c", "sessao-antiga", {
    linhas: [JSON.stringify({ type: "user", cwd: "/projetos/antigo", timestamp: "2026-12-11T10:00:00.000Z" })],
    mtimeMs: AGORA - (6 * 60 * 60 * 1000 + 1000),
  });

  const sessoes = readRecentSessions({
    pastaDosProjetos: pastaProjetos,
    agora: AGORA,
    cache: new Map(),
  });

  assert.equal(sessoes.length, 2);
  assert.deepEqual(sessoes.map((s) => s.agentes.length), [1, 1]);
  const semAgentes = sessoes.map(({ agentes, ...resto }) => resto);
  assert.deepEqual(semAgentes[0], {
    id: "sessao-recente",
    nome: "soul-agents · painel",
    titulo: "",
    cwd: "/home/edu/workspaces/soul-agents/painel",
    estado: "trabalhando",
    ultimaAtividade: AGORA - 30_000,
  });
  assert.deepEqual(semAgentes[1], {
    id: "sessao-parada",
    nome: "api",
    titulo: "",
    cwd: "C:\\Projetos\\api",
    estado: "parada",
    ultimaAtividade: AGORA - 2 * 60 * 60 * 1000,
  });
});

test("respeita o limite maximo devolvendo apenas as sessões mais recentes", () => {
  const pastaProjetos = criarPastaDeProjetos("maximo");

  comUmAgente(escreverSessao(pastaProjetos, "proj", "s1", {
    linhas: [JSON.stringify({ cwd: "/p/s1" })],
    mtimeMs: AGORA - 300_000,
  }), "s1");
  comUmAgente(escreverSessao(pastaProjetos, "proj", "s2", {
    linhas: [JSON.stringify({ cwd: "/p/s2" })],
    mtimeMs: AGORA - 100_000,
  }), "s2");
  comUmAgente(escreverSessao(pastaProjetos, "proj", "s3", {
    linhas: [JSON.stringify({ cwd: "/p/s3" })],
    mtimeMs: AGORA - 200_000,
  }), "s3");

  const sessoes = readRecentSessions({
    pastaDosProjetos: pastaProjetos,
    agora: AGORA,
    maximo: 2,
    cache: new Map(),
  });

  assert.deepEqual(
    sessoes.map((s) => s.id),
    ["s2", "s3"],
  );
});

test("lê subagentes pronto, bloqueado, rodando, interrompido, meta sem jsonl e ignora linha JSON quebrada", () => {
  const pastaProjetos = criarPastaDeProjetos("subagentes");

  const { pastaProjeto } = escreverSessao(pastaProjetos, "proj-alma", "sessao-principal", {
    linhas: [JSON.stringify({ cwd: "/home/edu/workspaces/soul-agents/arvore" })],
    mtimeMs: AGORA - 5_000,
  });

  escreverAgente(pastaProjeto, "sessao-principal", "agent-pronto", {
    meta: {
      agentType: "implementer",
      description: "Implementa módulo",
      toolUseId: "id-pronto",
      model: "claude-sonnet-4-6",
      spawnDepth: 1,
      finished: true,
    },
    linhas: [
      JSON.stringify({ type: "user", message: { content: "Crie os módulos." }, timestamp: "2026-12-11T19:40:00.000Z" }),
      "{linha json quebrada no meio",
      JSON.stringify({
        type: "assistant",
        message: { content: [{ type: "tool_use", name: "Write" }, { type: "text", text: "Entregue." }] },
        timestamp: "2026-12-11T19:45:00.000Z",
      }),
    ],
  });

  escreverAgente(pastaProjeto, "sessao-principal", "agent-bloqueado", {
    meta: {
      agentType: "reviewer",
      description: "Revisa contrato",
      toolUseId: "id-bloqueado",
      model: "claude-sonnet-4-6",
      finished: true,
    },
    linhas: [
      JSON.stringify({ type: "user", message: { content: "Revise." }, timestamp: "2026-12-11T19:46:00.000Z" }),
      JSON.stringify({
        type: "assistant",
        message: { content: [{ type: "text", text: "STATUS: BLOQUEADO\nContrato ambíguo." }] },
        timestamp: "2026-12-11T19:47:00.000Z",
      }),
    ],
  });

  escreverAgente(pastaProjeto, "sessao-principal", "agent-interrompido", {
    meta: {
      agentType: "gemini",
      description: "Lê diretório",
      toolUseId: "id-interrompido",
      model: "gemini-2.5-pro",
      finished: false,
    },
    linhas: [
      JSON.stringify({ type: "user", message: { content: "Explore." }, timestamp: "2026-12-11T19:30:00.000Z" }),
      JSON.stringify({
        type: "assistant",
        message: { content: [{ type: "text", text: "Lendo..." }] },
        timestamp: "2026-12-11T19:40:00.000Z",
      }),
    ],
  });

  escreverAgente(pastaProjeto, "sessao-principal", "agent-rodando", {
    meta: {
      agentType: "tester",
      description: "Escreve testes",
      toolUseId: "id-rodando",
      model: "claude-haiku-4-5",
      finished: false,
    },
    linhas: [
      JSON.stringify({ type: "user", message: { content: "Teste tudo." }, timestamp: "2026-12-11T19:58:00.000Z" }),
      JSON.stringify({
        type: "assistant",
        message: { content: [{ type: "text", text: "Escrevendo..." }] },
        timestamp: "2026-12-11T19:59:30.000Z",
      }),
    ],
  });

  // Meta sem arquivo .jsonl ao lado.
  escreverAgente(pastaProjeto, "sessao-principal", "agent-sem-jsonl", {
    meta: {
      agentType: "gemini",
      description: "Acabou de subir",
      toolUseId: "id-sem-jsonl",
      model: "gemini-2.5-pro",
      finished: false,
    },
  });

  const [sessao] = readRecentSessions({
    pastaDosProjetos: pastaProjetos,
    agora: AGORA,
    cache: new Map(),
  });

  assert.equal(sessao.agentes.length, 5);
  assert.deepEqual(
    sessao.agentes.map((a) => ({ id: a.id, estado: a.estado, ia: a.ia })),
    [
      { id: "id-interrompido", estado: "interrompido", ia: "gemini" },
      { id: "id-pronto", estado: "pronto", ia: "claude" },
      { id: "id-bloqueado", estado: "bloqueado", ia: "claude" },
      { id: "id-rodando", estado: "rodando", ia: "claude" },
      { id: "id-sem-jsonl", estado: "rodando", ia: "gemini" },
    ],
  );
  assert.equal(sessao.agentes[1].ferramentas, 1);
  assert.equal(sessao.agentes[4].inicio, null);
});

test("erro de leitura ou meta.json inválido é reportado explicitamente sem derrubar os outros arquivos", () => {
  const pastaProjetos = criarPastaDeProjetos("erros");
  const erros = [];

  const { pastaProjeto } = escreverSessao(pastaProjetos, "proj-1", "sessao-1", {
    linhas: [JSON.stringify({ cwd: "/projetos/app" })],
    mtimeMs: AGORA - 10_000,
  });

  escreverAgente(pastaProjeto, "sessao-1", "agent-invalido", {
    meta: "{json corrompido",
  });

  escreverAgente(pastaProjeto, "sessao-1", "agent-valido", {
    meta: {
      agentType: "implementer",
      description: "Segue de pé",
      toolUseId: "id-ok",
      model: "claude-sonnet-4-6",
      finished: true,
    },
    linhas: [
      JSON.stringify({ type: "user", message: { content: "Faça." }, timestamp: "2026-12-11T19:59:00.000Z" }),
      JSON.stringify({
        type: "assistant",
        message: { content: [{ type: "text", text: "Feito." }] },
        timestamp: "2026-12-11T19:59:30.000Z",
      }),
    ],
  });

  const sessoes = readRecentSessions({
    pastaDosProjetos: pastaProjetos,
    agora: AGORA,
    aoFalhar: (mensagem, erro) => erros.push({ mensagem, erro }),
    cache: new Map(),
  });

  assert.equal(erros.length, 1);
  assert.match(erros[0].mensagem, /agent-invalido\.meta\.json/);
  assert.equal(sessoes.length, 1);
  assert.deepEqual(
    sessoes[0].agentes.map((a) => a.id),
    ["id-ok"],
  );
});

test("cache por mtime e tamanho evita releitura do que não mudou e atualiza quando o arquivo muda", () => {
  const pastaProjetos = criarPastaDeProjetos("cache");
  const cache = new Map();

  const { pastaProjeto, caminhoJsonl } = escreverSessao(pastaProjetos, "proj-cache", "sessao-cache", {
    linhas: [JSON.stringify({ cwd: "/projetos/original" })],
    mtimeMs: AGORA - 10_000,
  });

  const { caminhoMeta, caminhoJsonl: caminhoAgenteJsonl } = escreverAgente(pastaProjeto, "sessao-cache", "agent-1", {
    meta: {
      agentType: "implementer",
      description: "Inicial",
      toolUseId: "id-cache",
      model: "claude-sonnet-4-6",
      finished: false,
    },
    linhas: [
      JSON.stringify({ type: "user", message: { content: "Tarefa" }, timestamp: "2026-12-11T19:58:00.000Z" }),
    ],
  });

  const primeira = readRecentSessions({ pastaDosProjetos: pastaProjetos, agora: AGORA, cache });
  assert.equal(primeira[0].nome, "original");
  assert.equal(primeira[0].agentes[0].estado, "rodando");
  assert.ok(cache.has(caminhoJsonl));
  assert.ok(cache.has(caminhoMeta));
  assert.ok(cache.has(caminhoAgenteJsonl));

  // Substitui apenas o valor em cache mantendo a mesma chave mtime+tamanho:
  // prova que a segunda chamada não relê o arquivo do disco.
  const entradaCwd = cache.get(caminhoJsonl);
  cache.set(caminhoJsonl, { chave: entradaCwd.chave, valor: { cwd: "/projetos/do-cache", titulo: "" } });

  const segunda = readRecentSessions({ pastaDosProjetos: pastaProjetos, agora: AGORA, cache });
  assert.equal(segunda[0].nome, "do-cache");

  // Ao alterar tamanho e mtime no disco, o cache é invalidado e o arquivo volta a ser lido.
  gravarComMtime(
    caminhoJsonl,
    JSON.stringify({ cwd: "/projetos/atualizado-no-disco" }),
    AGORA - 5_000,
  );
  gravarComMtime(
    caminhoMeta,
    JSON.stringify({
      agentType: "implementer",
      description: "Concluído",
      toolUseId: "id-cache",
      model: "claude-sonnet-4-6",
      finished: true,
    }),
    AGORA - 4_000,
  );

  const terceira = readRecentSessions({ pastaDosProjetos: pastaProjetos, agora: AGORA, cache });
  assert.equal(terceira[0].nome, "atualizado-no-disco");
  assert.equal(terceira[0].agentes[0].estado, "pronto");
});
