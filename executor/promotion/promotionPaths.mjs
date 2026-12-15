// Where the promotion's logs and message live: next to the execution's record. Pure function.
import path from "node:path";
import { LOGS_FOLDER } from "../execution/logPaths.mjs";

export function promotionPaths(executionFolder) {
  const folder = path.join(executionFolder, LOGS_FOLDER);
  return {
    check: path.join(folder, "check-promotion.log"),
    commit: path.join(folder, "promotion-commit.log"),
    message: path.join(folder, "promotion-message.txt"),
  };
}
