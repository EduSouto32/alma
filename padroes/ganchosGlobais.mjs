// Ganchos instalados no Claude de fora do Orca (os que rodam scripts de ~/.claude/hooks, como os do HM Orbit) valem
// em toda conta: cada perfil do Orca tem o próprio settings.json e não os herda sozinho. Funções puras.

const textoDo = (gancho) => [gancho?.command, ...(gancho?.args ?? [])].join(" ").replaceAll("\\", "/").toLowerCase();

/** O gancho roda um script da pasta de ganchos globais? */
export function ehGlobal(gancho, pastaDeGanchos) {
  return textoDo(gancho).includes(pastaDeGanchos.replaceAll("\\", "/").toLowerCase());
}

/** Os ganchos globais do settings de origem, por evento, com o matcher de cada um. */
export function ganchosGlobaisDe(settings, pastaDeGanchos) {
  const achados = [];
  for (const [evento, grupos] of Object.entries(settings?.hooks ?? {})) {
    for (const grupo of grupos ?? []) {
      for (const gancho of grupo.hooks ?? []) {
        if (ehGlobal(gancho, pastaDeGanchos)) achados.push({ evento, matcher: grupo.matcher, gancho });
      }
    }
  }
  return achados;
}

const mesmo = (a, b) => textoDo(a) === textoDo(b);

/**
 * Devolve o settings do perfil com os ganchos globais da origem, sem tocar nos dos outros (os do Orca ficam).
 * Um gancho global que já está lá com outro formato (timeout, matcher) é trocado pela versão da origem; um que saiu
 * da origem (ex.: o Orbit foi removido) sai do perfil, senão ele chamaria um script que não existe mais.
 * @returns {{ settings: object, mudou: boolean }}
 */
export function comGanchosGlobais(settings, globais, pastaDeGanchos) {
  const atual = structuredClone(settings ?? {});
  let mudou = false;

  const saiuDaOrigem = (h) => ehGlobal(h, pastaDeGanchos) && !globais.some(({ gancho }) => mesmo(gancho, h));
  for (const [evento, grupos] of Object.entries(atual.hooks ?? {})) {
    if (!(grupos ?? []).some((g) => (g.hooks ?? []).some(saiuDaOrigem))) continue;
    for (const g of grupos) g.hooks = (g.hooks ?? []).filter((h) => !saiuDaOrigem(h));
    atual.hooks[evento] = grupos.filter((g) => g.hooks.length > 0);
    if (atual.hooks[evento].length === 0) delete atual.hooks[evento];
    mudou = true;
  }

  for (const { evento, matcher, gancho } of globais) {
    const grupos = (atual.hooks ??= {})[evento] ??= [];
    const igual = grupos.some(
      (g) => g.matcher === matcher && (g.hooks ?? []).some((h) => JSON.stringify(h) === JSON.stringify(gancho)),
    );
    if (igual) continue;

    // Tira a versão antiga do mesmo gancho, se houver, e põe a atual.
    for (const g of grupos) g.hooks = (g.hooks ?? []).filter((h) => !mesmo(h, gancho));
    atual.hooks[evento] = grupos.filter((g) => g.hooks.length > 0);
    atual.hooks[evento].push(matcher === undefined ? { hooks: [gancho] } : { matcher, hooks: [gancho] });
    mudou = true;
  }
  return { settings: atual, mudou };
}
