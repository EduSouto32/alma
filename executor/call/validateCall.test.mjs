import assert from "node:assert/strict";
import { test } from "node:test";
import { CallError } from "./callError.mjs";
import { validateCall } from "./validateCall.mjs";

test("aceita só as combinações que existem", () => {
  for (const pedido of [
    { ia: "gemini", modo: "leitura", pasta: "/p" },
    { ia: "gemini", modo: "implementacao", pasta: "/p" },
    { ia: "opencode", modo: "leitura", pasta: "/p" },
    { ia: "opencode", modo: "publico", pasta: "/p" },
    { ia: "opencode", modo: "publico" },
  ]) assert.doesNotThrow(() => validateCall(pedido));
});

test("recusa OpenCode implementando, Gemini público, IA ou modo desconhecido e falta de pasta", () => {
  for (const pedido of [
    { ia: "opencode", modo: "implementacao", pasta: "/p" },
    { ia: "gemini", modo: "publico", pasta: "/p" },
    { ia: "toString", modo: "leitura", pasta: "/p" },
    { ia: undefined, modo: "leitura", pasta: "/p" },
    { ia: "gemini", modo: undefined, pasta: "/p" },
    { ia: "gemini", modo: "leitura" },
    { ia: "opencode", modo: "leitura" },
  ]) assert.throws(() => validateCall(pedido), CallError, JSON.stringify(pedido));
});
