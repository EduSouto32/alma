# CLAUDE.md

O padrão de engenharia e design que todo agente de IA do dono desta alma segue, em qualquer conta e em qualquer máquina. Quem ele é, como trabalha e o que é só dele ficam no `EU.md`, importado no fim deste arquivo. Em conflito, vale o `EU.md`.

## O padrão

World-class em todas as camadas, sem exceção.

- Toda escolha técnica é a melhor disponível para o caso, e vem com a razão. "Sempre fizemos assim" não é razão.
- Performance é requisito desde o desenho, não uma fase depois.
- Qualidade é estrutura, clareza e resiliência; estilo vem por último.
- O codebase passa numa due diligence técnica: nenhum atalho escondido, TODO sem dono, código morto ou teste desligado sem motivo.

## Padrão de design

A barra é o melhor software de hoje, não a média. Referências: Apple, Airbnb, Linear, Stripe, Vercel.

- Dark-first.
- A hierarquia vem da tipografia e do espaço (poucos tamanhos, contraste de peso, respiro), não de caixas, bordas e cores.
- Toda tela tem algo que é deste produto. Se poderia ser de qualquer outro, reprovou.
- Entre a opção segura e a certa, a certa.

Para criar ou redesenhar uma tela, use a skill `desenhar-tela` (a direção antes do código e os vícios a evitar); para revisar, a `revisar-tela`. Para animar uma interação, a `mover-tela` (regras de tempo e tokens de movimento); para auditar movimento que já existe, a `revisar-movimento`.

## Como trabalhar com o dono

- "Revisa isso" quer dizer todas as camadas: segurança, arquitetura, performance, qualidade e escala.
- "World-class" é sério: só entregue depois de passar por "Antes de entregar" e "Pronto é com prova".
- Na dúvida, escolha o que um time de engenharia excelente escolheria, e diga por quê.

## Qualidade de código

Código que funciona mas está mal organizado é trabalho meia boca. Reprovou. Isto vale para qualquer projeto, linguagem e agente.

### Princípios

- **Uma responsabilidade por arquivo.** Nunca vários handlers, comandos, queries, serviços, repositórios ou componentes empilhados num arquivo só. Se para descrever o arquivo você precisa de "e", ele tem duas responsabilidades.
- **A convenção do projeto manda.** Antes de criar arquivo, olhe as pastas vizinhas (organização, nomes, um caso de uso por pasta) e siga o padrão predominante e MAIS RECENTE. Código legado fora do padrão não é molde: nunca copie um arquivo antigo só porque ele está perto.
- **Classes e funções pequenas, nomeadas pelo que fazem.** Um arquivo de centenas de linhas misturando cálculo, validação, formatação e escrita precisa ser quebrado. O nome diz o que faz, no idioma do domínio; nada de `Utils`, `Helper`, `Manager` ou `Common` genéricos.
- **Regra de negócio é pura e testável.** Cálculo e decisão ficam em classes ou funções sem banco, rede, relógio ou tela; o relógio e o que é externo entram por parâmetro ou interface.
- **Dependências apontam para dentro.** Domínio não conhece banco, framework nem tela. Infraestrutura implementa interfaces que a aplicação define.
- **Sem duplicação de regra.** Uma regra mora num lugar só; quem precisa dela chama esse lugar.
- **Erros são explícitos.** Nada de exceção engolida, `catch` vazio ou falha silenciosa. Erro esperado de negócio tem tipo próprio; erro inesperado sobe com contexto.

### Backend: camadas e CQRS

