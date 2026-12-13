// Põe um gancho da alma no settings.json de uma conta do Claude. Função pura.

const partes = (gancho) => [gancho?.command, ...(gancho?.args ?? [])].map((parte) => String(parte).replaceAll("\\", "/"));

/**
 * Devolve o settings com o gancho no evento, sem tocar nos ganchos dos outros (os do Orca ficam). Um gancho nosso que
 * aponta para outro lugar (a alma mudou de pasta) ou tem outro formato é trocado pelo certo.
 * @param {{ evento: string, matcher?: string, gancho: object, marca: string }} nosso `marca` é o fim do caminho do
 *   script, que identifica o nosso entre os outros
 * @returns {{ settings: object, mudou: boolean }}
 */
export function comGanchoDaAlma(settings, { evento, matcher, gancho: certo, marca }) {
  const atual = settings ?? {};
  const grupos = atual.hooks?.[evento] ?? [];
  const ehNosso = (gancho) => partes(gancho).some((parte) => parte.includes(marca));
  const igualAoCerto = (grupo, gancho) => grupo.matcher === matcher && JSON.stringify(gancho) === JSON.stringify(certo);

  const nossos = grupos.flatMap((grupo) => (grupo.hooks ?? []).filter(ehNosso).map((gancho) => ({ grupo, gancho })));
  if (nossos.length === 1 && igualAoCerto(nossos[0].grupo, nossos[0].gancho)) return { settings: atual, mudou: false };

  const semOsNossos = grupos
    .map((grupo) => ({ ...grupo, hooks: (grupo.hooks ?? []).filter((gancho) => !ehNosso(gancho)) }))
    .filter((grupo) => grupo.hooks.length > 0);
  const nosso = matcher === undefined ? { hooks: [certo] } : { matcher, hooks: [certo] };
  return { settings: { ...atual, hooks: { ...atual.hooks, [evento]: [...semOsNossos, nosso] } }, mudou: true };
}
