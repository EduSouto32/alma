// Builds the prompt for a read-mode part in OpenCode: the common prompt with the fixed notice
// plus the request to answer only in the JSON of RESPONSE_SCHEMA (OpenCode has no --json-schema). Pure function.
import { RESPONSE_SCHEMA } from "../shared/responseSchema.mjs";
import { buildPrompt } from "../shared/buildPrompt.mjs";
import { PRIVATE_PROFILE } from "./opencodeProfiles.mjs";

const FORMAT_INSTRUCTION =
  `Respond ONLY with a valid JSON object (no text before or after) that follows this schema exactly:\n${JSON.stringify(RESPONSE_SCHEMA)}`;

/**
 * @param {{ task: string, done: string, startPaths?: string[], files?: string[], fix?: { file: string, line: number | null, defect: string, fix: string }[] }} part
 * @param {import("./opencodeProfiles.mjs").OpencodeProfile} [profile]
 * @returns {string}
 */
export function buildOpencodePrompt(part, profile = PRIVATE_PROFILE) {
  return `${buildPrompt(part, "read", profile.warning)}\n\n${FORMAT_INSTRUCTION}`;
}
