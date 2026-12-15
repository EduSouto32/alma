import assert from "node:assert/strict";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { textoDeAgente } from "./agenteParaTeste.mjs";
import { lerAgentes } from "./lerAgentes.mjs";

test("pasta ausente vira erro na lista, sem exceção", async () => {
  const { agentes, erros } = await lerAgentes(join(tmpdir(), "agentes-que-nao-existe"));
  assert.deepEqual(agentes, []);
  assert.match(erros[0], /agentes-que-nao-existe: não deu para ler a pasta \(ENOENT\)/);
});

test("lê os .md da pasta, ordenados, e junta os erros de todos", async () => {
  const pasta = await mkdtemp(join(tmpdir(), "agentes-"));
  await writeFile(join(pasta, "exemplo.md"), textoDeAgente());
  await writeFile(join(pasta, "ruim.md"), textoDeAgente({ porte: "x" }));
  await writeFile(join(pasta, "notas.txt"), "ignorado");
  const { agentes, erros } = await lerAgentes(pasta);
  assert.deepEqual(agentes.map((a) => a.nome), ["exemplo"]);
  assert.equal(erros.length, 2);
});
