// Claude stores each project in `projects/<slug>/`: the path with every character that is not a letter or digit replaced by `-`.

/** The Claude slug for a path (`C:\Projetos\soul-agents` becomes `C--Projetos-soul-agents`). Pure function. */
export function pathSlug(path) {
  return path.replace(/[^A-Za-z0-9]/g, "-");
}

/** Two slugs are the same project even with different capitalization (`C--Projetos-x` and `c--Projetos-x` both exist). */
export function sameSlug(a, b) {
  return a.toLowerCase() === b.toLowerCase();
}
