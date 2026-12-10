// A ferramenta `rodar_testes` dos agentes da NVIDIA. Eles não têm terminal; esta é a única coisa que podem rodar.
// O comando é fixo (o rodarTestes.mjs da alma): o agente escolhe só a pasta e o filtro. Os testes rodam num container
// com a cópia do que ele já pode ler, sem as chaves e o ambiente da máquina e sem rede.
import { tool } from "@opencode-ai/plugin"
import { spawn } from "node:child_process"

const SCRIPT = "{{ALMA}}/ferramentas/rodarTestes.mjs"

export default tool({
  description:
    "Roda os testes do projeto num container isolado (sem rede, sem segredos) e devolve o resultado e o resumo da saída. " +
    "Use depois de escrever ou mudar código ou testes, e de novo depois de cada correção, até passar. " +
    "Pastas que dependem de arquivos bloqueados para você não compilam no container: nesse caso, diga isso no relatório.",
  args: {
    alvo: tool.schema
      .string()
      .optional()
      .describe("Pasta relativa à raiz do projeto com o go.mod, a solução .NET ou o package.json (ex.: frontend). Padrão: a raiz."),
    filtro: tool.schema
      .array(tool.schema.string())
      .optional()
      .describe(
        "Para rodar só parte: Go, pacotes (./internal/x/...); .NET, um projeto de teste; Node com node --test, os arquivos de teste. Vazio: tudo.",
      ),
  },
  async execute({ alvo, filtro }, contexto) {
    const projeto = contexto.worktree && contexto.worktree !== "/" ? contexto.worktree : contexto.directory
    const argumentos = [SCRIPT, "--projeto", projeto, "--alvo", alvo ?? ".", "--", ...(filtro ?? [])]
    return await new Promise<string>((resolver) => {
      const processo = spawn("node", argumentos, { signal: contexto.abort, windowsHide: true })
      let saida = ""
      processo.stdout.on("data", (pedaco) => (saida += pedaco))
      processo.stderr.on("data", (pedaco) => (saida += pedaco))
      processo.on("error", (erro) => resolver(`Não consegui rodar os testes: ${erro.message}`))
      processo.on("close", () => resolver(saida.trim() || "O rodarTestes.mjs terminou sem saída."))
    })
  },
})
