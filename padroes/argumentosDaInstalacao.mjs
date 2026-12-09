// Os argumentos do instalar.mjs. Função pura.

/** @returns {{ semOrbit: boolean, projetos: string | null }} */
export function lerArgumentos(argv) {
  const conhecidos = new Set(["--sem-orbit", "--projetos"]);
  const projetos = argv.indexOf("--projetos");
  const pastaDosProjetos = projetos === -1 ? null : argv[projetos + 1];
  if (projetos !== -1 && (!pastaDosProjetos || pastaDosProjetos.startsWith("--"))) {
    throw new Error("--projetos precisa da pasta, ex.: --projetos C:\Projetos");
  }
  const desconhecido = argv.find((arg, i) => arg.startsWith("--") && !conhecidos.has(arg) && !(projetos !== -1 && i === projetos + 1));
  if (desconhecido) throw new Error(`não conheço ${desconhecido}; use --projetos <pasta> e --sem-orbit`);
  return { semOrbit: argv.includes("--sem-orbit"), projetos: pastaDosProjetos };
}
