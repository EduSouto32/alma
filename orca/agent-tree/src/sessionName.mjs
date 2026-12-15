// Derives a short, readable name for the session from its working directory. Pure function.

const DEFAULT_NAME = "session";

/**
 * Builds the short session label from the `cwd`.
 * On paths with the `workspaces` segment, joins the two following segments with ` · `.
 *
 * @param {string | null | undefined} cwd
 * @returns {string}
 */
export function sessionName(cwd) {
  if (typeof cwd !== "string") return DEFAULT_NAME;

  const segments = cwd
    .trim()
    .split(/[/\\]+/)
    .filter(Boolean);

  if (segments.length === 0) return DEFAULT_NAME;

  const workspacesIndex = segments.indexOf("workspaces");
  if (workspacesIndex !== -1 && workspacesIndex + 2 < segments.length) {
    return `${segments[workspacesIndex + 1]} · ${segments[workspacesIndex + 2]}`;
  }

  return segments[segments.length - 1];
}
