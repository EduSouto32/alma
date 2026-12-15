import assert from "node:assert/strict";
import { test } from "node:test";
import { RESPONSE_SCHEMA } from "../shared/responseSchema.mjs";
import { PINNED_NOTICE } from "./pinnedNotice.mjs";
import { buildOpencodePrompt } from "./buildOpencodePrompt.mjs";

test("opens with the opencode notice, includes task, done criteria and starting paths, omits write files and asks only for the schema JSON", () => {
  const prompt = buildOpencodePrompt({
    tarefa: "Where is X?",
    pronto: "The list with path and line.",
    partida: ["src/a/"],
    arquivos: ["src/nao-deve-aparecer/"],
  });
  assert.ok(prompt.startsWith(PINNED_NOTICE));
  assert.match(prompt, /Task:\nWhere is X\?/);
  assert.match(prompt, /Done when:\nThe list with path and line\./);
  assert.match(prompt, /Starting paths:\n- src\/a\//);
  assert.doesNotMatch(prompt, /may touch|nao-deve-aparecer/);
  assert.ok(prompt.includes(JSON.stringify(RESPONSE_SCHEMA)));
});
