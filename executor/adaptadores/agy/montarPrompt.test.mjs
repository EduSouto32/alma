import assert from "node:assert/strict";
import { test } from "node:test";
import { AVISO_FIXO } from "./avisoFixo.mjs";
import { montarPrompt } from "./montarPrompt.mjs";

const parte = { tarefa: "Faça X.", pronto: "X existe.", partida: ["src/a/", "src/b/"], arquivos: ["src/x/"] };

test("começa pelo aviso fixo e traz tarefa, pronto e caminhos de partida", () => {
  const prompt = montarPrompt(parte, "leitura");
  assert.ok(prompt.startsWith(AVISO_FIXO));
  assert.match(prompt, /Tarefa:\nFaça X\./);
  assert.match(prompt, /Pronto quando:\nX existe\./);
  assert.match(prompt, /Caminhos de partida:\n- src\/a\/\n- src\/b\//);
});

test("em implementação lista os arquivos que a parte pode tocar; em leitura, não", () => {
  assert.match(montarPrompt(parte, "implementacao"), /Arquivos que esta parte pode tocar[^\n]*\n- src\/x\//);
  assert.doesNotMatch(montarPrompt(parte, "leitura"), /pode tocar/);
});

test("sem partida nem arquivos, omite os blocos vazios", () => {
  const prompt = montarPrompt({ tarefa: "T", pronto: "P", partida: [], arquivos: undefined }, "implementacao");
  assert.doesNotMatch(prompt, /Caminhos de partida|pode tocar/);
});
