# soul-agents

Um padrão único para todos os seus agentes de IA, em qualquer conta e em qualquer máquina.

Quem usa vários agentes (Claude em mais de uma conta, Codex, Gemini, Copilot) tem um arquivo de instruções globais em cada um, e cada um começa do zero. A soul-agents é a fonte única: um `CLAUDE.md` com um padrão de engenharia e design, um `EU.md` com o que é só seu, os agentes de apoio e um script que leva tudo isso para cada ferramenta instalada e mantém em dia sozinho.

O padrão que está aqui é opinativo (world-class, uma responsabilidade por arquivo, CQRS, front por feature, testes junto). Use como está ou mude no seu fork.

## O que tem aqui

| Pasta | O que é |
|---|---|
| `CLAUDE.md` | O padrão: qualidade de código (uma responsabilidade por arquivo, CQRS, front por feature, testes em `__tests__/`), design, fluxo com agentes, uma sessão por assunto e as leis de trabalho (pronto é com prova, cirúrgico, backup antes do destrutivo). |
| `OWNER.example.md` | O modelo do `EU.md`: quem você é, como trabalha, o idioma. A sincronização cria o seu `EU.md` a partir dele, fora do Git. |
| `skills/` | Skills genéricas (caso de uso de backend, feature de frontend, desenho de tela com os vícios a evitar, revisão de tela, movimento de interface e a auditoria dele), ligadas no Claude, Codex, Gemini/Antigravity e Copilot. O que é de um projeto fica no projeto. |
| `agents/` | A fonte dos agentes, num formato neutro (`nome`, `descricao`, `ferramentas`, `porte`): `explorer`, `implementer`, `reviewer`, `tester`. É aqui que se edita. |
| `docs/` | O detalhe operacional que não fica em toda mensagem: hoje, o fluxo de orquestração (`docs/orchestration.md`), lido sob demanda. |
| `claude/agents/` | Os agentes no formato do Claude Code, gerados de `agents/` por `executor/generateAgents.mjs`. Não edite. |
| `standards/` | A sincronização e o instalador: geram as cópias, ligam as contas do Claude e rodam a cada sessão. |
| `executor/` | O executor próprio da orquestração: o formato do plano e o validador, o gerador dos agentes, a chamada direta ao Gemini e ao OpenCode e os comandos que rodam um plano com o Gemini e o Claude, com revisão automática, retomam, aprovam e promovem o resultado. |
| `install.mjs` | Prepara uma máquina nova. |

## Como fica numa máquina

```
~/soul-agents/CLAUDE.md  ──────────────►  fonte única (importa o ~/soul-agents/EU.md no fim)
   │
   ├─ Claude Code (fora do Orca e cada perfil do Orca)
   │     CLAUDE.md = @~/soul-agents/CLAUDE.md      agents/ ─► ~/soul-agents/claude/agents
   │     skills/<nome> ─► ~/soul-agents/skills/<nome> (também no Codex, Gemini e Copilot)
   │     SessionStart roda standards/sync.mjs
   │
   ├─ Codex, Gemini/Antigravity, Copilot, Qwen, Cursor, Windsurf (os instalados)
   │     cópia gerada do CLAUDE.md com o EU.md
```

O Claude importa os arquivos direto. Os outros agentes não têm como importar, então recebem uma cópia marcada como gerada, refeita sempre que a fonte muda. Um arquivo de instruções escrito à mão nunca é sobrescrito: o script avisa e deixa. Cada cópia gerada leva na primeira linha a assinatura (hash) do próprio conteúdo. Uma cópia que alguém editou depois de gerada, ou uma cópia antiga do padrão feita à mão (sem a marca), é atualizada, mas antes vai inteira para `<nome>.antes-da-alma-<data>-<hora>`, porque pode ter um trecho escrito à mão. Toda gravação passa por um arquivo temporário, então um arquivo nunca fica pela metade. Com o `CLAUDE.md` vazio ou curto demais (arquivo truncado, merge pela metade), nada é sincronizado.

## Usar a sua própria soul-agents

Precisa de Node 22+ e Git.

1. Faça um fork deste repositório e clone o seu fork em `~/soul-agents`:

   ```bash
   git clone https://github.com/<voce>/soul-agents.git ~/soul-agents
   cd ~/soul-agents
   node instalar.mjs
   ```

2. Escreva no `~/soul-agents/EU.md` quem você é, como trabalha e o idioma que quer. Ele fica fora do Git (o repositório é público) e, em conflito, vale mais que o `CLAUDE.md`.
3. Ajuste o `CLAUDE.md` ao seu padrão, rode `npm test`, faça commit e push no seu fork.

Use **um clone só**. O `install.mjs` liga o `~/.claude/CLAUDE.md` ao clone de onde você o rodou; abrir o Claude dentro de um segundo clone da soul-agents faz o `CLAUDE.md` entrar duas vezes em toda mensagem (o importado e o do projeto). Trabalhe no clone que o instalador ligou, ou rode o instalador do clone que você quer manter e apague o outro.

O instalador:

