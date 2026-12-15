// O que executar.mjs e retomar.mjs dividem: abrir o repositório, ligar a interrupção, imprimir o resultado e traduzir
// cada desfecho no código de saída (0 tudo pronto, 1 falhou ou deu erro, 3 parou pela cota, 2 uso errado ou recusado).
import { abrirRepositorio } from "./abrirRepositorio.mjs";
import { ErroDeMontagemDosAdaptadores } from "./erroDeMontagemDosAdaptadores.mjs";
import { ErroDeRepositorio } from "./erroDeRepositorio.mjs";
import { ErroDeExecucao } from "./execution/erroDeExecucao.mjs";
import { ligarInterrupcao } from "./execution/ligarInterrupcao.mjs";
import { pastaDasExecucoes } from "./execution/pastaDasExecucoes.mjs";
import { limparComAviso } from "./limparComAviso.mjs";

export const CODIGO_DE_USO_ERRADO = 2;
const CODIGO_DE_FALHA = 1;

export function recusar(mensagem) {
  console.error(mensagem);
  process.exitCode = CODIGO_DE_USO_ERRADO;
}

/**
 * @param {(ambiente: {
 *   raizDoRepo: string, pastaTemporaria: string, pastaDasExecucoes: string, sinal: AbortSignal, avisar: (linha: string) => void,
 *   aoTerminar: (limpar: () => Promise<void>) => void
 * }) => Promise<{ situacao: string, codigo: number, motivo: string | null, notas: string[], branchDaIntegracao: string | null, pastaDaExecucao: string }>} rodar
 *   aoTerminar registra a limpeza (a pasta temporária dos adaptadores) que roda no fim, com ou sem erro
 */
export async function rodarComandoDoExecutor(rodar) {
  let raizDoRepo;
  let pastaTemporaria;
  try {
    ({ raizDoRepo, pastaTemporaria } = await abrirRepositorio());
  } catch (erro) {
    if (erro instanceof ErroDeRepositorio) return recusar(erro.message);
    throw erro;
  }

  const controle = new AbortController();
  const desligar = ligarInterrupcao(controle); // antes de montar: interromper durante a montagem também apaga a pasta temporária
  let limpar = async () => {};
  try {
    const resultado = await rodar({
      raizDoRepo, pastaTemporaria, pastaDasExecucoes: pastaDasExecucoes(raizDoRepo), sinal: controle.signal,
      avisar: (linha) => console.log(linha), aoTerminar: (funcao) => { limpar = funcao; },
    });
    for (const nota of resultado.notas) console.log(`Atenção, ${nota}`);
    if (resultado.motivo) console.log(`Motivo: ${resultado.motivo}`);
    console.log(`Situação: ${resultado.situacao}. Integração: ${resultado.branchDaIntegracao ?? "(não criada)"}. Registro: ${resultado.pastaDaExecucao}`);
    process.exitCode = resultado.codigo;
  } catch (erro) {
    if (erro instanceof ErroDeMontagemDosAdaptadores) return recusar(erro.message);
    if (erro instanceof ErroDeExecucao) return recusar(`${erro.name}: ${erro.message}`);
    console.error(`${erro.name}: ${erro.message}`);
    process.exitCode = CODIGO_DE_FALHA;
  } finally {
    desligar();
    await limparComAviso(limpar, (linha) => console.error(linha));
  }
}
