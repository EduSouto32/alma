// O dono e o repositório de um remoto do github.com, em https ou ssh. Qualquer outro endereço devolve null. Função pura.
const FORMATO = /^(?:https:\/\/(?:[^@/\s]+@)?github\.com\/|git@github\.com:|ssh:\/\/git@github\.com\/)([A-Za-z0-9-]+)\/([A-Za-z0-9._-]+?)(?:\.git)?\/?$/;

/** @param {string} url @returns {{ dono: string, repositorio: string } | null} */
export function repositorioDoGithub(url) {
  const casado = FORMATO.exec(url.trim());
  if (!casado || /^\.{1,2}$/.test(casado[2])) return null;
  return { dono: casado[1], repositorio: casado[2] };
}