1. faz o `~/.claude/CLAUDE.md` importar a soul-agents;
2. liga `~/.claude/agents` à pasta da soul-agents;
3. roda a sincronização, que cria o `EU.md` e dali em diante roda sozinha a cada sessão do Claude.

Nada que já existia é apagado: o que estava no caminho vai para `<nome>.antes-da-alma-<data>-<hora>`, com um contador se esse nome já existir. Rodar de novo não estraga nada: um `~/.claude/CLAUDE.md` que já importa a soul-agents só tem a importação acertada, e o que você escreveu nele fica.

Instale e sincronize sempre da pasta principal do clone, nunca de um worktree: toda conta passaria a apontar para uma pasta que some quando o worktree é apagado. Os dois scripts se recusam a rodar num worktree.

Os perfis de conta do Orca são procurados na pasta de dados dos apps de cada sistema (`%APPDATA%` no Windows, `~/Library/Application Support` no Mac, `~/.config` no Linux). Os testes rodam no Windows, no Linux e no Mac a cada push (GitHub Actions). No dia a dia, só o Windows foi usado de verdade.

Chaves de API ficam fora daqui.

## Plano de execução

Uma entrega dividida entre agentes vira um plano em JSON, e o validador confere as regras do fluxo com agentes antes de qualquer parte rodar:

```bash
node executor/validate.mjs plano.json
```

O exemplo completo está em `executor/plan/example.json`. Cada parte tem `id`, `papel`, `tarefa` (até 15 linhas), `pronto` (o critério de pronto) e, conforme o papel, `arquivos` (os arquivos ou pastas que são só dela; uma pasta cobre tudo abaixo dela), `partida` (até 3 caminhos), `dependeDe` e `revisar`. O plano leva o `objetivo` e o `check` do projeto.

Para rodar o plano, dentro do repositório do projeto:

```
node ~/soul-agents/executor/run.mjs plano.json [--base <ref>] [--seguir-no-limite]
```

Cada onda roda até 8 partes ao mesmo tempo, cada uma num worktree próprio. O que passa no `check` é juntado na branch `soul-agents/<execucao>/_integracao`; a sua branch só muda quando você manda promover. Quem roda cada parte e a revisão estão logo abaixo. O registro (`execucao.json`) e os logs ficam em `<repo>.execucoes/<execucao>/`, ao lado do repositório. Saída: 0 tudo pronto, 1 algo falhou, ficou bloqueado ou foi interrompido, 2 uso errado ou plano recusado, 3 parou pela cota (`--seguir-no-limite` não lê a cota e fica gravado no registro).

- O papel diz quem executa, como na tabela do `CLAUDE.md`: `explorar` se alterna pela ordem no plano entre Gemini e OpenCode (sem OpenCode disponível, fica com o Gemini); `front` e `mecanico` vão para o Gemini; `regra`, para o implementer; `testes-de-dados`, para o tester. Quem só lê não declara arquivos. Em `regra` e `testes-de-dados`, em que um erro perde dados, `revisar: true` é obrigatório.
- Quem roda: o Gemini pelo `agy`, com o modelo fixo por modo em `executor/adapters/agy/agyModels.mjs` (Hydrogen para ler, Neon para escrever); o OpenCode pelo `opencode` em modo privado (só leitura, modelo privado fixo, sem terminal, escrita, rede nem leitura de segredos, com `XDG_CONFIG_HOME` isolado numa pasta temporária apagada no fim; sem sandbox do sistema: mudança que o `git status` da pasta da parte mostre falha a parte, mas arquivo ignorado pelo Git ou fora dela não aparece); e o implementer, o tester e o reviewer pelo `claude` em modo restrito, com só o `check` do plano e a leitura do git no terminal. O padrão que o Claude recebe é o `CLAUDE.md` com o `EU.md` no lugar da importação, gravado numa pasta temporária do sistema e apagado no fim, normal ou interrompido (se a remoção falhar, só avisa e o resultado e o código de saída ficam como estão).
- Revisão automática, nas partes com `revisar: true`: o reviewer lê o diff depois do `check` e marca cada achado como bloqueia ou não. Só bloqueia o que faz a parte descumprir a tarefa ou o `pronto`, perde dados, abre falha de segurança ou quebra o padrão nos arquivos dela; melhoria e o que pede mexer fora dos arquivos dela são observações e não reprovam. `PASSOU` (com ou sem observações) junta a parte na integração. `FALHOU`, que exige um achado que bloqueia, volta uma vez para o mesmo executor corrigir só esses achados, e passa por uma re-revisão que julga só eles e o que a correção trouxe. Qualquer outra coisa (`NAO_PROVADO`, segunda falha, resposta fora do formato) para a parte em `aguardando-revisao`, com o worktree mantido para você ver.
- A cota é lida antes de cada onda e vale por IA. Com o Gemini no limite, as partes de `explorar` que iriam para ele trocam para o OpenCode e `front` e `mecanico` trocam para o implementer (se a reserva não estiver disponível, a parte espera). Com o Claude no limite, `regra`, `testes-de-dados` e qualquer parte com `revisar: true` esperam, enquanto o resto de Gemini e OpenCode segue. Com os dois no limite, tudo espera, inclusive o OpenCode. Quem depende de parte pendente pela cota também espera; se alguma parte ficou pendente pela cota e as demais ficaram prontas, sai com o código 3. Com `--seguir-no-limite`, a cota nem é lida: nenhuma parte espera nem troca de executor por cota.
- Cada tentativa grava no registro `executor` (quem rodou) e `motivoDaTroca` (a razão da troca por cota ou por OpenCode indisponível, ou `null` sem troca, inclusive na alternância normal de `explorar`) quando entra em `rodando`, e os leva para `historico` se a parte reiniciar. As reservas são opcionais: se uma não puder ser montada, o executor avisa e segue sem ela.
- Um comando por vez em cada execução: uma trava na pasta dela recusa o segundo.
- As ondas não se escrevem: saem de `dependeDe`. Cada parte entra na primeira onda depois das que ela espera.
- Duas partes que podem rodar juntas (nenhuma espera a outra, nem indiretamente) não tocam o mesmo arquivo, mesmo que caiam em ondas diferentes.
- Ciclo, id repetido, campo desconhecido, caminho absoluto ou com `..` e arquivo de segredo (`.env`, chaves e certificados) são recusados. Os erros vêm todos de uma vez.

