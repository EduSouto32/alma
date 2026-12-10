// Como testar uma pasta de projeto num container: a imagem, o preparo (com rede) e o teste (sem rede). Função pura:
// o que ela precisa ler entra por parâmetro.

/** Erro esperado: a pasta não é de uma pilha que a alma sabe testar, ou falta o que ela precisa. */
export class ErroDeReceita extends Error {}

const NODE_PADRAO = "24";

/**
 * @param {{ arquivos: string[], ler: (nome: string) => string | null, filtro?: string[] }} entrada
 *   `arquivos`: os nomes na pasta-alvo; `ler`: o conteúdo de um arquivo da pasta-alvo (ou da raiz do projeto), ou null.
 * @returns {{ pilha: string, imagem: string, preparo: string[], teste: string[], ambiente: Record<string, string>, caches: Record<string, string> }}
 */
export function receitaDeTeste({ arquivos, ler, filtro = [] }) {
  if (arquivos.includes("go.mod")) return receitaGo(ler("go.mod"), filtro);
  const solucao = arquivos.find((nome) => /\.slnx?$/i.test(nome)) ?? arquivos.find((nome) => /\.csproj$/i.test(nome));
  if (solucao) return receitaDotnet(solucao, ler("global.json"), ler(solucao), filtro);
  if (arquivos.includes("package.json")) return receitaNode(arquivos, ler, filtro);
  throw new ErroDeReceita("não achei go.mod, solução .NET (.sln, .slnx, .csproj) nem package.json na pasta-alvo");
}

function receitaGo(gomod, filtro) {
  const versao = gomod.match(/^toolchain\s+go(\d+\.\d+(?:\.\d+)?)/m)?.[1] ?? gomod.match(/^go\s+(\d+\.\d+(?:\.\d+)?)/m)?.[1];
  if (!versao) throw new ErroDeReceita("o go.mod não diz a versão do Go");
  return {
    pilha: "go",
    imagem: `golang:${versao}`,
    preparo: ["go", "mod", "download"],
    teste: ["go", "test", ...(filtro.length ? filtro : ["./..."])],
    ambiente: { GOMODCACHE: "/cache/gomod", GOCACHE: "/cache/gobuild", GOTOOLCHAIN: "local", GOFLAGS: "-buildvcs=false" },
    caches: { gomod: "/cache/gomod", gobuild: "/cache/gobuild" },
  };
}

function receitaDotnet(solucao, globalJson, projeto, filtro) {
  const global = globalJson ? JSON.parse(globalJson) : {};
  const versao =
    global.sdk?.version?.match(/^(\d+\.\d+)/)?.[1] ?? projeto?.match(/<TargetFrameworks?>net(\d+\.\d+)/)?.[1];
  if (!versao) throw new ErroDeReceita("não achei a versão do .NET (global.json ou TargetFramework)");
  if (filtro.length > 1) throw new ErroDeReceita("no .NET, o filtro é um projeto de teste só");
  const plataformaNova = global.test?.runner === "Microsoft.Testing.Platform";
  // Com um projeto de teste, só ele e as dependências dele são restaurados: a solução inteira pode ter projetos que não
  // vieram para o container (um arquivo de segredo bloqueado, por exemplo).
  const alvo = filtro[0] ?? solucao;
  const teste = plataformaNova
    ? ["dotnet", "test", filtro.length ? "--project" : "--solution", alvo, "--no-restore"]
    : ["dotnet", "test", alvo, "--no-restore"];
  return {
    pilha: "dotnet",
    imagem: `mcr.microsoft.com/dotnet/sdk:${versao}`,
    preparo: ["dotnet", "restore", alvo],
    teste,
    ambiente: { NUGET_PACKAGES: "/cache/nuget", DOTNET_CLI_TELEMETRY_OPTOUT: "1", DOTNET_NOLOGO: "1" },
    caches: { nuget: "/cache/nuget" },
  };
}

function receitaNode(arquivos, ler, filtro) {
  const pacote = JSON.parse(ler("package.json"));
  const script = pacote.scripts?.test;
  if (!script) throw new ErroDeReceita("o package.json não tem script de teste");
  const versao = (ler(".nvmrc") ?? pacote.engines?.node ?? NODE_PADRAO).match(/(\d+)/)?.[1] ?? NODE_PADRAO;
  // Sem scripts de instalação: um postinstall é código que ninguém revisou rodando com rede.
  const preparo = arquivos.includes("package-lock.json") ? ["npm", "ci", "--ignore-scripts"] : ["npm", "install", "--ignore-scripts"];
  // Com `node --test`, o filtro são os arquivos de teste; com outro executor, vai depois do `--` do npm.
  const teste = !filtro.length ? ["npm", "test"] : /^node\s+--test\b/.test(script) ? ["node", "--test", ...filtro] : ["npm", "test", "--", ...filtro];
  return {
    pilha: "node",
    imagem: `node:${versao}`,
    preparo,
    teste,
    ambiente: { npm_config_cache: "/cache/npm", npm_config_update_notifier: "false", CI: "1" },
    caches: { npm: "/cache/npm" },
  };
}
