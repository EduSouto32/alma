// The text of each copy: the whole CLAUDE.md, with a notice at the top. Pure functions.
import { signatureOf } from "./signature.mjs";

/** The start of the first line of every generated copy; after it comes the content signature. */
export const BRAND = "<!-- soul-agents:generated";

/** The marker of copies generated before the rename to soul-agents: still recognized, so they are updated instead of treated as hand-written. */
const LEGACY_BRANDS = ["<!-- padroes:gerado"];

/** Is this text a copy this script generated (current or legacy marker)? */
export const isGenerated = (text) => text.includes(BRAND) || LEGACY_BRANDS.some((brand) => text.includes(brand));

const withoutBom = (text) => text.replace(/^﻿/, "");

/** @param {string} source the CLAUDE.md content  @param {string} agent the name of the agent that receives it */
export function buildCopy(source, agent) {
  const notice = [
    `<!-- Copy for ${agent}, generated from the CLAUDE.md of the soul-agents repository by standards/sync.mjs.`,
    "     Do not edit here: edit the soul-agents CLAUDE.md, and the next Claude session updates this copy. -->",
    "",
    `> These are the user's global instructions, the same for every agent they use. Where the text mentions`,
    `> tools only Claude has (agents in \`~/.claude/agents\`, skills with \`/\`), ignore that part; the rest applies to you equally.`,
    "",
  ].join("\n");
  const body = `${notice}\n${withoutBom(source)}`;
  return `${BRAND} ${signatureOf(body)} -->\n${body}`;
}

/** The CLAUDE.md line that imports what belongs only to the person. Claude resolves it itself; in the copies, it becomes the text. */
export const OWNER_IMPORT = "@OWNER.md";

/**
 * The CLAUDE.md with the OWNER.md in place of the line that imports it, for the agents that cannot import.
 * @param {string} source  @param {string | null} owner the OWNER.md, or null when it does not exist (the line disappears)
 */
export function withOwner(source, owner) {
  const line = new RegExp(`^${OWNER_IMPORT.replace(".", "\\.")}[ \\t]*\\r?$`, "m");
  return source.replace(line, () => (owner === null ? "" : withoutBom(owner).trim()));
}

/**
 * Can it overwrite? Only a file that does not exist, that this script generated, or that is an old copy of the
 * CLAUDE.md itself. A file written by hand with other content is kept. Whoever overwrites an old copy without the
 * marker keeps a backup first (it may have a passage added by hand).
 */
export function canOverwrite(current, source) {
  if (current === null) return true;
  if (isGenerated(current)) return true;
  return bodyOf(current).startsWith(bodyOf(source).slice(0, MINIMUM_SIZE));
}

const bodyOf = (text) => withoutBom(text).replace(/\r\n/g, "\n").replace(/^# (AGENTS|GEMINI|QWEN|CLAUDE)\.md\n/, "").trim();

/** Less than this is not the standard: it is a truncated CLAUDE.md or a checkout in the middle of a merge. */
const MINIMUM_SIZE = 200;

/**
 * Is the source fit to sync? Empty or short, it would erase the standard from every copy and, since every text starts
 * with "", would let any hand-written file be overwritten.
 */
export const sufficientSource = (source) => bodyOf(source).length >= MINIMUM_SIZE;