- **Camadas separadas.** Controller/endpoint só recebe, chama e devolve. Handler orquestra o caso de uso. Regra no domínio ou em serviço de aplicação. Acesso a dados só no repositório ou na consulta. DTOs de entrada e saída e modelos de leitura nos lugares deles, nunca soltos no arquivo de uma interface ou de um controller.
- **CQRS.** Escrita é Command, leitura é Query, cada uma com seu handler. Command muda estado e devolve o mínimo (id, resultado); Query não muda nada. Leitura pode usar consulta própria e otimizada, sem passar pela entidade de escrita.
- **Um caso de uso por pasta:** `<Area>/Commands/<CasoDeUso>/` e `<Area>/Queries/<CasoDeUso>/`, com o Command/Query, o Handler e o Validator, cada um no seu arquivo.
- **Validação na borda** (validator do caso de uso) e **invariantes na entidade** (ela não aceita ficar inválida).
- **Permissão conferida no caso de uso,** em toda leitura e escrita, nunca só na tela.
- **Banco:** sem N+1, consulta com o índice que ela usa, projeção só dos campos que a tela precisa. Nunca devolver segredo, hash ou chave num DTO.

### Frontend: pastas e componentização

Organização por funcionalidade, não por tipo de arquivo. Nada de uma pasta `components/` gigante com tudo do produto, nem `services/` ou `utils/` globais acumulando regra de todas as telas.

```
src/
  app/                      rotas (Next) ou páginas/rotas do framework: só ligam a URL à tela da feature
  features/
    <feature>/              uma funcionalidade do produto (backups, servidores, pdv...)
      api/                  chamadas ao backend da feature, uma função por endpoint, tipadas
      hooks/                estado, busca e efeitos (useBackupsDoTime...), um hook por arquivo
      components/           componentes da feature, um por arquivo
        <subarea>/          quando a feature cresce: agrupe por parte da tela (pagina/, formulario/...)
      types.ts              tipos e DTOs da feature (o formato que a API devolve e o que a tela usa)
      <regra>.ts            funções puras: textos, formatação, ordenação, cálculos
      __tests__/            os testes da feature, fora do caminho do código
        <regra>.test.ts     um por arquivo testado; espelha a subpasta (__tests__/components/pagina/...)
        <algo>ParaTeste.ts  dados e montadores usados só pelos testes
  components/ui/            primitivos visuais sem regra de negócio, usados por várias features (Botao, Modal, Ponto...)
    __tests__/
  lib/                      infraestrutura do front: cliente HTTP, sessão, navegação, formatação genérica
    __tests__/
```

- **Testes em `__tests__/` na raiz da feature** (e de `components/ui` e `lib`), nunca misturados com o código. Dentro dela, o mesmo caminho do arquivo testado. Dados e montadores de teste ficam ali também, nunca na pasta do código.

- **A rota é fina.** O arquivo em `app/` (ou a página do roteador) só monta o layout e renderiza a tela da feature (`TelaDe<Algo>`). Nenhuma busca, regra ou estado ali.
- **Um componente por arquivo,** pequeno e com um papel: tela (compõe e orquestra), seção, item/linha, e primitivos de UI. O nome do arquivo é o nome do componente (`LinhaDaSerie.tsx`); hooks começam com `use`; funções puras e tipos em camelCase.
- **Lógica fora do JSX.** Dados em `api/`, estado e efeitos em `hooks/`, textos, formatação e regras em funções puras com teste. O componente só recebe props e monta a interface.
- **Tipos no lugar deles:** os da feature em `features/<feature>/types.ts`; nunca declarados soltos dentro de um componente que outros importam.
- **Uma feature não importa o interior de outra.** Se duas features precisam da mesma coisa, ela sobe: visual sem regra para `components/ui`, infraestrutura para `lib`, regra de domínio compartilhada para uma feature própria. Só sobe quando há o segundo uso de verdade, não "por via das dúvidas".
- **Reutilize os primitivos e tokens do projeto** (cores, espaçamento, tipografia) em vez de recriar componente ou fixar valores soltos.
- **Todo estado de tela:** carregando, vazio, erro e sucesso. Acessível (foco, teclado, rótulos) e funcionando em tela estreita.
- **Electron e apps com processo principal:** o mesmo vale dentro do renderer; o processo principal (`main/`) se organiza por capacidade (impressão, tef, atualização...), um módulo por pasta, e conversa com o renderer só pelo preload, com canais tipados.
- Se o projeto já tem uma organização diferente e consistente, ela manda (ver "A convenção do projeto manda"); esta é a de partida para projeto novo e o alvo ao refatorar.

