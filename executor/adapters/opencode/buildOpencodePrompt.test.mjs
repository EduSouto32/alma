import assert from "node:assert/strict";
import { test } from "node:test";
import { RESPONSE_SCHEMA } from "../shared/responseSchema.mjs";
import { PINNED_NOTICE } from "./pinnedNotice.mjs";
import { buildOpencodePrompt } from "./buildOpencodePrompt.mjs";

test("abre com o aviso do opencode, traz tarefa, pronto e partida, omite arquivos de escrita e pede só o JSON do esquema", () => {
  const prompt = buildOpencodePrompt({
    tarefa: "Onde fica X?",
    pronto: "A lista com caminho e linha.",
    partida: ["src/a/"],
    arquivos: ["src/nao-deve-aparecer/"],
  });
  assert.ok(prompt.startsWith(PINNED_NOTICE));
  assert.match(prompt, /Tarefa:\nOnde fica X\?/);
  assert.match(prompt, /Pronto quando:\nA lista com caminho e linha\./);
  assert.match(prompt, /Caminhos de partida:\n- src\/a\//);
  assert.doesNotMatch(prompt, /pode tocar|nao-deve-aparecer/);
  assert.ok(prompt.includes(JSON.stringify(RESPONSE_SCHEMA)));
});
