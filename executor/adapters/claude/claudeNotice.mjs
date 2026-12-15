// The fixed notice that opens every Claude prompt. Pure function. Unlike agy's: here the terminal exists and git works,
// but only the check, as it is, and four ways of reading git are allowed.

/** @param {{ temTerminal: boolean, check?: string }} input */
export function buildClaudeNotice({ temTerminal, check }) {
  const rules = ["Rules for this run:"];
  if (temTerminal) {
    rules.push(
      check === undefined
        ? "only git status, git status --short, git diff and git diff HEAD; no other command."
        : `run the check exactly as it is, \`${check.trim()}\`, with no extra argument and without redirecting the output; and only git status, git status --short, git diff and git diff HEAD; no other command.`,
    );
    rules.push("Do not commit.");
  }
  rules.push("Do not leave this folder.", "Do not read .env, keys or certificates.");
  return rules.join(" ");
}
