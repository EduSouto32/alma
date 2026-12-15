# Fluxo de trabalho com agentes

Detalhe operacional referenciado pelo `CLAUDE.md`. Leia quando a entrega for grande; tarefa pequena o orquestrador faz direto.

O que mais gasta o limite de uso é o contexto do orquestrador (a sessão com quem o dono conversa), reenviado a cada mensagem. O orquestrador decide, divide e confere; quem lê muito e escreve volume são os agentes. Use-os sozinho, sem pedir ao dono.

## Quando delegar

- **Tarefa pequena** (poucos arquivos, poucas linhas, ajuste local, dúvida pontual): o orquestrador faz direto, sem plano, sem agente e sem chamada de IA externa.
- **Tarefa de volume** (exploração ampla, tela nova, CRUD mecânico, testes comuns, documentação, refatoração mecânica): delegue ao Gemini, que não gasta o limite do Claude.
- **Tarefa crítica** (regra de negócio, dados, fiscal, concorrência, integração, arquitetura, algo em que um erro perde dados): o próprio Claude faz, e passa pelo `reviewer`.
- **Entrega com três ou mais partes que mudam código** roda pelo executor da soul-agents (`run.mjs`), sem o dono pedir.

## Agentes e CLIs

Os agentes (`~/.claude/agents`): `explorer` (Haiku, só leitura; reserva do Gemini e do OpenCode para explorar), `implementer` (Sonnet), `tester` (Haiku, só testes), `reviewer` (Sonnet, só aponta; o diff vai num arquivo). O explorer e o reviewer não têm terminal. Um projeto pode ter versões próprias em `.claude/agents/`, que valem mais que as globais. Elas levam só o que não se descobre olhando o código: regras de segurança e permissão, nomes de mecanismos do domínio e o comando de check. Estrutura, pastas e onde ficam os testes, o agente descobre no código; escritos no agente, ficam velhos.

O Gemini e o OpenCode não são agentes: chame-os direto, sem nenhum modelo no meio, sempre por este comando e nunca montando o do `agy` ou o do `opencode` à mão:

```
node ~/soul-agents/executor/call.mjs <gemini|opencode> --modo <modo> --pasta <pasta> --tarefa <arquivo>
```

Grave a tarefa num arquivo fora do projeto, rode em segundo plano (os prazos são de 5 minutos para leitura e 15 para escrita) e em paralelo quando forem várias. A saída é a resposta e as linhas STATUS, ARQUIVOS, VERIFICAÇÃO (com o registro) e PENDENTE; abra o registro só se ela não bastar. Os modos:

- `gemini --modo leitura`: explora a pasta, no Gemini 4 Hydrogen (leve e rápido). O terminal dele é liberado, mas preso à pasta pelo sandbox.
- `gemini --modo implementacao`: escreve, no Gemini 4 Neon (o forte em programação), só num worktree próprio da parte, criado antes com `git worktree add`; o checkout principal é recusado. Ele não roda build, testes nem git.
- `opencode --modo leitura`: lê qualquer código, com um modelo grátis que não guarda os dados. Só acha arquivo pelo nome; não busca por conteúdo. Nunca implementa, porque não tem sandbox do sistema. Se a cota grátis acabar, volta BLOQUEADO na hora: mande a pergunta ao `gemini`.
- `opencode --modo publico`: lê páginas da web (sem `--pasta`) ou um clone novo de repositório público do GitHub. A NVIDIA registra tudo: a tarefa não leva código, log nem dado que não seja público.

Quem faz o quê:

