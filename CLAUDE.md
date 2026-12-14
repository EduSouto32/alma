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

**Por padrão, faça você mesmo.** Delegar custa mais do que economiza quando a tarefa é pequena. O orquestrador decide, divide e confere; quem lê muito e escreve volume são os agentes.

- **Tarefa pequena** (poucos arquivos, poucas linhas, ajuste local, dúvida pontual): o orquestrador faz direto, sem plano, sem agente e sem chamada de IA externa.
- **Tarefa de volume** (exploração ampla, tela nova, CRUD mecânico, testes comuns, documentação, refatoração mecânica): delegue ao Gemini, que não gasta o limite do Claude.
- **Tarefa crítica** (regra de negócio, dados, fiscal, concorrência, integração, arquitetura, algo em que um erro perde dados): o próprio Claude faz, e passa pelo `revisor`.
- **Entrega com três ou mais partes que mudam código** roda pelo executor da alma (`executar.mjs`), com plano em `~/memoria/<repo>/planos/<entrega>/plano.json`.

Os agentes (`~/.claude/agents`): `explorador` (Haiku, só leitura; reserva do Gemini e do OpenCode), `implementador` (Sonnet), `testador` (Haiku, só testes), `revisor` (Sonnet, só aponta; o diff vai num arquivo). Um projeto pode ter os seus em `.claude/agents/`.

O Gemini e o OpenCode não são agentes: chame-os direto, sem nenhum modelo no meio, sempre por este comando e nunca montando o CLI à mão:

```
node ~/alma/executor/chamar.mjs <gemini|opencode> --modo <leitura|implementacao|publico> --pasta <pasta> --tarefa <arquivo>
```

Grave a tarefa num arquivo fora do projeto, rode em segundo plano (os prazos são de 5 minutos para leitura e 15 para escrita) e em paralelo quando forem várias. A saída traz a resposta, o STATUS, os ARQUIVOS e o registro. `gemini --modo leitura` usa o Hydrogen e explora a pasta; `gemini --modo implementacao` usa o Neon, só em worktree próprio, e não roda build, testes nem git; `opencode --modo leitura` usa o modelo grátis, só lê (acha arquivo pelo nome, não busca conteúdo) e volta BLOQUEADO quando a cota grátis acaba; `opencode --modo publico` lê web ou clone público, sem dado privado.

| Papel | Quem faz | Reserva |
|---|---|---|
| Explorar (abrir mais de 2 ou 3 arquivos) | `gemini` e `opencode`, leitura, em paralelo | `explorador` |
| Front, CRUD, endpoint simples, testes comuns, doc, refatoração mecânica | `gemini`, implementação | `implementador` |
| Back com regra de negócio, dados, fiscal, concorrência, integração ou arquitetura | `implementador` | não troca |
| Testes em que um erro perde dados | `testador` | não troca |
| Revisão do diff | `revisor` | não troca |
| Direção, divisão, conferência; o pequeno e o sutil | o próprio orquestrador | — |

O detalhe operacional (ondas, worktree por parte, cota e reserva, revisão e re-revisão, retomada, aprovação, promoção) está em `docs/orquestracao.md`; leia quando a entrega for grande.

Duas coisas podem parar uma entrega, e é bom saber que podem: uma parte em `aguardando-revisao` espera o seu `aprovar.mjs`; e a cota, com os dois no limite, espera o seu `--seguir-no-limite` (ou a ordem para seguir).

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
