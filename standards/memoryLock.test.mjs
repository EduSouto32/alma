import assert from "node:assert/strict";
import { existsSync, mkdtempSync, rmSync, utimesSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { travar } from "./memoryLock.mjs";

const raiz = mkdtempSync(join(tmpdir(), "soul-agents-trava-"));
after(() => rmSync(raiz, { recursive: true, force: true }));

test("quem pega a trava impede os outros; liberada, ela pode ser pega de novo", () => {
  const caminho = join(raiz, "t1");
  const trava = travar(caminho, new Date());
  assert.ok(trava);
  assert.equal(travar(caminho, new Date()), null);
  trava.liberar();
  assert.equal(existsSync(caminho), false);
  assert.ok(travar(caminho, new Date()));
});

test("trava órfã (mais velha que a validade) é retomada; uma recente não", () => {
  const caminho = join(raiz, "t2");
  travar(caminho, new Date());
  const agora = new Date("2026-01-01T12:00:00Z");
  const haUmMinuto = new Date(agora.getTime() - 60_000);
  utimesSync(caminho, haUmMinuto, haUmMinuto);
  assert.equal(travar(caminho, agora), null);
  const haTresMinutos = new Date(agora.getTime() - 3 * 60_000);
  utimesSync(caminho, haTresMinutos, haTresMinutos);
  assert.ok(travar(caminho, agora));
});
