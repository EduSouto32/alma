import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";

const raiz = mkdtempSync(join(tmpdir(), "alma-avisar-"));
after(() => rmSync(raiz, { recursive: true, force: true }));
const SCRIPT = fileURLToPath(new URL("./avisar.mjs", import.meta.url));
const rodar = (entrada) =>
  spawnSync(process.execPath, [SCRIPT], { input: entrada, encoding: "utf8", env: { ...process.env, TEMP: raiz, TMP: raiz, TMPDIR: raiz } });
const ler = (id, command) => rodar(JSON.stringify({ session_id: "s", tool_use_id: id, tool_name: "Bash", tool_input: { command } }));

test("fica em silêncio abaixo do limite e responde no formato do gancho ao passar dele", () => {
  const abaixo = ler("1", "cat a.cs b.cs");
  assert.deepEqual([abaixo.status, abaixo.stdout], [0, ""]);
  const acima = ler("2", "cat c.cs d.cs e.cs f.cs g.cs h.cs");
  const { hookSpecificOutput } = JSON.parse(acima.stdout);
  assert.equal(hookSpecificOutput.hookEventName, "PostToolUse");
  assert.match(hookSpecificOutput.additionalContext, /abriu 8 arquivos/);
});

test("entrada quebrada sai com 1, que não bloqueia a ferramenta, e diz o que falhou", () => {
  const { status, stderr } = rodar("não é json");
  assert.equal(status, 1);
  assert.match(stderr, /Aviso de delegação falhou/);
});
