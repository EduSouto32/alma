// Instala o HM Orbit na versão que a alma fixou (orbit/versao), em ~/.hm-skills-orbit.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";

const REPOSITORIO = "https://github.com/rodrigohighermind/highermind-skills.git";

/** Roda um comando mostrando a saída; falha com o comando e o código de saída. */
export function rodarComando(comando, argumentos) {
  const resultado = spawnSync(comando, argumentos, { stdio: "inherit" });
  if (resultado.error) throw new Error(`${comando} não rodou: ${resultado.error.message}`);
  if (resultado.status !== 0) throw new Error(`${comando} ${argumentos.join(" ")} saiu com ${resultado.status}`);
}

/**
 * Baixa (ou atualiza) o Orbit, fixa a versão e roda o instalador dele pelo nosso, que corrige o Windows.
 * A versão é conferida antes de qualquer comando: só um commit inteiro, nunca um branch ou tag que muda.
 * @param {{ pasta: string, versao: string, instalador: string }} orbit os locais do Orbit (destinos.mjs)
 */
export function instalarOrbit({ pasta, versao: arquivoDaVersao, instalador }, rodar = rodarComando, plataforma = process.platform) {
  const versao = readFileSync(arquivoDaVersao, "utf8").trim();
  if (!/^[0-9a-f]{40}$/.test(versao)) throw new Error(`orbit/versao não é um commit inteiro: "${versao}"`);

  if (existsSync(pasta)) rodar("git", ["-C", pasta, "fetch", "--quiet", "origin"]);
  else rodar("git", ["clone", "--quiet", REPOSITORIO, pasta]);
  rodar("git", ["-C", pasta, "-c", "advice.detachedHead=false", "checkout", "--quiet", versao]);

  const python = plataforma === "win32" ? "python" : "python3";
  rodar(python, [instalador, "--apply"]);
  return `HM Orbit ${versao.slice(0, 7)} instalado`;
}
