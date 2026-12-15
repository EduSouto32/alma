// O que executar.mjs e retomar.mjs dividem: abrir o repositório, ligar a interrupção, imprimir o resultado e traduzir
// cada desfecho no código de saída (0 tudo pronto, 1 falhou ou deu erro, 3 parou pela cota, 2 uso errado ou recusado).
import { openRepository } from "./openRepository.mjs";
import { AdapterBuildError } from "./adapterBuildError.mjs";
import { RepositoryError } from "./repositoryError.mjs";
import { ExecutionError } from "./execution/executionError.mjs";
import { linkInterruption } from "./execution/linkInterruption.mjs";
import { executionsFolder } from "./execution/executionsFolder.mjs";
import { cleanWithWarning } from "./cleanWithWarning.mjs";

export const CODE_MISUSE = 2;
const CODIGO_DE_FALHA = 1;

export function recusar(mensagem) {
  console.error(mensagem);
  process.exitCode = CODE_MISUSE;
}

/**
 * @param {(ambiente: {
 *   raizDoRepo: string, pastaTemporaria: string, executionsFolder: string, sinal: AbortSignal, avisar: (linha: string) => void,
 *   aoTerminar: (limpar: () => Promise<void>) => void
 * }) => Promise<{ situacao: string, codigo: number, motivo: string | null, notas: string[], branchDaIntegracao: string | null, pastaDaExecucao: string }>} rodar
 *   aoTerminar registra a limpeza (a pasta temporária dos adaptadores) que roda no fim, com ou sem erro
 */
export async function runExecutorCommand(rodar) {
  let raizDoRepo;
  let pastaTemporaria;
  try {
    ({ raizDoRepo, pastaTemporaria } = await openRepository());
  } catch (erro) {
    if (erro instanceof RepositoryError) return recusar(erro.message);
    throw erro;
  }

  const controle = new AbortController();
  const desligar = linkInterruption(controle); // antes de montar: interromper durante a montagem também apaga a pasta temporária
  let limpar = async () => {};
  try {
    const resultado = await rodar({
      raizDoRepo, pastaTemporaria, executionsFolder: executionsFolder(raizDoRepo), sinal: controle.signal,
      avisar: (linha) => console.log(linha), aoTerminar: (funcao) => { limpar = funcao; },
    });
    for (const nota of resultado.notas) console.log(`Atenção, ${nota}`);
    if (resultado.motivo) console.log(`Motivo: ${resultado.motivo}`);
    console.log(`Situação: ${resultado.situacao}. Integração: ${resultado.branchDaIntegracao ?? "(não criada)"}. Registro: ${resultado.pastaDaExecucao}`);
    process.exitCode = resultado.codigo;
  } catch (erro) {
    if (erro instanceof AdapterBuildError) return recusar(erro.message);
    if (erro instanceof ExecutionError) return recusar(`${erro.name}: ${erro.message}`);
    console.error(`${erro.name}: ${erro.message}`);
    process.exitCode = CODIGO_DE_FALHA;
  } finally {
    desligar();
    await cleanWithWarning(limpar, (linha) => console.error(linha));
  }
}
