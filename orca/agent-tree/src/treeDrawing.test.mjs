import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  duracao,
  aiProportion,
  stateLabel,
} from "./treeDrawing.js";

describe("duracao", () => {
  it("returns 0s for zero, sub-second values and invalid inputs", () => {
    assert.equal(duracao(0), "0s");
    assert.equal(duracao(500), "0s");
    assert.equal(duracao(999), "0s");
    assert.equal(duracao(-1000), "0s");
    assert.equal(duracao(Number.NaN), "0s");
    assert.equal(duracao(Number.POSITIVE_INFINITY), "0s");
    assert.equal(duracao(null), "0s");
    assert.equal(duracao(undefined), "0s");
  });

  it("formats seconds below 1 minute, respecting the 59 s limit", () => {
    assert.equal(duracao(4_000), "4s");
    assert.equal(duracao(59_000), "59s");
    assert.equal(duracao(59_999), "59s");
  });

  it("formats minutes and seconds from the exact 60 s limit", () => {
    assert.equal(duracao(60_000), "1m 00s");
    assert.equal(duracao(65_000), "1m 05s");
    assert.equal(duracao(192_000), "3m 12s");
    assert.equal(duracao(3_599_000), "59m 59s");
    assert.equal(duracao(3_599_999), "59m 59s");
  });

  it("formats hours and minutes from the exact 3600 s limit", () => {
    assert.equal(duracao(3_600_000), "1h 00m");
    assert.equal(duracao(3_900_000), "1h 05m");
    assert.equal(duracao(7_800_000), "2h 10m");
  });
});

describe("stateLabel", () => {
  it("returns the English text for each agent state", () => {
    assert.equal(stateLabel("rodando"), "Running");
    assert.equal(stateLabel("pronto"), "Ready");
    assert.equal(stateLabel("bloqueado"), "Blocked");
    assert.equal(stateLabel("falta-contexto"), "Missing context");
    assert.equal(stateLabel("interrompido"), "Interrupted");
  });

  it("returns the English text for the session states", () => {
    assert.equal(stateLabel("trabalhando"), "Working");
    assert.equal(stateLabel("parada"), "Idle");
  });

  it("returns Unknown for unmapped or invalid states", () => {
    assert.equal(stateLabel("inexistente"), "Unknown");
    assert.equal(stateLabel(""), "Unknown");
    assert.equal(stateLabel(null), "Unknown");
    assert.equal(stateLabel(undefined), "Unknown");
  });
});

describe("aiProportion", () => {
  it("does not divide by zero with an empty list or invalid input", () => {
    assert.deepEqual(aiProportion([]), { gemini: 0, claude: 0 });
    assert.deepEqual(aiProportion(null), { gemini: 0, claude: 0 });
    assert.deepEqual(aiProportion(undefined), { gemini: 0, claude: 0 });
  });

  it("returns zeros when no agent has a recognized AI", () => {
    assert.deepEqual(aiProportion([{ ia: "outra" }, {}]), {
      gemini: 0,
      claude: 0,
    });
  });

  it("calculates correctly when there is only one AI", () => {
    assert.deepEqual(aiProportion([{ ia: "gemini" }, { ia: "gemini" }]), {
      gemini: 1,
      claude: 0,
    });
    assert.deepEqual(aiProportion([{ ia: "claude" }]), {
      gemini: 0,
      claude: 1,
    });
  });

  it("calculates the correct fractions with mixed agents", () => {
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
