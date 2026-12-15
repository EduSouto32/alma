// Where the promotion's logs and message live: next to the execution's record. Pure function.
import path from "node:path";
import { LOGS_FOLDER } from "../execution/logPaths.mjs";

export function promotionPaths(pastaDaExecucao) {
  const folder = path.join(pastaDaExecucao, LOGS_FOLDER);
  return {
    check: path.join(folder, "check-promocao.log"),
    commit: path.join(folder, "promocao-commit.log"),
    mensagem: path.join(folder, "promocao-mensagem.txt"),
  };
}
