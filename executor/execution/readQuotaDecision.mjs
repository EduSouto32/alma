// Asks the quota to standards/quota.mjs (Claude and Gemini) and returns the decision. This is the standard reading; the tests inject another.
import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { quotaExitDecision } from "./quotaExitDecision.mjs";
import { ExecutionError } from "./executionError.mjs";

const run = promisify(execFile);
const TIMEOUT_MS = 60_000;
const QUOTA_SCRIPT = fileURLToPath(new URL("../../standards/quota.mjs", import.meta.url));

/** @returns {Promise<string>} "normal", "gemini-no-limite", "claude-no-limite" or "os-dois-no-limite" */
export async function readQuotaDecision() {
  try {
    const { stdout } = await run(process.execPath, [QUOTA_SCRIPT], {
      encoding: "utf8",
      timeout: TIMEOUT_MS,
      windowsHide: true,
    });
    return quotaExitDecision(stdout);
  } catch (error) {
    if (error instanceof ExecutionError) throw error;
    throw new ExecutionError(`could not read the quota (standards/quota.mjs): ${error.message}`, { cause: error });
  }
}
