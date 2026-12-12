---
name: mover-tela
description: Define como uma interação de UI se move (menu que abre, modal, gaveta, notificação/toast, esqueleto de carregamento, troca de abas, gesto de arrastar, transição de página) e quando não animar. Use ao implementar transição de componente, abertura/fechamento de superfície ou troca de estado visual. Para auditar movimento que já existe, use revisar-movimento.
---

# Mover tela

O roteiro para animar UMA interação. A estrutura do código é da `feature-frontend`, o desenho da `desenhar-tela`, a revisão da tela da `revisar-tela` e a auditoria do movimento que já existe da `revisar-movimento`.

## 1. Movimento com função

Toda animação responde a uma pergunta: o que ela comunica? De onde veio, para onde foi, o que mudou, o que está carregando. Movimento sem função não entra.

A mesma superfície se comporta igual em todo o produto. Não anime dois elementos sem relação ao mesmo tempo: eles competem pela atenção e nenhum vence. Elementos da mesma relação espacial se movem juntos (§5).

## 2. Escala de tokens de movimento

Os valores são de **exemplo**. Se o projeto já tem tokens de movimento, valem os do projeto; reuse, não duplique.

| nome | valor | uso |
|---|---|---|
| `--mov-duracao-micro` | 80ms | atraso de intenção (tooltip), desmarcar, fade sob movimento reduzido |
| `--mov-duracao-rapida` | 150ms | fechar menu/modal/notificação, hover, troca de texto/ícone, tooltip aparecer |
| `--mov-duracao-base` | 250ms | abrir menu/modal, fechar gaveta, abas, acordeão, transição de página, revelar texto |
| `--mov-duracao-lenta` | 400ms | abrir gaveta, notificação entrar, revelar o conteúdo do esqueleto |
| `--mov-duracao-enfase` | 500ms | momento de destaque (sucesso, selo, número de evento) |
| `--mov-stagger` | 40ms | atraso por item em cascata |
| `--mov-ease-suave` | cubic-bezier(0.22, 1, 0.36, 1) | abrir superfícies, gaveta nos dois sentidos, deslize, hover |
| `--mov-ease-padrao` | ease-in-out | fechar menu/modal, troca de ícone/texto, revelar |
| `--mov-ease-saida` | ease-out | tooltip |
| `--mov-ease-mola` | cubic-bezier(0.34, 1.36, 0.64, 1) | pouso com overshoot: selo, número de evento, polegar do alternar |
| `--mov-distancia-curta` | 4px | texto, dígito, tooltip, selo, shake |
| `--mov-distancia-base` | 8px | número de evento, saída da notificação |
| `--mov-distancia-media` | 12px | transição de página, entrada da notificação, revelar texto |
| `--mov-escala-abertura` | 0.96 | escala inicial de menu, modal e bloco de resultado |
| `--mov-blur` | 2px | blur de troca (texto, ícone, esqueleto, notificação) |

As referências usam também as cores abaixo, só para o trecho funcionar sozinho: troque pelas do projeto. O bloco inteiro, com a classe de apoio que o esqueleto e o número usam:

```css
:root {
  --mov-duracao-micro: 80ms;
  --mov-duracao-rapida: 150ms;
  --mov-duracao-base: 250ms;
  --mov-duracao-lenta: 400ms;
  --mov-duracao-enfase: 500ms;
  --mov-stagger: 40ms;
  --mov-ease-suave: cubic-bezier(0.22, 1, 0.36, 1);
  --mov-ease-padrao: ease-in-out;
  --mov-ease-saida: ease-out;
  --mov-ease-mola: cubic-bezier(0.34, 1.36, 0.64, 1);
  --mov-distancia-curta: 4px;
  --mov-distancia-base: 8px;
  --mov-distancia-media: 12px;
  --mov-escala-abertura: 0.96;
  --mov-blur: 2px;

  --cor-superficie: #1c1c1f;
  --cor-fundo-escurecido: rgb(0 0 0 / 0.6);
  --cor-esqueleto: #3a3a40;
  --cor-borda: #85858f;
  --cor-acento: #8ab4ff;
  --cor-sobre-acento: #0b1220;
  --cor-erro: #ff7b7f;
  --cor-trilho-desligado: #6b6b76;
  --cor-trilho-ligado: #2f6fe0;
  --cor-polegar: #ffffff;
}

.so-leitor {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}
```

## 3. Regras de tempo

O valor certo não é o mais próximo de um número; é o que combina com **o que o movimento faz**.

