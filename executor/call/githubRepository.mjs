// The owner and the repository of a github.com remote, over https or ssh. Any other address returns null. Pure function.
const FORMAT = /^(?:https:\/\/(?:[^@/\s]+@)?github\.com\/|git@github\.com:|ssh:\/\/git@github\.com\/)([A-Za-z0-9-]+)\/([A-Za-z0-9._-]+?)(?:\.git)?\/?$/;

/** @param {string} url @returns {{ dono: string, repositorio: string } | null} */
export function githubRepository(url) {
  const match = FORMAT.exec(url.trim());
  if (!match || /^\.{1,2}$/.test(match[2])) return null;
  return { dono: match[1], repositorio: match[2] };
}