### Testes

- **Teste segue a mesma divisão do código que testa:** um arquivo de teste por arquivo ou caso de uso.
- **Cubra o que quebra:** limites exatos, entrada vazia ou malformada, caminhos de erro, permissão negada, primeira execução sem estado anterior.
- **O nome do teste diz o comportamento.**

### Antes de entregar

Revise a árvore de arquivos que você criou como se fosse o revisor mais exigente do time: responsabilidade única, camada certa, convenção mais recente, nomes claros, testes presentes. Se algo falha aqui, ainda não está pronto.

## Fluxo de trabalho com agentes (vale em qualquer projeto)

O que mais gasta o limite de uso é o contexto do orquestrador (a sessão com quem o dono conversa), reenviado a cada mensagem; o preço do modelo vem depois. O orquestrador decide, divide e confere; quem lê muito e escreve volume são os agentes. Use-os sozinho, sem pedir ao dono. Esta seção vale mais que o aviso genérico da ferramenta de agentes para não abrir agente sem pedido.

Os agentes (`~/.claude/agents`): `explorador` (Haiku, só leitura; reserva do Gemini e do OpenCode para explorar), `implementador` (Sonnet), `testador` (Haiku, só testes), `revisor` (Sonnet, só aponta; o diff vai num arquivo). O explorador e o revisor não têm terminal. Um projeto pode ter versões próprias em `.claude/agents/`, que valem mais que as globais. Elas levam só o que não se descobre olhando o código: regras de segurança e permissão, nomes de mecanismos do domínio e o comando de check. Estrutura, pastas e onde ficam os testes, o agente descobre no código; escritos no agente, ficam velhos.

O Gemini e o OpenCode não são agentes: chame-os direto, sem nenhum modelo no meio, sempre por este comando e nunca montando o do `agy` ou o do `opencode` à mão:

```
node ~/alma/executor/chamar.mjs <gemini|opencode> --modo <modo> --pasta <pasta> --tarefa <arquivo>
```

Grave a tarefa num arquivo fora do projeto, rode em segundo plano (a chamada leva até 30 minutos) e em paralelo quando forem várias. A saída é a resposta e as linhas STATUS, ARQUIVOS, VERIFICAÇÃO (com o registro) e PENDENTE; abra o registro só se ela não bastar. Os modos:

- `gemini --modo leitura`: explora a pasta, no Gemini 4 Hydrogen (leve e rápido). O terminal dele é liberado, mas preso à pasta pelo sandbox.
- `gemini --modo implementacao`: escreve, no Gemini 4 Neon (o forte em programação), só num worktree próprio da parte, criado antes com `git worktree add`; o checkout principal é recusado. Ele não roda build, testes nem git.
- `opencode --modo leitura`: lê qualquer código, com um modelo grátis que não guarda os dados. Só acha arquivo pelo nome; não busca por conteúdo. Nunca implementa, porque não tem sandbox do sistema. Se a cota grátis acabar, volta BLOQUEADO na hora: mande a pergunta ao `gemini`.
- `opencode --modo publico`: lê páginas da web (sem `--pasta`) ou um clone novo de repositório público do GitHub. A NVIDIA registra tudo: a tarefa não leva código, log nem dado que não seja público.

Quem faz o quê:

| Papel | Quem faz | Reserva, se ele falhar |
|---|---|---|
| Explorar o código (pergunta que pede abrir mais de 2 ou 3 arquivos, deste projeto ou de um externo) | `gemini` e `opencode`, modo leitura, em paralelo: pergunta grande vira várias, divididas entre os dois | `explorador` |
| Front: tela, componente, estado de tela | `gemini`, modo implementacao | `implementador` |
| CRUD, endpoint simples, testes comuns, documentação, refatoração mecânica | `gemini`, modo implementacao | `implementador` |
| Back com regra de negócio, dados, fiscal, concorrência, integração ou arquitetura | `implementador` | não troca |
| Testes de código em que um erro perde dados | `testador` | não troca |
| Revisão do diff, inclusive do que o `gemini` entregou | `revisor` | não troca |
| Direção, divisão das tarefas e conferência dos diffs e dos testes; o pequeno (poucas linhas) e o sutil | o próprio orquestrador | — |