- **Abrir devagar, fechar rápido.** A abertura explica; o fechamento livra o caminho. Menu e modal: `--mov-duracao-base` e `--mov-duracao-rapida`. Gaveta: `--mov-duracao-lenta` e `--mov-duracao-base`. Notificação: `--mov-duracao-lenta` e `--mov-duracao-rapida`.
- **Simétricos não se partem.** Um movimento reversível só usa a mesma duração e a mesma curva nos dois sentidos: transição de página, abas e acordeão em `--mov-duracao-base`; troca de ícone, troca de texto e alternar em `--mov-duracao-rapida`.
- **Overshoot só no pouso.** `--mov-ease-mola` é para o que chega e assenta: selo, número de evento, polegar do alternar. Nunca ao fechar ou sumir: balança e parece brinquedo.
- **Hover: entrada direta, saída macia.** Entra em `--mov-duracao-rapida`; sai em `--mov-duracao-base`, para assentar em vez de cortar. Os dois sentidos usam `--mov-ease-suave`, nunca mola. A duração que vale é a do estado de chegada:

```css
.cartao { transition: background-color var(--mov-duracao-base) var(--mov-ease-suave); }
.cartao:hover { background-color: var(--cor-superficie); transition-duration: var(--mov-duracao-rapida); }
```

- **Stagger contido.** `--mov-stagger` por item, com o total (atraso × itens) abaixo de ~300ms, senão o último parece atrasado. Em lista longa, limite quantos itens escalonam.
- **Atraso só com motivo.** Filtra o gatilho acidental (`--mov-duracao-micro` no tooltip) ou encadeia dois momentos. Se parece lento, encurte a duração. Nunca atrase fechar nem a saída do hover.
- **Distância segue a frequência.** Quanto mais frequente o movimento, menor a distância. Acima de ~40px, só gaveta e painel.

## 4. Molas, gesto e interrupção

O que a pessoa agarra, arrasta ou arremessa (gaveta, sheet, puxar para atualizar, swipe) se comporta como física: tem inércia, é interrompível e responde à velocidade do dedo. Aí duração e curva fixas dão lugar a uma mola de verdade, em JS.

- **Enquanto arrasta, 1:1.** `transform` igual ao delta do ponteiro, com `transition: none`: easing durante o arrasto faz parecer que a tela resiste.
- **Ao soltar, decida pela velocidade e pela distância.** O arremesso manda, no sentido em que foi; sem arremesso, manda quanto já andou.
- **A mola parte do valor e da velocidade atuais.** Use a mola da biblioteca de animação do projeto, com *response* (tempo até assentar) de cerca de 0,32s e *damping* 1, sem quique; abaixo de 1 só quando houve arremesso. `--mov-ease-mola` e `linear()` só desenham uma mola: interrompidos, recomeçam com velocidade zero.
- **Interrompível.** Tocou em pleno voo, a superfície volta a seguir o dedo, do ponto onde está. A transição de CSS já parte do valor computado; em JS, leia `getComputedStyle` antes de cancelar a animação.
- **Com alternativa sem arrasto.** Todo gesto tem um botão ou uma tecla que faz o mesmo (WCAG 2.5.7).

```js
const VELOCIDADE_DE_ARREMESSO = 0.5; // px/ms
const PROGRESSO_QUE_CONCLUI = 0.35;  // fração da distância total

/** velocidade > 0 vai no sentido de concluir; < 0, no de voltar. */
function concluiGesto({ velocidade, progresso }) {
  if (Math.abs(velocidade) >= VELOCIDADE_DE_ARREMESSO) return velocidade > 0;
  return progresso >= PROGRESSO_QUE_CONCLUI;
}
```

## 5. Coreografia

A direção do movimento conta de onde vim e para onde fui. Três relações:

- **Eixo compartilhado.** Estados irmãos entram e saem pelo mesmo eixo, em lados opostos e distância curta: X para irmãos laterais e passos, Y para fluxo vertical, Z (escala pequena e fade) para resumo → detalhe. É o modelo da transição de página.
- **Elemento que vira a superfície.** A linha ou o card cresce e se torna o detalhe. Use a View Transitions API, com o mesmo `view-transition-name` nos dois estados, ou FLIP. Sem elemento compartilhado, não é este caso.
- **Fade.** Estados sem relação espacial só trocam de opacidade. Deslizar conteúdo sem relação mente sobre a direção.

**FLIP** move um elemento entre dois lugares do layout (reordenar lista, grade → lista) sem animar `width`, `height`, `top` ou `left`, que refluem a página: meça a posição antiga, aplique o layout novo, meça de novo, devolva o elemento ao lugar antigo com `transform` e transicione o `transform` até zero.

