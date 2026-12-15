// Onde ficam os logs e a mensagem da promoção: ao lado do registro da execução. Função pura.
import path from "node:path";
import { LOGS_FOLDER } from "../execution/logPaths.mjs";

export function promotionPaths(pastaDaExecucao) {
  const pasta = path.join(pastaDaExecucao, LOGS_FOLDER);
  return {
    check: path.join(pasta, "check-promocao.log"),
    commit: path.join(pasta, "promocao-commit.log"),
    mensagem: path.join(pasta, "promocao-mensagem.txt"),
  };
}
