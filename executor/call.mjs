#!/usr/bin/env node
// node executor/call.mjs <gemini|opencode> --mode <read|implement|public> --task <file> [--folder <folder>]
// Makes a one-off call to an AI, with no agent in between. Exit: 0 DONE, 1 the AI failed or did not finish, 2 wrong usage or refused before running.
import { readFile } from "node:fs/promises";
import path from "node:path";
import { parseArgs } from "node:util";
import { AdapterError } from "./adapters/shared/adapterErrors.mjs";
import { callAi } from "./call/callAi.mjs";
import { CallError } from "./call/callError.mjs";
import { responseText } from "./call/responseText.mjs";
import { linkInterruption } from "./execution/linkInterruption.mjs";

const USAGE = "Usage: node executor/call.mjs <gemini|opencode> --mode <read|implement|public> --task <file> [--folder <folder>]";

function refuse(message) {
  console.error(message);
  process.exitCode = 2;
}

async function main() {
  let args;
  try {
    args = parseArgs({ allowPositionals: true, options: { mode: { type: "string" }, folder: { type: "string" }, task: { type: "string" } } });
  } catch (error) {
    return refuse(`${error.message}\n${USAGE}`);
  }
  const [ia, ...extra] = args.positionals;
  const { mode, folder, task: taskFile } = args.values;
  if (!ia || extra.length > 0 || !taskFile) return refuse(USAGE);

  let task;
  try {
    task = await readFile(taskFile, "utf8");
  } catch (error) {
    return refuse(`could not read the task: ${error.message}`);
  }

  const controller = new AbortController();
  const detach = linkInterruption(controller);
  try {
    const response = await callAi({ ia, mode, folder: folder && path.resolve(folder), task, signal: controller.signal });
    console.log(responseText({ ...response, ia, mode }));
    process.exitCode = response.status === "DONE" ? 0 : 1;
  } catch (error) {
    if (error instanceof CallError) return refuse(error.message);
    if (!(error instanceof AdapterError)) {
      console.error(`${error.name}: ${error.message}`);
      process.exitCode = 1;
      return;
    }
    const { message: pending, logFile = "no record", unrequestedFiles } = error;
    console.log(responseText({ ia, mode, status: "BLOCKED", summary: "", pending, logFile, files: unrequestedFiles.join(", ") }));
    process.exitCode = 1;
  } finally {
    detach();
  }
}

await main();
