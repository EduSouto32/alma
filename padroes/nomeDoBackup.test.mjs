import assert from "node:assert/strict";
import { test } from "node:test";
import { nomeDoBackup } from "./nomeDoBackup.mjs";

const AGORA = new Date("2026-12-09T15:30:12.345Z");
const nada = () => false;

test("o nome leva data e hora até o segundo", () => {
  assert.equal(nomeDoBackup("/casa/CLAUDE.md", AGORA, nada), "/casa/CLAUDE.md.antes-da-alma-2026-12-09-153012");
});

test("no mesmo segundo, o segundo backup ganha um contador em vez de sobrescrever o primeiro", () => {
  const ocupados = new Set(["/casa/agents.antes-da-alma-2026-12-09-153012", "/casa/agents.antes-da-alma-2026-12-09-153012-2"]);
  assert.equal(nomeDoBackup("/casa/agents", AGORA, (nome) => ocupados.has(nome)), "/casa/agents.antes-da-alma-2026-12-09-153012-3");
});
