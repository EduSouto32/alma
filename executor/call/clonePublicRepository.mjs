// Material do modo público: um clone novo, tirado do GitHub sem credencial. A pasta local nunca vai, porque pode ter arquivo ignorado
// ou mudança não publicada. Só 200 da API, também sem credencial, prova que o repositório é público.
import path from "node:path";
import { GitError } from "../worktrees/gitError.mjs";
import { runGit, LONG_TIMEOUT_MS } from "../worktrees/runGit.mjs";
import { CallError } from "./callError.mjs";
import { githubRepository } from "./githubRepository.mjs";

const PRAZO_DA_API_EM_MS = 30_000;

async function enderecoDoRemoto(pasta, git) {
  try {
    return await git(["remote", "get-url", "origin"], { cwd: pasta });
  } catch (erro) {
    if (erro instanceof GitError) throw new CallError(`modo público recusado: ${pasta} não tem um remoto origin`, { cause: erro });
    throw erro;
  }
}

/**
 * @param {{ pasta: string, destino: string, git?: typeof runGit, buscar?: typeof fetch }} entrada
 * @throws {CallError} se não dá para provar que o repositório é público
 */
export async function clonePublicRepository({ pasta, destino, git = runGit, buscar = fetch }) {
  const alvo = githubRepository(await enderecoDoRemoto(pasta, git));
  if (!alvo) throw new CallError("modo público recusado: o remoto origin não é do github.com");

  const nome = `${alvo.dono}/${alvo.repositorio}`;
  let status;
  try {
    const resposta = await buscar(`https://api.github.com/repos/${nome}`, { method: "HEAD", signal: AbortSignal.timeout(PRAZO_DA_API_EM_MS) });
    status = resposta.status;
  } catch (erro) {
    throw new CallError(`modo público recusado: a API do GitHub não respondeu (${erro.message})`, { cause: erro });
  }
  if (status !== 200) throw new CallError(`modo público recusado: a API do GitHub respondeu ${status} sem credencial, e só 200 prova que o repositório é público`);

  // fora do projeto: a configuração local dele (um insteadOf, por exemplo) poderia trocar o endereço que a API provou ser público
  await git(["-c", "credential.helper=", "clone", "-q", "--depth", "1", `https://github.com/${nome}.git`, destino], { cwd: path.dirname(destino), prazoEmMs: LONG_TIMEOUT_MS });
}
