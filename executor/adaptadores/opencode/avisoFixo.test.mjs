import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { AVISO_FIXO } from "./avisoFixo.mjs";

test("o aviso é o mesmo texto do passo 3 de agentes/opencode.md", async () => {
  const agente = await readFile(new URL("../../../agentes/opencode.md", import.meta.url), "utf8");
  assert.ok(agente.includes(`\`${AVISO_FIXO}\``), "o aviso de avisoFixo.mjs divergiu do agente opencode");
});
