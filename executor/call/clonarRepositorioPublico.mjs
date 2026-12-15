// Material do modo público: um clone novo, tirado do GitHub sem credencial. A pasta local nunca vai, porque pode ter arquivo ignorado
// ou mudança não publicada. Só 200 da API, também sem credencial, prova que o repositório é público.
import path from "node:path";
import { ErroDoGit } from "../worktrees/erroDoGit.mjs";
import { executarGit, PRAZO_LONGO_EM_MS } from "../worktrees/executarGit.mjs";
import { ErroDeChamada } from "./erroDeChamada.mjs";
import { repositorioDoGithub } from "./repositorioDoGithub.mjs";

const PRAZO_DA_API_EM_MS = 30_000;

async function enderecoDoRemoto(pasta, git) {
  try {
    return await git(["remote", "get-url", "origin"], { cwd: pasta });
  } catch (erro) {
    if (erro instanceof ErroDoGit) throw new ErroDeChamada(`modo público recusado: ${pasta} não tem um remoto origin`, { cause: erro });
    throw erro;
  }
}

/**
 * @param {{ pasta: string, destino: string, git?: typeof executarGit, buscar?: typeof fetch }} entrada
 * @throws {ErroDeChamada} se não dá para provar que o repositório é público
 */
export async function clonarRepositorioPublico({ pasta, destino, git = executarGit, buscar = fetch }) {
  const alvo = repositorioDoGithub(await enderecoDoRemoto(pasta, git));
  if (!alvo) throw new ErroDeChamada("modo público recusado: o remoto origin não é do github.com");

  const nome = `${alvo.dono}/${alvo.repositorio}`;
  let status;
  try {
    const resposta = await buscar(`https://api.github.com/repos/${nome}`, { method: "HEAD", signal: AbortSignal.timeout(PRAZO_DA_API_EM_MS) });
    status = resposta.status;
  } catch (erro) {
    throw new ErroDeChamada(`modo público recusado: a API do GitHub não respondeu (${erro.message})`, { cause: erro });
  }
  if (status !== 200) throw new ErroDeChamada(`modo público recusado: a API do GitHub respondeu ${status} sem credencial, e só 200 prova que o repositório é público`);

  // fora do projeto: a configuração local dele (um insteadOf, por exemplo) poderia trocar o endereço que a API provou ser público
  await git(["-c", "credential.helper=", "clone", "-q", "--depth", "1", `https://github.com/${nome}.git`, destino], { cwd: path.dirname(destino), prazoEmMs: PRAZO_LONGO_EM_MS });
}
