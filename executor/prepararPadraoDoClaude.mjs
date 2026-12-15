// O padrão que o Claude recebe em --append-system-prompt-file: o CLAUDE.md da alma com o EU.md no lugar da importação
// (o Claude, em modo restrito, não resolve o @EU.md). Fica numa pasta temporária do sistema criada por execução, nunca no repositório.
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { comEu } from "../standards/conteudo.mjs";
import { ErroDeMontagemDosAdaptadores } from "./erroDeMontagemDosAdaptadores.mjs";

// No Windows um antivírus ou indexador pode segurar o arquivo por instantes: tenta de novo antes de desistir.
const OPCOES_DA_REMOCAO = Object.freeze({ recursive: true, force: true, maxRetries: 5, retryDelay: 100 });

async function lerSeExiste(caminho) {
  try {
    return await readFile(caminho, "utf8");
  } catch (erro) {
    if (erro.code === "ENOENT") return null;
    throw erro;
  }
}

/**
 * @param {{ pastaDaAlma: string, pastaTemporaria?: string }} entrada
 * @returns {Promise<{ caminho: string, remover: () => Promise<void> }>}
 * @throws {ErroDeMontagemDosAdaptadores} se o CLAUDE.md da alma não existe
 */
export async function prepararPadraoDoClaude({ pastaDaAlma, pastaTemporaria = tmpdir() }) {
  const claudeMd = await lerSeExiste(path.join(pastaDaAlma, "CLAUDE.md"));
  if (claudeMd === null) throw new ErroDeMontagemDosAdaptadores(`CLAUDE.md não encontrado em ${pastaDaAlma}`);
  const eu = await lerSeExiste(path.join(pastaDaAlma, "EU.md")); // fora do Git: pode não existir nesta máquina
  const pasta = await mkdtemp(path.join(pastaTemporaria, "alma-padrao-"));
  const caminho = path.join(pasta, "padrao.md");
  try {
    await writeFile(caminho, comEu(claudeMd, eu));
  } catch (erro) {
    await rm(pasta, OPCOES_DA_REMOCAO);
    throw erro;
  }
  return { caminho, remover: () => rm(pasta, OPCOES_DA_REMOCAO) };
}
