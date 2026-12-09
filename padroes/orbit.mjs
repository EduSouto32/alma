// Instala o HM Orbit na versão que a alma fixou (orbit/versao), em ~/.hm-skills-orbit.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const REPOSITORIO = "https://github.com/rodrigohighermind/highermind-skills.git";

function rodar(comando, argumentos, opcoes = {}) {
  const resultado = spawnSync(comando, argumentos, { stdio: "inherit", ...opcoes });
  if (resultado.error) throw new Error(`${comando} não rodou: ${resultado.error.message}`);
  if (resultado.status !== 0) throw new Error(`${comando} ${argumentos.join(" ")} saiu com ${resultado.status}`);
}

/** Baixa (ou atualiza) o Orbit, fixa a versão e roda o instalador dele pelo nosso, que corrige o Windows. */
export function instalarOrbit(alma, casa) {
  const pasta = join(casa, ".hm-skills-orbit");
  const versao = readFileSync(join(alma, "orbit", "versao"), "utf8").trim();
  if (!/^[0-9a-f]{40}$/.test(versao)) throw new Error(`orbit/versao não é um commit inteiro: "${versao}"`);

  if (existsSync(pasta)) rodar("git", ["-C", pasta, "fetch", "--quiet", "origin"]);
  else rodar("git", ["clone", "--quiet", REPOSITORIO, pasta]);
  rodar("git", ["-C", pasta, "-c", "advice.detachedHead=false", "checkout", "--quiet", versao]);

  const python = process.platform === "win32" ? "python" : "python3";
  rodar(python, [join(alma, "orbit", "instalar-orbit.py"), "--apply"]);
  return `HM Orbit ${versao.slice(0, 7)} instalado`;
}

/** O Orbit só liga o kernel em pasta que ele reconhece como projeto; o `.orbit` liga em tudo abaixo de `pasta`. */
export function ligarOrbitEm(pasta) {
  const marcador = join(pasta, ".orbit");
  if (existsSync(marcador)) return null;
  writeFileSync(marcador, "Liga o kernel do HM Orbit em todos os projetos abaixo desta pasta (o Orbit não reconhece .NET nem monorepo sem marcador na raiz).\n", "utf8");
  return `kernel do Orbit ligado em tudo abaixo de ${pasta}`;
}
