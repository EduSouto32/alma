import assert from "node:assert/strict";
import { test } from "node:test";
import { PAPEIS } from "../plano/papeis.mjs";
import { escolherExecutor } from "./escolherExecutor.mjs";

const TODOS = ["gemini", "opencode", "implementador", "testador"];
const sem = (...fora) => TODOS.filter((executor) => !fora.includes(executor));

/** Sozinha no plano, salvo quando o teste passa as partes. */
function escolher({ papel = "mecanico", revisar, parte = { id: "a", papel, revisar }, partes = [parte], decisao = "normal", disponiveis = TODOS, gravado = null } = {}) {
  return escolherExecutor({ parte, partes, decisao, disponiveis, gravado });
}

const exploracoes = [
  { id: "a", papel: "explorar" },
  { id: "x", papel: "front" },
  { id: "b", papel: "explorar" },
  { id: "c", papel: "explorar" },
  { id: "d", papel: "explorar" },
];
const explorar = (id, entrada = {}) => escolher({ parte: exploracoes.find((p) => p.id === id), partes: exploracoes, ...entrada });

// Por decisão e papel: quem roda sem revisar e com revisar. null = espera.
const TABELA = {
  normal: {
    explorar: ["gemini", "gemini"],
    front: ["gemini", "gemini"],
    mecanico: ["gemini", "gemini"],
    regra: ["implementador", "implementador"],
    "testes-de-dados": ["testador", "testador"],
  },
  "gemini-no-limite": {
    explorar: ["opencode", "opencode"],
    front: ["implementador", "implementador"],
    mecanico: ["implementador", "implementador"],
    regra: ["implementador", "implementador"],
    "testes-de-dados": ["testador", "testador"],
  },
  "claude-no-limite": {
    explorar: ["gemini", null],
    front: ["gemini", null],
    mecanico: ["gemini", null],
    regra: [null, null],
    "testes-de-dados": [null, null],
  },
  "os-dois-no-limite": {
    explorar: [null, null],
    front: [null, null],
    mecanico: [null, null],
    regra: [null, null],
    "testes-de-dados": [null, null],
  },
};

for (const [decisao, papeis] of Object.entries(TABELA)) {
  test(`${decisao}: cada papel, com e sem revisar, roda em quem a regra manda ou espera`, () => {
    assert.deepEqual(Object.keys(papeis), Object.keys(PAPEIS));
    for (const [papel, esperados] of Object.entries(papeis)) {
      for (const [indice, revisar] of [false, true].entries()) {
        const escolha = escolher({ papel, revisar, decisao });
        assert.equal(escolha.executor ?? null, esperados[indice], `${papel}, revisar: ${revisar}`);
        if (esperados[indice] === null) assert.match(escolha.espera, /no limite da cota/);
      }
    }
  });
}

test("só explorar divide as partes com a reserva, que é o opencode", () => {
  assert.equal(PAPEIS.explorar.reserva, "opencode");
  assert.deepEqual(Object.keys(PAPEIS).filter((papel) => PAPEIS[papel].divideComReserva), ["explorar"]);
});

test("explorar alterna pela posição entre as partes explorar, e isso não é troca", () => {
  assert.deepEqual(
    ["a", "b", "c", "d"].map((id) => explorar(id)),
    ["gemini", "opencode", "gemini", "opencode"].map((executor) => ({ executor, motivoDaTroca: null })),
  );
});

test("explorar uma parte que não está no plano é erro", () => {
  assert.throws(() => escolher({ papel: "explorar", partes: [] }), /não está no plano/);
});

test("gemini no limite: a troca leva o motivo, e quem já era do opencode não trocou", () => {
  const trocada = { executor: "opencode", motivoDaTroca: "Gemini no limite da cota" };
  assert.deepEqual(explorar("a", { decisao: "gemini-no-limite" }), trocada);
  assert.deepEqual(explorar("b", { decisao: "gemini-no-limite" }), { executor: "opencode", motivoDaTroca: null });
  assert.deepEqual(escolher({ papel: "front", decisao: "gemini-no-limite" }), {
    executor: "implementador",
    motivoDaTroca: "Gemini no limite da cota",
  });
});