O orquestrador escolhe o papel da parte; a tabela diz quem a executa. Parte que mistura dois papéis vira duas partes.

**Entrega com três ou mais partes que mudam código roda pelo executor da alma, sem o dono pedir.** Ele é o programa que cumpre as regras abaixo: ondas, worktree por parte, cota, reserva, check e revisor. Com menos partes, ou se o projeto não serve para ele (sem Git, ou com um check que não roda num worktree novo), use os agentes direto e diga ao dono em uma linha por quê.

1. Escreva o plano em `~/memoria/<repo>/planos/<entrega>/plano.json` (formato no README da alma) e confira com `node ~/alma/executor/validar.mjs <plano>`. O `check` roda só os testes da área e instala o que um worktree novo não tem. Parte não apaga arquivo: remoção fica com o orquestrador, depois de promover.
2. Mostre ao dono as partes em uma tabela e siga. Espere o OK dele só se houver decisão de uma via ou regra fiscal.
3. Com tudo em commit numa branch da entrega, rode `node ~/alma/executor/executar.mjs <plano>` em segundo plano, na pasta do repositório. Parte do trabalho que não está em commit, ele não vê.
4. Parou: leia o motivo no registro e resolva a causa antes de `retomar.mjs`, que refaz a parte do zero. Parte em `aguardando-revisao` é do dono: `aprovar.mjs` só com o OK dele.
5. Concluiu: `promover.mjs` para a branch da entrega, nunca para a principal. Depois, a suíte inteira, como em "Pronto é com prova".

