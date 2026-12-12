// Chama o Gemini ou o OpenCode direto, com os mesmos adaptadores do executor: confere o pedido, separa o material e roda.
// A pasta de trabalho (registro e, no público, o clone) fica fora do projeto; o clone sai no fim e o registro fica.
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { rodarNoAgy } from "../adaptadores/agy/rodarNoAgy.mjs";
import { PERFIL_PUBLICO } from "../adaptadores/opencode/perfisDoOpencode.mjs";
import { rodarNoOpencode } from "../adaptadores/opencode/rodarNoOpencode.mjs";
import { anexarArquivosSemPedido } from "../adaptadores/comum/anexarArquivosSemPedido.mjs";
import { lerStatusDaPasta } from "../adaptadores/comum/lerStatusDaPasta.mjs";
import { clonarRepositorioPublico } from "./clonarRepositorioPublico.mjs";
import { conferirWorktreeProprio } from "./conferirWorktreeProprio.mjs";
import { ErroDeChamada } from "./erroDeChamada.mjs";
import { segredoNaTarefa } from "./segredoNaTarefa.mjs";
import { validarChamada } from "./validarChamada.mjs";

const PAPEL_DO_MODO = Object.freeze({ leitura: "explorar", publico: "explorar", implementacao: "mecanico" });
const ADAPTADORES = Object.freeze({ gemini: rodarNoAgy, opencode: rodarNoOpencode });
const OPCOES_DA_REMOCAO = Object.freeze({ recursive: true, force: true, maxRetries: 5, retryDelay: 100 });

/** O que mudou no worktree vai no resultado e também no erro: uma falha no meio deixa trabalho pela metade. */
async function implementar({ rodar, mudados }) {
  let resposta;
  try {
    resposta = await rodar();
  } catch (erro) {
    await anexarArquivosSemPedido(erro, mudados);
    throw erro;
  }
  return { ...resposta, arquivos: (await mudados()).join(", ") };
}

/**
 * @param {{
 *   ia: string, modo: string, pasta?: string, tarefa: string, sinal?: AbortSignal, pastaTemporaria?: string,
 *   adaptadores?: Record<string, Function>, clonar?: typeof clonarRepositorioPublico,
 *   conferirWorktree?: typeof conferirWorktreeProprio, lerStatus?: typeof lerStatusDaPasta
 * }} pedido pasta é absoluta
 * @returns {Promise<{ status: string, resumo: string, pendente: string, registro: string, arquivos: string }>}
 *   arquivos: em implementação, o que mudou no worktree; em leitura, o que mudou sem pedido
 * @throws {ErroDeChamada} recusada antes de rodar
 * @throws {import("../adaptadores/comum/errosDoAdaptador.mjs").ErroDoAdaptador} a IA não devolveu uma resposta que sirva
 */
export async function chamarIa({
  ia, modo, pasta, tarefa, sinal, pastaTemporaria = tmpdir(),
  adaptadores = ADAPTADORES, clonar = clonarRepositorioPublico,
  conferirWorktree = conferirWorktreeProprio, lerStatus = lerStatusDaPasta,
}) {
  validarChamada({ ia, modo, pasta });
  if (tarefa.trim() === "") throw new ErroDeChamada("a tarefa está vazia");
  const segredo = segredoNaTarefa(tarefa);
  if (segredo) throw new ErroDeChamada(`a tarefa parece ter um segredo (${segredo}): tire-o antes de chamar`);
  if (modo === "implementacao") await conferirWorktree(pasta);

  const trabalho = await mkdtemp(path.join(pastaTemporaria, "alma-chamada-"));
  const registro = path.join(trabalho, "registro.log");
  const parte = { papel: PAPEL_DO_MODO[modo], tarefa };
  if (modo !== "publico") {
    const opcoes = { pasta, registro, sinal };
    if (modo === "implementacao") return implementar({ rodar: () => adaptadores[ia](parte, opcoes), mudados: async () => (await lerStatus(pasta)).split("\0").filter(Boolean) });
    const resposta = await adaptadores[ia](parte, opcoes);
    return { ...resposta, arquivos: resposta.arquivosSemPedido.join(", ") };
  }

  const material = path.join(trabalho, "material");
  try {
    if (pasta) await clonar({ pasta, destino: material });
    else await mkdir(material);
    // sem pasta o material é uma pasta vazia, que não é repositório: não há status a comparar
    const opcoes = { pasta: material, registro, sinal, perfil: PERFIL_PUBLICO, ...(pasta ? {} : { lerStatus: async () => "" }) };
    const resposta = await adaptadores[ia](parte, opcoes);
    return { ...resposta, arquivos: resposta.arquivosSemPedido.join(", ") };
  } finally {
    await rm(material, OPCOES_DA_REMOCAO);
  }
}
