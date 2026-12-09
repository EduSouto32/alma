# alma

Os padrões que todo agente de IA meu segue, em qualquer conta e em qualquer máquina.

Eu uso vários agentes: Claude em mais de uma conta, Codex, Gemini, Copilot e OpenCode com modelos abertos. Cada um tem o seu arquivo de instruções globais, e cada um começava do zero. A alma é a fonte única: um `CLAUDE.md` com o meu padrão de engenharia e design, os agentes de apoio e um script que leva tudo isso para cada ferramenta instalada e mantém em dia sozinho.

## O que tem aqui

| Pasta | O que é |
|---|---|
| `CLAUDE.md` | O padrão: quem decide o quê, qualidade de código (uma responsabilidade por arquivo, CQRS, front por feature, testes em `__tests__/`), fluxo com agentes. |
| `claude/agents/` | Agentes do Claude Code: `explorador` (Haiku, só leitura), `implementador` (Sonnet), `testador` (Haiku), `revisor` (Sonnet, só aponta). |
| `opencode/` | Configuração do OpenCode (modelo da NVIDIA, nenhum agente com terminal, leitura de segredos e busca por conteúdo negadas) e os agentes dele. |
| `padroes/` | A sincronização: gera as cópias, liga as contas do Claude e roda a cada sessão. |
| `orbit/` | A versão fixada do [HM Orbit](https://github.com/rodrigohighermind/highermind-skills) e o instalador dele com a correção para Windows. |
| `instalar.mjs` | Prepara uma máquina nova. |

## Como fica numa máquina

```
~/alma/CLAUDE.md  ──────────────►  fonte única
   │
   ├─ Claude Code (fora do Orca e cada perfil do Orca)
   │     CLAUDE.md = @~/alma/CLAUDE.md      agents/ ─► ~/alma/claude/agents
   │     SessionStart roda padroes/sincronizar.mjs
   │
   ├─ Codex, Gemini/Antigravity, Copilot, Qwen, Cursor, Windsurf (os instalados)
   │     cópia gerada do CLAUDE.md + as leis do HM Orbit no fim
   │
   └─ OpenCode
         opencode.jsonc gerado do modelo     agents/ ─► ~/alma/opencode/agents
```

O Claude importa o arquivo direto. Os outros agentes não têm como importar, então recebem uma cópia marcada como gerada, refeita sempre que a fonte muda. Um arquivo de instruções escrito à mão nunca é sobrescrito: o script avisa e deixa. Uma cópia antiga do padrão feita à mão (sem a marca) é atualizada, mas antes vai inteira para `<nome>.antes-da-alma-<data>-<hora>`, porque pode ter um trecho acrescentado. Com o `CLAUDE.md` vazio ou curto demais (arquivo truncado, merge pela metade), nada é sincronizado.

## Instalar numa máquina

Por enquanto, só Windows: os perfis de conta do Orca são procurados em `%APPDATA%`. No Mac e no Linux, as cópias e o OpenCode funcionam, mas os perfis do Orca ficam de fora.

Precisa de Node 22+, Git e, para o HM Orbit, Python 3.

```bash
git clone https://github.com/EduSouto32/alma.git ~/alma
cd ~/alma
node instalar.mjs --projetos C:\Projetos    # a pasta onde ficam os seus projetos (opcional)
```

O instalador:

1. faz o `~/.claude/CLAUDE.md` importar a alma;
2. liga `~/.claude/agents` e `~/.config/opencode/agents` às pastas da alma;
3. baixa o HM Orbit na versão de `orbit/versao` e instala as skills e os hooks dele;
4. com `--projetos`, liga o kernel do Orbit em todo projeto abaixo da pasta;
5. roda a sincronização, que dali em diante roda sozinha a cada sessão do Claude.

Nada que já existia é apagado: o que estava no caminho vai para `<nome>.antes-da-alma-<data>-<hora>`, com um contador se esse nome já existir. Rodar de novo não estraga nada: um `~/.claude/CLAUDE.md` que já importa a alma só tem a importação acertada, e o que você escreveu nele fica. `--sem-orbit` pula o passo 3.

Instale e sincronize sempre da pasta principal do clone, nunca de um worktree: toda conta passaria a apontar para uma pasta que some quando o worktree é apagado. Os dois scripts se recusam a rodar num worktree.

Chaves de API ficam fora daqui. O OpenCode lê a da NVIDIA de `NVIDIA_API_KEY` no ambiente.

## Mudar o padrão

Edite `CLAUDE.md` (ou um agente), rode `npm test`, faça commit e push. Nas outras máquinas, um `git pull` em `~/alma` basta: a próxima sessão do Claude espalha a mudança.

Agente novo na máquina: uma linha em `padroes/destinos.mjs`.

Atualizar o HM Orbit: troque o commit em `orbit/versao` (depois de ler o que mudou) e rode `node instalar.mjs` de novo.

## Créditos

O HM Orbit e parte do texto do `CLAUDE.md` vêm do trabalho da Higher Mind, sob licença MIT. Veja [CREDITOS.md](CREDITOS.md).

## Licença

MIT. Veja [LICENSE](LICENSE).
