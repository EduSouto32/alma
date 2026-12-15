import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  duracao,
  aiProportion,
  stateLabel,
} from "./treeDrawing.js";

describe("duracao", () => {
  it("retorna 0s para zero, valores sub-segundo e entradas inválidas", () => {
    assert.equal(duracao(0), "0s");
    assert.equal(duracao(500), "0s");
    assert.equal(duracao(999), "0s");
    assert.equal(duracao(-1000), "0s");
    assert.equal(duracao(Number.NaN), "0s");
    assert.equal(duracao(Number.POSITIVE_INFINITY), "0s");
    assert.equal(duracao(null), "0s");
    assert.equal(duracao(undefined), "0s");
  });

  it("formata segundos abaixo de 1 minuto respeitando o limite de 59 s", () => {
    assert.equal(duracao(4_000), "4s");
    assert.equal(duracao(59_000), "59s");
    assert.equal(duracao(59_999), "59s");
  });

  it("formata minutos e segundos a partir do limite exato de 60 s", () => {
    assert.equal(duracao(60_000), "1m 00s");
    assert.equal(duracao(65_000), "1m 05s");
    assert.equal(duracao(192_000), "3m 12s");
    assert.equal(duracao(3_599_000), "59m 59s");
    assert.equal(duracao(3_599_999), "59m 59s");
  });

  it("formata horas e minutos a partir do limite exato de 3600 s", () => {
    assert.equal(duracao(3_600_000), "1h 00m");
    assert.equal(duracao(3_900_000), "1h 05m");
    assert.equal(duracao(7_800_000), "2h 10m");
  });
});

describe("stateLabel", () => {
  it("devolve o texto em português para cada estado de agente", () => {
    assert.equal(stateLabel("rodando"), "Rodando");
    assert.equal(stateLabel("pronto"), "Pronto");
    assert.equal(stateLabel("bloqueado"), "Bloqueado");
    assert.equal(stateLabel("falta-contexto"), "Falta contexto");
    assert.equal(stateLabel("interrompido"), "Interrompido");
  });

  it("devolve o texto em português para os estados de sessão", () => {
    assert.equal(stateLabel("trabalhando"), "Trabalhando");
    assert.equal(stateLabel("parada"), "Parada");
  });

  it("devolve Desconhecido para estados não mapeados ou inválidos", () => {
    assert.equal(stateLabel("inexistente"), "Desconhecido");
    assert.equal(stateLabel(""), "Desconhecido");
    assert.equal(stateLabel(null), "Desconhecido");
    assert.equal(stateLabel(undefined), "Desconhecido");
  });
});

describe("aiProportion", () => {
  it("não divide por zero com lista vazia ou entrada inválida", () => {
    assert.deepEqual(aiProportion([]), { gemini: 0, claude: 0 });
    assert.deepEqual(aiProportion(null), { gemini: 0, claude: 0 });
    assert.deepEqual(aiProportion(undefined), { gemini: 0, claude: 0 });
  });

  it("retorna zeros quando nenhum agente tem IA reconhecida", () => {
    assert.deepEqual(aiProportion([{ ia: "outra" }, {}]), {
      gemini: 0,
      claude: 0,
    });
  });

  it("calcula corretamente quando há apenas uma IA", () => {
    assert.deepEqual(aiProportion([{ ia: "gemini" }, { ia: "gemini" }]), {
      gemini: 1,
      claude: 0,
    });
    assert.deepEqual(aiProportion([{ ia: "claude" }]), {
      gemini: 0,
      claude: 1,
    });
  });

  it("calcula as frações corretas com agentes mistos", () => {
    assert.deepEqual(
      aiProportion([
        { ia: "gemini" },
        { ia: "claude" },
        { ia: "claude" },
        { ia: "claude" },
      ]),
      { gemini: 0.25, claude: 0.75 }
    );

    assert.deepEqual(
      aiProportion([{ ia: "gemini" }, { ia: "claude" }]),
      { gemini: 0.5, claude: 0.5 }
    );
  });
});