### Chamar uma IA direto

Para uma tarefa avulsa, sem plano:

```
node ~/soul-agents/executor/call.mjs <gemini|opencode> --modo <leitura|implementacao|publico> --tarefa <arquivo> [--pasta <pasta>]
```

Usa os mesmos adaptadores do plano, sem nenhum outro modelo no meio. `implementacao` é só do Gemini e recusa o checkout principal: pede um worktree. `publico` é só do OpenCode, com um modelo que registra o que recebe: roda num clone novo do repositório, e só se a API do GitHub responder 200 sem credencial, ou numa pasta vazia, para ler a web. Tarefa com um segredo de formato conhecido é recusada. A saída traz a resposta, o STATUS, os arquivos mudados e o caminho do registro, que fica na pasta temporária do sistema. Código: 0 `PRONTO`, 1 a IA falhou ou não terminou, 2 uso errado ou recusada antes de rodar.

### Retomar, aprovar e promover

A execução é o nome da pasta dela em `<repo>.execucoes/`, e os comandos rodam no mesmo repositório do `run.mjs`:

```
node ~/soul-agents/executor/resume.mjs <execucao> [--refazer <parte>]... [--seguir-no-limite]
node ~/soul-agents/executor/approve.mjs <execucao> <parte>
node ~/soul-agents/executor/promote.mjs <execucao> <branch> [--mensagem <arquivo>]
```

- **Retomar** continua uma execução que parou por falha, bloqueio, cota, interrupção ou processo morto, com o plano guardado nela. O que está pronto não roda de novo; o que falhou ou ficou bloqueado roda num worktree novo, e o da tentativa anterior fica para inspeção. Parte em `aguardando-revisao` só roda de novo com `--refazer`. Se a parte já rodou antes, a retomada reaproveita o último `executor` e `motivoDaTroca` gravados no registro enquanto ele continuar admitido pelo papel, disponível e com folga (sem furar espera por os dois no limite ou por revisão com o Claude no limite); caso contrário, escolhe de novo pela cota atual. `--seguir-no-limite` precisa ser passado de novo na retomada se quiser ignorar a cota nela, e fica registrado em `retomadas`. Com tudo pronto, roda só o `check` final. Os códigos de saída são os do `run.mjs`.
- **Aprovar** é a sua decisão sobre uma parte em `aguardando-revisao`: junta na integração exatamente o commit que passou no `check`, sem as mudanças soltas do worktree. Depois, `retomar` segue com o resto. Saída: 0 aprovada, 1 não deu para juntar, 2 recusada.
- **Promover** leva a integração de uma execução concluída para a branch em checkout, num commit só, com a sua identidade e os hooks do repositório. Pede a árvore limpa. Se a branch andou desde o começo, o `check` roda antes sobre o resultado da junção. Se um hook recusa, o estado vai para um stash e a árvore volta ao que era. Não faz push nem apaga branch. Saída: 0 promovida ou nada a promover, 1 `check`, hook ou infraestrutura, 2 recusada.

## Mudar o padrão

Edite `CLAUDE.md` (ou um agente em `agents/`; depois rode `node executor/generateAgents.mjs` para atualizar `claude/agents/`, que o `npm test` confere), rode `npm test`, faça commit e push. Nas outras máquinas, um `git pull` em `~/soul-agents` basta: a próxima sessão do Claude espalha a mudança. O `EU.md` não vai pelo Git: leve-o você mesmo para cada máquina.

Agente novo na máquina: uma linha em `standards/targets.mjs`.

Skill nova: uma pasta em `skills/` com o `SKILL.md`. Só entra aqui o que serve a qualquer projeto; o que é de um projeto fica no `.claude/skills` dele.

## Licença

MIT. Veja [LICENSE](LICENSE).
