// Os argumentos do `docker run` de uma fase de teste. Função pura.
//
// O isolamento está aqui: o container só vê o volume com a cópia do código (sem os ignorados pelo git e sem o que a
// NVIDIA não pode ler) e os volumes de cache; nenhuma pasta da máquina é montada, então nada da casa de quem roda
// (chaves SSH, logins). Nenhuma variável de ambiente da máquina (o `docker run` não herda o ambiente; só vai o que a
// receita define), sem privilégios e, no teste, sem rede.

/**
 * @param {{ nome: string, imagem: string, volume: string, pastaDeTrabalho: string, comando: string[], rede: boolean,
 *   ambiente: Record<string, string>, caches: Record<string, string> }} fase `volume`: o volume do Docker com o código
 */
export function argumentosDoDocker({ nome, imagem, volume, pastaDeTrabalho, comando, rede, ambiente, caches }) {
  const volumes = Object.entries(caches).flatMap(([cache, destino]) => ["--mount", `type=volume,src=alma-testes-${cache},dst=${destino}`]);
  const variaveis = Object.entries(ambiente).flatMap(([chave, valor]) => ["--env", `${chave}=${valor}`]);
  return [
    "run",
    "--rm",
    "--name",
    nome,
    "--network",
    rede ? "bridge" : "none",
    "--cap-drop",
    "ALL",
    "--security-opt",
    "no-new-privileges",
    "--pids-limit",
    "1024",
    "--memory",
    "6g",
    "--mount",
    `type=volume,src=${volume},dst=/src`,
    ...volumes,
    ...variaveis,
    "--workdir",
    `/src/${pastaDeTrabalho}`.replace(/\/\.?$/, ""),
    imagem,
    ...comando,
  ];
}
