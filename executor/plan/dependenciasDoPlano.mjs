// A ordem entre as partes: ciclo, quem vem antes de quem e as ondas. Funções puras sobre partes já com ids e dependeDe válidos.

/**
 * Um ciclo em dependeDe, como lista de ids (o primeiro se repete no fim), ou null.
 * @param {{ id: string, dependeDe: string[] }[]} partes
 * @returns {string[] | null}
 */
export function acharCiclo(partes) {
  const porId = new Map(partes.map((parte) => [parte.id, parte]));
  const estado = new Map(); // ausente: não visto; 1: no caminho atual; 2: resolvido
  const caminho = [];

  function visitar(id) {
    if (estado.get(id) === 2) return null;
    if (estado.get(id) === 1) return [...caminho.slice(caminho.indexOf(id)), id];
    estado.set(id, 1);
    caminho.push(id);
    for (const dependencia of porId.get(id)?.dependeDe ?? []) {
      const ciclo = visitar(dependencia);
      if (ciclo) return ciclo;
    }
    caminho.pop();
    estado.set(id, 2);
    return null;
  }

  for (const parte of partes) {
    const ciclo = visitar(parte.id);
    if (ciclo) return ciclo;
  }
  return null;
}

/**
 * Para cada parte, todas as que precisam terminar antes dela (diretas e indiretas). Exige plano sem ciclo.
 * @returns {Map<string, Set<string>>}
 */
export function antecessores(partes) {
  const porId = new Map(partes.map((parte) => [parte.id, parte]));
  const resultado = new Map();

  function de(id) {
    if (resultado.has(id)) return resultado.get(id);
    const conjunto = new Set();
    for (const dependencia of porId.get(id).dependeDe) {
      conjunto.add(dependencia);
      for (const anterior of de(dependencia)) conjunto.add(anterior);
    }
    resultado.set(id, conjunto);
    return conjunto;
  }

  for (const parte of partes) de(parte.id);
  return resultado;
}

/** Nenhuma das duas precisa esperar a outra: podem rodar ao mesmo tempo. */
export function podemRodarJuntas(a, b, mapaDeAntecessores) {
  return a !== b && !mapaDeAntecessores.get(a).has(b) && !mapaDeAntecessores.get(b).has(a);
}

/**
 * As ondas: cada parte entra na primeira onda depois de todas as que ela espera.
 * Dentro da onda, a ordem em que as partes foram escritas. Exige plano sem ciclo.
 * @returns {string[][]}
 */
export function ondasDoPlano(partes) {
  const porId = new Map(partes.map((parte) => [parte.id, parte]));
  const nivel = new Map();

  function nivelDe(id) {
    if (nivel.has(id)) return nivel.get(id);
    const valor = Math.max(-1, ...porId.get(id).dependeDe.map(nivelDe)) + 1;
    nivel.set(id, valor);
    return valor;
  }

  const ondas = [];
  for (const parte of partes) {
    const indice = nivelDe(parte.id);
    (ondas[indice] ??= []).push(parte.id);
  }
  return ondas;
}