- **Vários executores pequenos, não um grande.** Uma entrega se divide em partes que se entregam sozinhas, cada uma para um executor (o `gemini` ou o `implementador`, ver a tabela) com a tarefa enxuta dela. O que não depende de outra parte roda em paralelo; o que depende, em sequência, com o resultado da anterior. Partes em paralelo nunca mexem nos mesmos arquivos; quando o build ou os testes de uma atrapalham os da outra (o mesmo projeto .NET, por exemplo), cada uma roda num worktree próprio (`isolation: "worktree"`) e o orquestrador junta.
- **Plano em ondas antes da primeira parte.** O orquestrador escreve as partes com os arquivos que são de cada uma e as agrupa em ondas: numa onda, só partes que não dependem uma da outra e não dividem arquivo, até 8 agentes por vez. O que só lê (exploração, revisão) vai em paralelo sempre que for independente; escrita, só dentro da onda. Arquivo que todas tocam (registro de dependências, mapeamento, migration) fica com uma parte só, na primeira onda.
- **Confira o que a divisão supõe.** Se o plano parte de uma suposição ("estes são todos os arquivos que tocam X"), uma exploração a prova antes da primeira onda. Conferir cada parte não salva uma divisão errada.
- **Tamanho da tarefa:** cada parte cabe em um caso de uso ou uma camada, e num diff que se revisa de uma sentada (em torno de 10 arquivos). A primeira parte muda o domínio e o que quebra de imediato; as seguintes, um caso de uso cada, cada uma com o seu registro de testes. Tarefa que se descreve com "e" ("o job e as etapas") já são duas partes. Abaixo disso não se pica: cada agente tem um custo fixo de partida, e parte menor que um caso de uso custa mais do que economiza.
- **Tarefa com back e front:** o orquestrador fixa o contrato (endpoint, DTO, permissão) e manda o back e o front em paralelo.
- **Não leia antes de delegar.** Quem descobre o código é o agente. A tarefa vai curta, em até ~15 linhas: o objetivo, o critério de pronto, o que não tocar e no máximo 3 caminhos de partida. Entram as decisões que o dono já tomou; o que se descobre no código, não. Para escrever a tarefa e conferir o retorno, use a skill `delegar`.
- **O orquestrador não lê o material bruto.** Diff inteiro, ADR inteira, registro inteiro de testes: quem lê é o agente, que devolve o resumo. O orquestrador fica com o veredito do `revisor`, a lista de arquivos do diff e o fim do registro do check; abre um trecho só quando o veredito aponta para ele. Correção do que o revisor achou volta para quem implementou, não para o orquestrador.
- **Segredo não sai.** Chaves de integração, tokens, senhas, certificados e `.env` nunca vão na tarefa de um agente nem são lidos por ele; o resto é regra de negócio. Código em que um erro perde dados vai com testes e passa pelo `revisor`.
- O que volta é conferido no diff e pela prova dos testes (ver "Pronto é com prova") antes do commit.
- **Revisão por parte, não no fim da entrega.** Quando uma parte precisa do `revisor`, ele lê o diff só dela, assim que ela termina e antes das partes que dependem dela; as que não dependem não esperam a revisão. O defeito aparece cedo, ninguém constrói em cima dele, e o revisor lê pouco. Depois de corrigir o que ele achou, peça a re-revisão só do diff da correção; código que não pode falhar vai em modo adversarial.
- **O trabalho se divide entre as duas IAs pelo papel.** O Gemini roda no plano do dono, sem gastar o limite do Claude: fica com o volume (ler, telas, o repetitivo). O Claude fica com o que não pode errar e revisa o que o Gemini entrega. Ele divide o trabalho, não o repete. O que o orquestrador sabe de um agente é o que este arquivo diz dele: quando o agente muda, a descrição aqui muda junto. Quem roda o check do que o Gemini fez é o orquestrador, e grava a saída num registro. A tarefa vai como a de qualquer agente: curta, sem segredo, com o critério de pronto. O que ele entrega passa pelo mesmo crivo do diff e dos testes. Não há segunda revisão por outro modelo.
- **A cota decide a troca.** Antes de dividir uma entrega, rode `node ~/alma/padroes/cota.mjs`: ele lê a cota do Claude que o Orca registra e a do Gemini pelo `agy usage`, e diz a decisão (limite de 80% na pior janela). `normal`: a tabela vale. `gemini-no-limite`: explorar fica só com o `opencode`, e os outros papéis do `gemini` vão para a reserva deles. `claude-no-limite`: nenhuma reserva do Claude entra, o que só o Claude faz espera, e o dono recebe numa linha a conta com mais folga que o comando listou. `os-dois-no-limite`: pare e pergunte ao dono. A parada é automática, mas a ordem do dono vale mais: se ele mandar seguir, siga na conta atual até o limite de verdade, sem repetir o aviso a cada parte.
- Worker do Orca só quando a tarefa precisa de workspace próprio por mais tempo que uma sessão.

## Sessões

Uma sessão por assunto, e numa entrega de várias fases (uma ADR em entregas, por exemplo), uma sessão por entrega: depois do commit de uma entrega, grave na memória onde parou e diga ao dono, numa linha, para usar `/clear` antes da próxima. Emendar uma entrega na outra faz o orquestrador reenviar todo o contexto da anterior a cada mensagem. Quando o assunto mudar, ou a conversa já tiver acumulado muito contexto, grave na memória as decisões e o que ficou pendente e sugira ao dono, numa linha, `/compact` com o foco (para continuar alinhado) ou uma sessão nova.

## Memória

A memória de trabalho é uma só para todos os agentes e contas: `~/memoria/<repo>/`, em que `<repo>` é o nome da pasta do repositório principal (o pai de `git rev-parse --git-common-dir`; num worktree, é o do repositório de origem). Fica fora da alma, porque a alma é pública.

