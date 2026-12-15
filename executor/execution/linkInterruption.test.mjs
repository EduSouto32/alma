import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { test } from "node:test";
import { linkInterruption } from "./linkInterruption.mjs";

for (const sinal of ["SIGINT", "SIGTERM"]) {
  test(`${sinal} aborta o controle`, () => {
    const processo = new EventEmitter();
    const controle = new AbortController();
    linkInterruption(controle, processo);
    processo.emit(sinal);
    assert.equal(controle.signal.aborted, true);
  });
}

test("desligar remove os handlers dos dois sinais", () => {
  const processo = new EventEmitter();
  const desligar = linkInterruption(new AbortController(), processo);
  assert.equal(processo.listenerCount("SIGINT") + processo.listenerCount("SIGTERM"), 2);
  desligar();
  assert.equal(processo.listenerCount("SIGINT") + processo.listenerCount("SIGTERM"), 0);
});
