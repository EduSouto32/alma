import assert from "node:assert/strict";
import { test } from "node:test";
import { ErroDeChamada } from "./erroDeChamada.mjs";
import { validarChamada } from "./validarChamada.mjs";

test("aceita só as combinações que existem", () => {
  for (const pedido of [
    { ia: "gemini", modo: "leitura", pasta: "/p" },
    { ia: "gemini", modo: "implementacao", pasta: "/p" },
    { ia: "opencode", modo: "leitura", pasta: "/p" },
    { ia: "opencode", modo: "publico", pasta: "/p" },
    { ia: "opencode", modo: "publico" },
  ]) assert.doesNotThrow(() => validarChamada(pedido));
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
  ]) assert.throws(() => validarChamada(pedido), ErroDeChamada, JSON.stringify(pedido));
});
