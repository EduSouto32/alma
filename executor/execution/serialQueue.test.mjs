import assert from "node:assert/strict";
import { test } from "node:test";
import { createSerialQueue } from "./serialQueue.mjs";

test("roda uma tarefa por vez, na ordem em que foram pedidas", async () => {
  const fila = createSerialQueue();
  const eventos = [];
  const tarefa = (nome, espera) => fila(async () => {
    eventos.push(`inicio ${nome}`);
    await new Promise((resolve) => setTimeout(resolve, espera));
    eventos.push(`fim ${nome}`);
  });
  await Promise.all([tarefa("a", 30), tarefa("b", 1)]);
  assert.deepEqual(eventos, ["inicio a", "fim a", "inicio b", "fim b"]);
});

test("a falha de uma tarefa rejeita só quem a pediu e a fila segue", async () => {
  const fila = createSerialQueue();
  const falha = fila(async () => { throw new Error("quebrou"); });
  const seguinte = fila(async () => "ok");
  await assert.rejects(falha, /quebrou/);
  assert.equal(await seguinte, "ok");
});
