# Alma

Um padrão único para todos os seus agentes de IA, em qualquer conta e em qualquer máquina.

Quem usa vários agentes (Claude em mais de uma conta, Codex, Gemini, Copilot, OpenCode com modelos abertos) tem um arquivo de instruções globais em cada um, e cada um começa do zero. A alma é a fonte única: um `CLAUDE.md` com um padrão de engenharia e design, um `EU.md` com o que é só seu, os agentes de apoio e um script que leva tudo isso para cada ferramenta instalada e mantém em dia sozinho.

O padrão que está aqui é opinativo (world-class, uma responsabilidade por arquivo, CQRS, front por feature, testes junto). Use como está ou mude no seu fork.

## O que tem aqui

| Pasta | O que é |
|---|---|
| `CLAUDE.md` | O padrão: qualidade de código (uma responsabilidade por arquivo, CQRS, front por feature, testes em `__tests__/`), design, fluxo com agentes, uma sessão por assunto e as leis de trabalho (pronto é com prova, cirúrgico, backup antes do destrutivo). |
| `EU.exemplo.md` | O modelo do `EU.md`: quem você é, como trabalha, o idioma. A sincronização cria o seu `EU.md` a partir dele, fora do Git. |
| `skills/` | Skills genéricas (caso de uso de backend, feature de frontend, desenho de tela com os vícios a evitar, revisão de tela), ligadas no Claude, Codex, Gemini/Antigravity e Copilot (o OpenCode lê as do Claude). O que é de um projeto fica no projeto. |
| `claude/agents/` | Agentes do Claude Code: `explorador` (Haiku, só leitura), `implementador` (Sonnet), `testador` (Haiku), `revisor` (Sonnet, só aponta). |
| `opencode/` | Configuração do OpenCode (modelo da NVIDIA, nenhum agente com terminal, leitura de segredos e busca por conteúdo negadas), os agentes dele e a ferramenta `rodar_testes`. |
| `ferramentas/` | `nvidia.mjs`: o orquestrador passa uma tarefa a um agente da NVIDIA numa linha e recebe só a resposta final. `rodarTestes.mjs`: os testes de uma pasta num container sem segredo e sem rede, com a saída num registro (é o que o `rodar_testes` chama). |
| `padroes/` | A sincronização e o instalador: geram as cópias, ligam as contas do Claude e rodam a cada sessão. |
| `instalar.mjs` | Prepara uma máquina nova. |

## Como fica numa máquina

```
~/alma/CLAUDE.md  ──────────────►  fonte única (importa o ~/alma/EU.md no fim)
   │
   ├─ Claude Code (fora do Orca e cada perfil do Orca)
   │     CLAUDE.md = @~/alma/CLAUDE.md      agents/ ─► ~/alma/claude/agents
   │     skills/<nome> ─► ~/alma/skills/<nome> (também no Codex, Gemini e Copilot)
   │     SessionStart roda padroes/sincronizar.mjs
   │
   ├─ Codex, Gemini/Antigravity, Copilot, Qwen, Cursor, Windsurf (os instalados)
   │     cópia gerada do CLAUDE.md com o EU.md
   │
   └─ OpenCode
         opencode.jsonc gerado do modelo     agents/ ─► ~/alma/opencode/agents
```

O Claude importa os arquivos direto. Os outros agentes não têm como importar, então recebem uma cópia marcada como gerada, refeita sempre que a fonte muda. Um arquivo de instruções escrito à mão nunca é sobrescrito: o script avisa e deixa. Cada cópia gerada leva na primeira linha a assinatura (hash) do próprio conteúdo. Uma cópia que alguém editou depois de gerada, ou uma cópia antiga do padrão feita à mão (sem a marca), é atualizada, mas antes vai inteira para `<nome>.antes-da-alma-<data>-<hora>`, porque pode ter um trecho escrito à mão. Vale o mesmo para a configuração do OpenCode. Toda gravação passa por um arquivo temporário, então um arquivo nunca fica pela metade. Com o `CLAUDE.md` vazio ou curto demais (arquivo truncado, merge pela metade), nada é sincronizado.