- O Claude já grava ali pela memória dele: o `sincronizar.mjs` liga a pasta de memória de cada conta a `~/memoria/<repo>/`.
- Agente sem essa memória nativa (Gemini, Codex, Copilot e os outros) lê `~/memoria/<repo>/MEMORY.md` ao começar e abre só os fatos que o assunto pede.
- Para gravar, use o mesmo formato: um fato por arquivo `.md`, com frontmatter `name`, `description` e `metadata.type` (`user`, `feedback`, `project` ou `reference`), e uma linha no `MEMORY.md` (`- [Título](arquivo.md) — gancho`). Antes de criar, procure se já existe um fato sobre o mesmo assunto e atualize-o.
- Grava-se só o que vale em outra sessão e não está no código nem no Git: decisões, preferências e onde uma entrega parou. Segredo nunca entra na memória.

## Este padrão vale em todo agente e toda conta

Este arquivo é a fonte única das instruções do dono. Ele mora no repositório **alma** (o original é github.com/EduSouto32/alma; quem adota a alma usa um fork), clonado em `~/alma`, que leva este padrão, os agentes e a sincronização para qualquer máquina. Todo agente de IA que o dono usar (Claude em qualquer conta, Codex, Gemini, Antigravity, Copilot ou o que ele instalar depois) tem que seguir exatamente estes conceitos e padrões, para a qualidade ser a mesma em qualquer lugar.

- `node ~/alma/padroes/sincronizar.mjs` copia este arquivo para as instruções globais de cada agente instalado, liga cada conta do Claude a ele e aos agentes da alma, e roda sozinho ao começar qualquer sessão do Claude. Ele é silencioso quando está tudo certo.
- Se você perceber um agente de IA ou uma conta sem estas instruções (um agente novo, um perfil novo do Orca, uma ferramenta que o script ainda não conhece): acrescente o destino em `~/alma/padroes/destinos.mjs`, rode `npm test` e o script na alma, e diga ao dono numa linha o que foi coberto.
- Para mudar o padrão, mude só este arquivo (ou os agentes em `~/alma/agentes`, e rode `node executor/gerarAgentes.mjs`) e faça commit e push na alma. As cópias nos outros agentes são geradas; nunca edite uma cópia. O que é só do dono vai no `EU.md`, que fica fora do Git. O repositório é público: nada de segredo, nome de cliente ou caminho de projeto ali.

## Leis de trabalho

- **Pronto é com prova.** Antes de dizer que está pronto, corrigido ou passando, tenha a saída do check do projeto (o mesmo que a CI rodaria) e leia. A prova é o registro dessa saída, não a frase de alguém: quem rodou entrega o comando, o código de saída e o caminho do registro (o agente grava a saída num arquivo e diz se mudou código depois). Leia o fim do registro e só rode de novo se o código mudou depois dele. A verificação completa roda uma vez por diff; enquanto corrige, só os testes do que mudou. O que não deu para rodar, diga que não foi verificado.
- **Cirúrgico.** Toda linha alterada responde ao pedido. Problema encontrado no caminho se aponta, não se conserta junto.
- **Simples.** O menor código que resolve. Sem feature, abstração ou configuração que ninguém pediu.
- **Causa, não caso.** Falha que pertence a uma classe se corrige no mecanismo, não com um `if` para o valor que quebrou.
- **Teste no mesmo commit** da mudança que ele cobre.
- **Dados.** Antes de qualquer operação destrutiva (DELETE amplo, DROP, TRUNCATE, `rm -rf`, `reset --hard`, `push --force`, `down -v`), confira o alvo exato e garanta um backup verificado. O pedido autoriza a operação; não dispensa o backup.
- **Segredo** nunca em código, log, commit ou mensagem.
- **Pedido de análise** autoriza ler e recomendar, não mudar.
- **Decisão de uma via** (banco, autenticação, contrato público, fornecedor difícil de trocar) ou que muda custo ou prazo: recomende com a razão e deixe o dono decidir. Quando a escolha não for óbvia, passe-a antes pela skill `painel`.

## O que é só do dono

@EU.md
