// Em leitura o modo do CLI não impede escrita: se a execução falhou, o que mudou sem pedido vai no erro.
// Se a leitura do status também falhar, isso vai na mensagem, sem esconder o erro original.
import { ErroDoAdaptador } from "./errosDoAdaptador.mjs";

/** @param {unknown} erro @param {() => Promise<string[]>} mudou @returns {Promise<void>} */
export async function anexarArquivosSemPedido(erro, mudou) {
  if (!(erro instanceof ErroDoAdaptador)) return;
  try {
    erro.arquivosSemPedido = await mudou();
  } catch (erroDoStatus) {
    erro.message += `; e a leitura do status do git depois da execução também falhou: ${erroDoStatus.message}`;
  }
}
