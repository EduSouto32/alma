import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { instalarOrbit } from "./instalarOrbit.mjs";

const raiz = mkdtempSync(join(tmpdir(), "alma-orbit-"));
after(() => rmSync(raiz, { recursive: true, force: true }));

const COMMIT = "65d72b8c65dffee861b2cc0c094bda291bb37877";

/** Os locais do Orbit numa máquina de teste, com a versão fixada escrita e o Orbit instalado ou não. */
function orbitCom(nome, versao, { instalado = false } = {}) {
  const base = join(raiz, nome);
  mkdirSync(join(base, "alma", "orbit"), { recursive: true });
  writeFileSync(join(base, "alma", "orbit", "versao"), `${versao}\n`);
  const pasta = join(base, "casa", ".hm-skills-orbit");
  if (instalado) mkdirSync(pasta, { recursive: true });
  return { pasta, versao: join(base, "alma", "orbit", "versao"), instalador: join(base, "alma", "orbit", "instalar-orbit.py") };
}

function gravador() {
  const comandos = [];
  return { comandos, rodar: (comando, argumentos) => comandos.push([comando, ...argumentos].join(" ")) };
}

test("primeira vez: clona, fixa o commit e roda o instalador da alma", () => {
  const orbit = orbitCom("primeira", COMMIT);
  const { comandos, rodar } = gravador();
  assert.equal(instalarOrbit(orbit, rodar, "linux"), "HM Orbit 65d72b8 instalado");
  assert.equal(comandos[0], `git clone --quiet https://github.com/rodrigohighermind/highermind-skills.git ${orbit.pasta}`);
  assert.ok(comandos[1].endsWith(`checkout --quiet ${COMMIT}`));
  assert.equal(comandos[2], `python3 ${orbit.instalador} --apply`);
});

test("já instalado: busca em vez de clonar; no Windows o Python é python", () => {
  const orbit = orbitCom("atualizar", COMMIT, { instalado: true });
  const { comandos, rodar } = gravador();
  instalarOrbit(orbit, rodar, "win32");
  assert.ok(comandos[0].endsWith("fetch --quiet origin"));
  assert.ok(comandos[2].startsWith("python "));
});

for (const versao of ["main", "65d72b8", "", `${COMMIT}0`, COMMIT.toUpperCase()]) {
  test(`uma versão que não é commit inteiro ("${versao}") para antes de qualquer comando`, () => {
    const orbit = orbitCom(`ruim-${versao.length}-${versao.slice(0, 3)}`, versao);
    const { comandos, rodar } = gravador();
    assert.throws(() => instalarOrbit(orbit, rodar), /não é um commit inteiro/);
    assert.deepEqual(comandos, []);
  });
}

test("um comando que falha interrompe a instalação", () => {
  const orbit = orbitCom("falha", COMMIT);
  const rodar = (comando) => {
    if (comando === "git") throw new Error("git saiu com 128");
  };
  assert.throws(() => instalarOrbit(orbit, rodar), /git saiu com 128/);
});
