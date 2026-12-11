import assert from "node:assert/strict";
import { test } from "node:test";
import { lerCotaDoOrca } from "./cotaDoOrca.mjs";

const AGORA = 1_700_000_000;

function orcaJson(series) {
  return JSON.stringify({ version: 1, series });
}

test("lê o último ponto da conta pedida, do Gemini e lista as contas do Claude ignorando default", () => {
  const conteudo = orcaJson({
    "local|claude|default|session": { windowMinutes: 300, points: [[AGORA - 60, 99, AGORA + 600]] },
    "local|claude|default|weekly": { windowMinutes: 10080, points: [[AGORA - 60, 88, AGORA + 600]] },
    "local|claude|pessoal|session": {
      windowMinutes: 300,
      points: [
        [AGORA - 600, 10, AGORA + 3600],
        [AGORA - 60, 42, AGORA + 3600],
      ],
    },
    "local|claude|pessoal|weekly": {
      windowMinutes: 10080,
      points: [[AGORA - 60, 65, null]],
    },
    "local|claude|trabalho|session": {
      windowMinutes: 300,
      points: [[AGORA - 60, 25, AGORA + 3600]],
    },
    "local|claude|trabalho|weekly": {
      windowMinutes: 10080,
      points: [[AGORA - 60, 12, AGORA + 3600]],
    },
    "local|antigravity|default|gemini-5h": {
      windowMinutes: 300,
      points: [
        [AGORA - 300, 50, AGORA + 1000],
        [AGORA - 30, 15, AGORA + 1000],
      ],
    },
    "local|antigravity|default|gemini-weekly": {
      windowMinutes: 10080,
      points: [[AGORA - 30, 30, AGORA + 5000]],
    },
  });

  const resultado = lerCotaDoOrca({ conteudo, conta: "pessoal", agora: AGORA });
  assert.deepEqual(resultado, {
    claude: { sessao: 42, semana: 65 },
    gemini: { sessao: 15, semana: 30 },
    contasDoClaude: [
      { conta: "trabalho", pior: 25 },
      { conta: "pessoal", pior: 65 },
    ],
  });
});

test("leitura vencida (momento de zerar no passado ou igual a agora) vira 0", () => {
  const conteudo = orcaJson({
    "local|claude|pessoal|session": {
      windowMinutes: 300,
      points: [[AGORA - 600, 95, AGORA - 1]],
    },
    "local|claude|pessoal|weekly": {
      windowMinutes: 10080,
      points: [[AGORA - 600, 82, AGORA]],
    },
    "local|antigravity|default|gemini-5h": {
      windowMinutes: 300,
      points: [[AGORA - 600, 77, AGORA + 1]],
    },
    "local|antigravity|default|gemini-weekly": {
      windowMinutes: 10080,
      points: [[AGORA - 600, 54, null]],
    },
  });

  const resultado = lerCotaDoOrca({ conteudo, conta: "pessoal", agora: AGORA });
  assert.deepEqual(resultado.claude, { sessao: 0, semana: 0 });
  assert.deepEqual(resultado.gemini, { sessao: 77, semana: 54 });
  assert.deepEqual(resultado.contasDoClaude, [{ conta: "pessoal", pior: 0 }]);
});

test("conta inexistente devolve claude null, mas mantém gemini e contasDoClaude", () => {
  const conteudo = orcaJson({
    "local|claude|pessoal|session": { windowMinutes: 300, points: [[AGORA - 60, 30, AGORA + 600]] },
    "local|antigravity|default|gemini-5h": { windowMinutes: 300, points: [[AGORA - 60, 20, AGORA + 600]] },
  });

  const resultado = lerCotaDoOrca({ conteudo, conta: "nao-existe", agora: AGORA });
  assert.equal(resultado.claude, null);
  assert.deepEqual(resultado.gemini, { sessao: 20, semana: null });
  assert.deepEqual(resultado.contasDoClaude, [{ conta: "pessoal", pior: 30 }]);
});

test("conta default pedida explicitamente é lida em claude, mas continua fora de contasDoClaude", () => {
  const conteudo = orcaJson({
    "local|claude|default|session": { windowMinutes: 300, points: [[AGORA - 60, 55, AGORA + 600]] },
    "local|claude|default|weekly": { windowMinutes: 10080, points: [[AGORA - 60, 40, AGORA + 600]] },
  });

  const resultado = lerCotaDoOrca({ conteudo, conta: "default", agora: AGORA });
  assert.deepEqual(resultado.claude, { sessao: 55, semana: 40 });
  assert.deepEqual(resultado.contasDoClaude, []);
});

test("séries ausentes ou sem pontos viram null sem lançar exceção", () => {
  const conteudo = orcaJson({
    "local|claude|pessoal|session": { windowMinutes: 300, points: [] },
    "local|claude|pessoal|weekly": { windowMinutes: 10080, points: [] },
  });

  const resultado = lerCotaDoOrca({ conteudo, conta: "pessoal", agora: AGORA });
  assert.deepEqual(resultado, { claude: null, gemini: null, contasDoClaude: [] });
});

test("JSON inválido, vazio ou sem objeto series devolve tudo null/vazio sem lançar exceção", () => {
  const vazio = { claude: null, gemini: null, contasDoClaude: [] };

  for (const conteudo of ["{quebrado", "", "   ", null, undefined, "null", "[]", '{"version":1}']) {
    assert.deepEqual(lerCotaDoOrca({ conteudo, conta: "pessoal", agora: AGORA }), vazio);
  }
});
