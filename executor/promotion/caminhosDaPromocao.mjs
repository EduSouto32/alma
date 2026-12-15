// Onde ficam os logs e a mensagem da promoção: ao lado do registro da execução. Função pura.
import path from "node:path";
import { PASTA_DOS_LOGS } from "../execution/caminhosDosLogs.mjs";

export function caminhosDaPromocao(pastaDaExecucao) {
  const pasta = path.join(pastaDaExecucao, PASTA_DOS_LOGS);
  return {
    check: path.join(pasta, "check-promocao.log"),
    commit: path.join(pasta, "promocao-commit.log"),
    mensagem: path.join(pasta, "promocao-mensagem.txt"),
  };
}