## Usar a sua própria alma

Precisa de Node 22+ e Git.

1. Faça um fork deste repositório e clone o seu fork em `~/alma`:

   ```bash
   git clone https://github.com/<voce>/alma.git ~/alma
   cd ~/alma
   node instalar.mjs
   ```

2. Escreva no `~/alma/EU.md` quem você é, como trabalha e o idioma que quer. Ele fica fora do Git (o repositório é público) e, em conflito, vale mais que o `CLAUDE.md`.
3. Ajuste o `CLAUDE.md` ao seu padrão, rode `npm test`, faça commit e push no seu fork.

O instalador:

1. faz o `~/.claude/CLAUDE.md` importar a alma;
2. liga `~/.claude/agents` e `~/.config/opencode/agents` às pastas da alma;
3. roda a sincronização, que cria o `EU.md` e dali em diante roda sozinha a cada sessão do Claude.

Nada que já existia é apagado: o que estava no caminho vai para `<nome>.antes-da-alma-<data>-<hora>`, com um contador se esse nome já existir. Rodar de novo não estraga nada: um `~/.claude/CLAUDE.md` que já importa a alma só tem a importação acertada, e o que você escreveu nele fica.

Instale e sincronize sempre da pasta principal do clone, nunca de um worktree: toda conta passaria a apontar para uma pasta que some quando o worktree é apagado. Os dois scripts se recusam a rodar num worktree.

Os perfis de conta do Orca são procurados na pasta de dados dos apps de cada sistema (`%APPDATA%` no Windows, `~/Library/Application Support` no Mac, `~/.config` no Linux). Os testes rodam no Windows, no Linux e no Mac a cada push (GitHub Actions). No dia a dia, só o Windows foi usado de verdade.

Chaves de API ficam fora daqui. O OpenCode lê a da NVIDIA de `NVIDIA_API_KEY` no ambiente.

## Testes no container

Os agentes da NVIDIA não têm terminal: a saída de um teste vai para fora, e um teste pode imprimir uma chave SSH ou uma variável de ambiente da máquina. O `rodar_testes` resolve isso tirando o segredo do alcance, não o teste:

- o container recebe, num volume do Docker (nenhuma pasta da máquina é montada), só a cópia do que o git versiona (sem o `.env` e o resto que é ignorado) e que a NVIDIA pode ler (as regras de leitura do `opencode.jsonc` global e do `opencode.json` do projeto);
- nada da casa (chaves, logins) e nenhuma variável de ambiente da máquina entra; sem privilégios;
- o preparo (`npm ci --ignore-scripts`, `dotnet restore`, `go mod download`) tem rede, com caches em volumes do Docker; o teste roda sem rede;
- a pilha sai da pasta-alvo: `go.mod`, solução .NET (`global.json`) ou `package.json`, com a imagem na versão que o projeto pede.

Uma pasta que depende de arquivo bloqueado para a NVIDIA não compila no container; esses testes ficam com o Claude. `ferramentas/containerSemSegredo.test.mjs` é o teste de fogo: um teste que tenta ler o ambiente, uma chave da casa, o `.env`, um arquivo bloqueado e a rede, e nada pode aparecer. Precisa de Docker com containers Linux (na CI, só no Linux).

A ferramenta é gerada em `~/.config/opencode/tools/` como cópia, não ligada à alma: o OpenCode resolve o `@opencode-ai/plugin` que ela importa a partir do caminho real do arquivo.

## Mudar o padrão

Edite `CLAUDE.md` (ou um agente), rode `npm test`, faça commit e push. Nas outras máquinas, um `git pull` em `~/alma` basta: a próxima sessão do Claude espalha a mudança. O `EU.md` não vai pelo Git: leve-o você mesmo para cada máquina.

Agente novo na máquina: uma linha em `padroes/destinos.mjs`.

Skill nova: uma pasta em `skills/` com o `SKILL.md`. Só entra aqui o que serve a qualquer projeto; o que é de um projeto fica no `.claude/skills` dele.

## Licença

MIT. Veja [LICENSE](LICENSE).