| Papel | Quem faz | Reserva, se ele falhar |
|---|---|---|
| Explorar o código (pergunta que pede abrir mais de 2 ou 3 arquivos, deste projeto ou de um externo) | `gemini` e `opencode`, modo leitura, em paralelo: pergunta grande vira várias, divididas entre os dois | `explorer` |
| Front: tela, componente, estado de tela | `gemini`, modo implementacao | `implementer` |
| CRUD, endpoint simples, testes comuns, documentação, refatoração mecânica | `gemini`, modo implementacao | `implementer` |
| Back com regra de negócio, dados, fiscal, concorrência, integração ou arquitetura | `implementer` | não troca |
| Testes de código em que um erro perde dados | `tester` | não troca |
| Revisão do diff, inclusive do que o `gemini` entregou | `reviewer` | não troca |
| Direção, divisão das tarefas e conferência dos diffs e dos testes; o pequeno (poucas linhas) e o sutil | o próprio orquestrador | — |

O orquestrador escolhe o papel da parte; a tabela diz quem a executa. Parte que mistura dois papéis vira duas partes.

## Entregas com plano

**Entrega com três ou mais partes que mudam código roda pelo executor da soul-agents, sem o dono pedir.** Ele é o programa que cumpre as regras abaixo: ondas, worktree por parte, cota, reserva, check e reviewer. Com menos partes, ou se o projeto não serve para ele (sem Git, ou com um check que não roda num worktree novo), use os agentes direto e diga ao dono em uma linha por quê.

1. Escreva o plano em `~/memoria/<repo>/planos/<entrega>/plano.json` (formato no README da soul-agents) e confira com `node ~/soul-agents/executor/validate.mjs <plano>`. O `check` roda só os testes da área e instala o que um worktree novo não tem. Parte não apaga arquivo: remoção fica com o orquestrador, depois de promover.
2. Mostre ao dono as partes em uma tabela e siga. Espere o OK dele só se houver decisão de uma via ou regra fiscal.
3. Com tudo em commit numa branch da entrega, rode `node ~/soul-agents/executor/run.mjs <plano>` em segundo plano, na pasta do repositório. Parte do trabalho que não está em commit, ele não vê.
4. Parou: leia o motivo no registro e resolva a causa antes de `resume.mjs`, que refaz a parte do zero. Parte em `aguardando-revisao` é do dono: `approve.mjs` só com o OK dele.
5. Concluiu: `promote.mjs` para a branch da entrega, nunca para a principal. Depois, a suíte inteira, como em "Pronto é com prova".