test("claude no limite: a divisão com o opencode continua", () => {
  assert.equal(explorar("b", { decisao: "claude-no-limite" }).executor, "opencode");
});

test("os dois no limite: até a parte do opencode espera", () => {
  assert.match(explorar("b", { decisao: "os-dois-no-limite" }).espera, /Claude e Gemini/);
});

test("decisão null não troca nem espera por cota", () => {
  for (const papel of Object.keys(PAPEIS)) {
    assert.deepEqual(escolher({ papel, revisar: true, decisao: null }), {
      executor: PAPEIS[papel].executor,
      motivoDaTroca: null,
    });
  }
});

test("reserva indisponível: a parte espera e o motivo diz isso", () => {
  const decisao = "gemini-no-limite";
  assert.match(escolher({ decisao, disponiveis: sem("implementador") }).espera, /reserva implementador está indisponível/);
  assert.match(explorar("a", { decisao, disponiveis: sem("opencode") }).espera, /reserva opencode está indisponível/);
  assert.match(explorar("b", { decisao, disponiveis: sem("opencode") }).espera, /reserva opencode está indisponível/);
});

test("opencode indisponível na divisão: fica com o gemini, e o motivo diz isso", () => {
  assert.deepEqual(explorar("b", { disponiveis: sem("opencode") }), {
    executor: "gemini",
    motivoDaTroca: "opencode indisponível: a parte fica com gemini",
  });
});

test("executor do papel indisponível, sem limite de cota: espera em vez de trocar", () => {
  assert.deepEqual(escolher({ disponiveis: sem("gemini") }), { espera: "gemini indisponível" });
  assert.deepEqual(escolher({ papel: "regra", disponiveis: [] }), { espera: "implementador indisponível" });
  assert.deepEqual(explorar("b", { disponiveis: sem("gemini", "opencode") }), { espera: "gemini indisponível" });
});

const naReserva = { executor: "implementador", motivoDaTroca: "Gemini no limite da cota" };

test("executor gravado com folga é mantido, com o motivo da troca dele", () => {
  for (const decisao of ["normal", "gemini-no-limite", null]) {
    assert.deepEqual(escolher({ decisao, gravado: naReserva }), naReserva);
  }
  const noOpencode = { executor: "opencode", motivoDaTroca: "Gemini no limite da cota" };
  assert.deepEqual(explorar("a", { decisao: "claude-no-limite", gravado: noOpencode }), noOpencode);
});

test("executor gravado sem folga: vale a escolha normal", () => {
  assert.deepEqual(escolher({ decisao: "claude-no-limite", gravado: naReserva }), { executor: "gemini", motivoDaTroca: null });
  const noGemini = { executor: "gemini", motivoDaTroca: null };
  assert.deepEqual(escolher({ decisao: "gemini-no-limite", gravado: noGemini }), naReserva);
});

test("executor gravado indisponível: vale a escolha normal", () => {
  assert.deepEqual(escolher({ disponiveis: sem("implementador"), gravado: naReserva }), {
    executor: "gemini",
    motivoDaTroca: null,
  });
});

test("executor gravado não passa por cima da espera por cota", () => {
  const gravado = { executor: "gemini", motivoDaTroca: null };
  assert.ok(escolher({ revisar: true, decisao: "claude-no-limite", gravado }).espera);
  assert.ok(explorar("b", { decisao: "os-dois-no-limite", gravado: { executor: "opencode", motivoDaTroca: null } }).espera);
});

test("executor gravado que o papel não admite é ignorado: regra nunca troca", () => {
  const gravado = { executor: "gemini", motivoDaTroca: null };
  assert.deepEqual(escolher({ papel: "regra", gravado }), { executor: "implementador", motivoDaTroca: null });
  assert.ok(escolher({ papel: "regra", decisao: "claude-no-limite", gravado }).espera);
});
