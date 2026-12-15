// O Claude guarda cada projeto em `projects/<slug>/`: o caminho com tudo que não é letra ou número trocado por `-`.

/** O slug do Claude para um caminho (`C:\Projetos\soul-agents` vira `C--Projetos-alma`). Função pura. */
export function pathSlug(caminho) {
  return caminho.replace(/[^A-Za-z0-9]/g, "-");
}

/** Dois slugs são o mesmo projeto mesmo com maiúsculas diferentes (existem `C--Projetos-x` e `c--Projetos-x`). */
export function sameSlug(a, b) {
  return a.toLowerCase() === b.toLowerCase();
}
