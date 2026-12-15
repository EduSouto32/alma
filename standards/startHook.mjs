// O gancho que roda a sincronização quando uma sessão do Claude começa. Função pura sobre o settings.json.

/** O comando do gancho; `standards/sync.mjs` no caminho é o que identifica o nosso entre os outros. */
export function hookFor(script) {
  return { type: "command", command: "node", args: [script.replaceAll("\\", "/")], timeout: 30 };
}

// The script's earlier paths, so a hook installed by an older version is replaced instead of duplicated.
const CAMINHOS_DO_SCRIPT = ["standards/sync.mjs", "standards/sincronizar.mjs", "padroes/sincronizar.mjs"];
const ehNosso = (gancho) =>
  [gancho?.command, ...(gancho?.args ?? [])].some((parte) => CAMINHOS_DO_SCRIPT.some((caminho) => String(parte).replaceAll("\\", "/").includes(caminho)));

/**
 * Devolve o settings com o gancho em SessionStart, sem tocar nos ganchos dos outros (os do Orca ficam). Um gancho
 * nosso que aponta para outro lugar (a soulAgents mudou de pasta, ou a versão de antes da soulAgents) é trocado pelo certo.
 * @returns {{ settings: object, mudou: boolean }}
 */
export function withStartHook(settings, script) {
  const atual = settings ?? {};
  const certo = hookFor(script);
  const grupos = atual.hooks?.SessionStart ?? [];
  const igualAoCerto = (gancho) => JSON.stringify(gancho) === JSON.stringify(certo);

  const nossos = grupos.flatMap((grupo) => (grupo.hooks ?? []).filter(ehNosso));
  if (nossos.length === 1 && igualAoCerto(nossos[0])) return { settings: atual, mudou: false };

  const semOsNossos = grupos
    .map((grupo) => ({ ...grupo, hooks: (grupo.hooks ?? []).filter((gancho) => !ehNosso(gancho)) }))
    .filter((grupo) => grupo.hooks.length > 0);
  return {
    settings: { ...atual, hooks: { ...atual.hooks, SessionStart: [...semOsNossos, { hooks: [certo] }] } },
    mudou: true,
  };
}