**Intensidade por superfície.** Uso frequente é produtivo: `--mov-duracao-rapida` ou `--mov-duracao-base`, sem overshoot nem cascata. Momento raro (sucesso, primeira vez) pode ser expressivo: `--mov-duracao-enfase`, cascata. Se tudo é destaque, nada é.

## 6. Acessibilidade de movimento

- **`prefers-reduced-motion: reduce` troca o movimento, não só acelera.** Deslize, escala, blur e mola viram fade curto (até `--mov-duracao-rapida`) ou troca na hora. O deslocamento que é o próprio estado, como o polegar do alternar, fica, curto e sem mola. Vale no JS também (`matchMedia`).
- **A regra de movimento reduzido precisa vencer.** `@media` não soma especificidade: o seletor dela repete o atributo do estado que anula (`.x[data-estado]`, não `.x`). Confira com a preferência ligada, em cada estado.
- **O que se move sozinho por mais de 5s** (carrossel, marquee, feed) tem controle visível de pausar, mesmo para quem não pediu menos movimento (WCAG 2.2.2).
- **Nunca só o movimento informa.** Pareie com foco, texto ou `aria-live`.
- **Nunca bloqueie a entrada.** A superfície nova aceita foco e clique assim que aparece, não no último quadro. Única exceção: o clique na região capturada por uma View Transition, que o navegador segura até o fim (referência 17).
- **Sem piscar:** nada acima de 3 flashes por segundo (WCAG 2.3.1).

## 7. Qual transição usar

| elemento/verbo | referência | arquivo |
|---|---|---|
| trigger + superfície que cresce dele | menu suspenso | referencias/01-menu-suspenso.md |
| superfície centralizada, sem âncora | modal | referencias/02-modal.md |
| superfície que desliza de uma borda | gaveta | referencias/03-gaveta.md |
| aviso temporário que entra e sai sozinho | notificação (toast) | referencias/04-notificacao.md |
| conteúdo carregando | esqueleto | referencias/05-esqueleto.md |
| troca de aba/segmento | abas | referencias/06-abas.md |
| ação concluída (pago, enviado, salvo) | sucesso | referencias/07-sucesso.md |
| controle ligado/desligado persistente | alternar | referencias/08-alternar.md |
| rótulo curto de um controle sem texto | tooltip | referencias/09-tooltip.md |
| seção que abre/fecha no lugar | acordeão | referencias/10-acordeao.md |
| valor numérico que atualiza | número | referencias/11-numero.md |
| contador/indicador sobre um ícone | selo de notificação | referencias/12-selo-de-notificacao.md |
| seleção múltipla marcável | checkbox | referencias/13-checkbox.md |
| mesmo slot troca de ícone | troca de ícone | referencias/14-troca-de-icone.md |
| texto de um controle muda no lugar | troca de texto | referencias/15-troca-de-texto.md |
| campo inválido ao sair ou submeter | erro de campo | referencias/16-erro-de-campo.md |
| lista↔detalhe, passo 1↔2 | transição de página | referencias/17-transicao-de-pagina.md |
| bloco de texto entra em cascata | revelar texto | referencias/18-revelar-texto.md |

Cada referência traz quando usar, gatilhos, como (com os tokens), o que não fazer e acessibilidade. Abra só a que o caso pede. Uma transição que não está aqui entra como novo arquivo em `referencias/`, no mesmo formato.

## 8. Formato de saída

1. Instale os tokens uma vez no estilo global do projeto, ou reuse os que já existem.
2. Aplique a transição com os gatilhos `data-*`/`aria-*` da referência, sem inventar outra convenção.
3. Defina o estado inicial antes de animar, para não haver salto de layout nem animação no primeiro render.
4. Inclua sempre o bloco de movimento reduzido (§6).
5. No JS, siga `transitionend`/`animationend` ou leia a duração do token com `getComputedStyle`; nunca repita o número.
6. Diff pequeno; não renomeie variáveis que já existem.

## 9. Quando NÃO animar

- Resposta a clique que precisa ser instantânea.
- Dado que se atualiza mais de uma vez por segundo.
- Primeira renderização.
- O que é só decorativo.

## 10. Pronto quando

O movimento tem função, segue as regras de tempo, usa os tokens, não dá salto de layout, é interrompível quando é de gesto, e foi visto rodando: abrir, fechar, o estado de erro, só com o teclado e com `prefers-reduced-motion` ligado.
