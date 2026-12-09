import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { instalarOrbit } from "./instalarOrbit.mjs";

const raiz = mkdtempSync(join(tmpdir(), "alma-orbit-"));
after(() => rmSync(raiz, { recursive: true, force: true }));

const COMMIT = "65d72b8c65dffee861b2cc0c094bda291bb37877";

function almaCom(nome, versao) {
  const alma = join(raiz, nome);
  mkdirSync(join(alma, "orbit"), { recursive: true });
  writeFileSync(join(alma, "orbit", "versao"), `${versao}\n`);
  return alma;
}

function gravador() {
  const comandos = [];
  return { comandos, rodar: (comando, argumentos) => comandos.push([comando, ...argumentos].join(" ")) };
}

test("primeira vez: clona, fixa o commit e roda o instalador da alma", () => {
  const alma = almaCom("primeira", COMMIT);
  const { comandos, rodar } = gravador();
  assert.equal(instalarOrbit(alma, join(raiz, "casa-nova"), rodar, "linux"), "HM Orbit 65d72b8 instalado");
  assert.match(comandos[0], /^git clone --quiet https:\/\/github\.com\/rodrigohighermind\/highermind-skills\.git /);
  assert.ok(comandos[1].endsWith(`checkout --quiet ${COMMIT}`));
  assert.ok(comandos[2].startsWith("python3 ") && comandos[2].endsWith("--apply"));
});

test("já instalado: busca em vez de clonar; no Windows o Python é python", () => {
  const alma = almaCom("atualizar", COMMIT);
  const casa = join(raiz, "casa-com-orbit");
  mkdirSync(join(casa, ".hm-skills-orbit"), { recursive: true });
  const { comandos, rodar } = gravador();
  instalarOrbit(alma, casa, rodar, "win32");
  assert.ok(comandos[0].endsWith("fetch --quiet origin"));
  assert.ok(comandos[2].startsWith("python "));
});

for (const versao of ["main", "65d72b8", "", `${COMMIT}0`, COMMIT.toUpperCase()]) {
  test(`uma versão que não é commit inteiro ("${versao}") para antes de qualquer comando`, () => {
    const alma = almaCom(`ruim-${versao.length}-${versao.slice(0, 3)}`, versao);
    const { comandos, rodar } = gravador();
    assert.throws(() => instalarOrbit(alma, join(raiz, "casa"), rodar), /não é um commit inteiro/);
    assert.deepEqual(comandos, []);
  });
}

test("um comando que falha interrompe a instalação", () => {
  const alma = almaCom("falha", COMMIT);
  const rodar = (comando) => {
    if (comando === "git") throw new Error("git saiu com 128");
  };
  assert.throws(() => instalarOrbit(alma, join(raiz, "casa"), rodar), /git saiu com 128/);
});
