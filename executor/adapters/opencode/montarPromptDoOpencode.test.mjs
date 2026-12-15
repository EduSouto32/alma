import assert from "node:assert/strict";
import { test } from "node:test";
import { ESQUEMA_DA_RESPOSTA } from "../shared/esquemaDaResposta.mjs";
import { AVISO_FIXO } from "./avisoFixo.mjs";
import { montarPromptDoOpencode } from "./montarPromptDoOpencode.mjs";

test("abre com o aviso do opencode, traz tarefa, pronto e partida, omite arquivos de escrita e pede só o JSON do esquema", () => {
  const prompt = montarPromptDoOpencode({
    tarefa: "Onde fica X?",
    pronto: "A lista com caminho e linha.",
    partida: ["src/a/"],
    arquivos: ["src/nao-deve-aparecer/"],
  });
  assert.ok(prompt.startsWith(AVISO_FIXO));
  assert.match(prompt, /Tarefa:\nOnde fica X\?/);
  assert.match(prompt, /Pronto quando:\nA lista com caminho e linha\./);
  assert.match(prompt, /Caminhos de partida:\n- src\/a\//);
  assert.doesNotMatch(prompt, /pode tocar|nao-deve-aparecer/);
  assert.ok(prompt.includes(JSON.stringify(ESQUEMA_DA_RESPOSTA)));
});