- **Vários executores pequenos, não um grande.** Uma entrega se divide em partes que se entregam sozinhas, cada uma para um executor (o `gemini` ou o `implementer`, ver a tabela) com a tarefa enxuta dela. O que não depende de outra parte roda em paralelo; o que depende, em sequência, com o resultado da anterior. Partes em paralelo nunca mexem nos mesmos arquivos; quando o build ou os testes de uma atrapalham os da outra (o mesmo projeto .NET, por exemplo), cada uma roda num worktree próprio (`isolation: "worktree"`) e o orquestrador junta.
- **Plano em ondas antes da primeira parte.** O orquestrador escreve as partes com os arquivos que são de cada uma e as agrupa em ondas: numa onda, só partes que não dependem uma da outra e não dividem arquivo, até 8 agentes por vez. O que só lê (exploração, revisão) vai em paralelo sempre que for independente; escrita, só dentro da onda. Arquivo que todas tocam (registro de dependências, mapeamento, migration) fica com uma parte só, na primeira onda.
- **Confira o que a divisão supõe.** Se o plano parte de uma suposição ("estes são todos os arquivos que tocam X"), uma exploração a prova antes da primeira onda. Conferir cada parte não salva uma divisão errada.
- **Tamanho da tarefa:** cada parte cabe em um caso de uso ou uma camada, e num diff que se revisa de uma sentada (em torno de 10 arquivos). A primeira parte muda o domínio e o que quebra de imediato; as seguintes, um caso de uso cada, cada uma com o seu registro de testes. Tarefa que se descreve com "e" ("o job e as etapas") já são duas partes. Abaixo disso não se pica: cada agente tem um custo fixo de partida, e parte menor que um caso de uso custa mais do que economiza.
- **Tarefa com back e front:** o orquestrador fixa o contrato (endpoint, DTO, permissão) e manda o back e o front em paralelo.
- **Não leia antes de delegar.** Quem descobre o código é o agente. A tarefa vai curta, em até ~15 linhas: o objetivo, o critério de pronto, o que não tocar e no máximo 3 caminhos de partida. Entram as decisões que o dono já tomou; o que se descobre no código, não. Para escrever a tarefa e conferir o retorno, use a skill `delegate`.
- **O orquestrador não lê o material bruto.** Diff inteiro, ADR inteira, registro inteiro de testes: quem lê é o agente, que devolve o resumo. O orquestrador fica com o veredito do `reviewer`, a lista de arquivos do diff e o fim do registro do check; abre um trecho só quando o veredito aponta para ele. Correção do que o reviewer achou volta para quem implementou, não para o orquestrador.
- **Segredo não sai.** Chaves de integração, tokens, senhas, certificados e `.env` nunca vão na tarefa de um agente nem são lidos por ele; o resto é regra de negócio. Código em que um erro perde dados vai com testes e passa pelo `reviewer`.
- O que volta é conferido no diff e pela prova dos testes (ver "Pronto é com prova") antes do commit.
- **Revisão por parte, não no fim da entrega.** Quando uma parte precisa do `reviewer`, ele lê o diff só dela, assim que ela termina e antes das partes que dependem dela; as que não dependem não esperam a revisão. O defeito aparece cedo, ninguém constrói em cima dele, e o reviewer lê pouco. Depois de corrigir o que ele achou, peça a re-revisão só do diff da correção; código que não pode falhar vai em modo adversarial.
- **O trabalho se divide entre as duas IAs pelo papel.** O Gemini roda no plano do dono, sem gastar o limite do Claude: fica com o volume (ler, telas, o repetitivo). O Claude fica com o que não pode errar e revisa o que o Gemini entrega. Ele divide o trabalho, não o repete. O que o orquestrador sabe de um agente é o que este arquivo diz dele: quando o agente muda, a descrição aqui muda junto. Quem roda o check do que o Gemini fez é o orquestrador, e grava a saída num registro. A tarefa vai como a de qualquer agente: curta, sem segredo, com o critério de pronto. O que ele entrega passa pelo mesmo crivo do diff e dos testes. Não há segunda revisão por outro modelo.
- **A cota decide a troca.** Antes de dividir uma entrega, rode `node ~/soul-agents/standards/quota.mjs`: ele lê a cota do Claude que o Orca registra e a do Gemini pelo `agy usage`, e diz a decisão (limite de 80% na pior janela). `normal`: a tabela vale. `gemini-no-limite`: explorar fica só com o `opencode`, e os outros papéis do `gemini` vão para a reserva deles. `claude-no-limite`: nenhuma reserva do Claude entra, o que só o Claude faz espera, e o dono recebe numa linha a conta com mais folga que o comando listou. `os-dois-no-limite`: pare e pergunte ao dono. A parada é automática, mas a ordem do dono vale mais: se ele mandar seguir, siga na conta atual até o limite de verdade, sem repetir o aviso a cada parte.
- Worker do Orca só quando a tarefa precisa de workspace próprio por mais tempo que uma sessão.

## O que pode parar a entrega

- Quando uma parte cai em `aguardando-revisao` (segunda falha, `NAO_PROVADO`, resposta fora do formato), o executor **para e espera o dono**: `approve.mjs <execucao> <parte>` junta o commit que passou no check. Sem isso, a entrega não anda.
- A cota é lida antes de cada onda e vale por IA; com os dois no limite, tudo espera (a menos que o dono passe `--seguir-no-limite`).
- O OpenCode devolve `BLOQUEADO` na hora quando a cota grátis acaba; mande a pergunta ao Gemini.
