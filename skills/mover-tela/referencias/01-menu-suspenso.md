# Menu suspenso (dropdown)

Uma superfície ancorada ao controle que a abriu. Ela nasce da origem — o próprio trigger — e se move para fora dele, nunca surge no centro da tela. O movimento diz "isto veio daqui", então o olho não precisa procurar o que apareceu.

## Quando usar

- Um trigger abre uma superfície presa a ele: menu de ações, seletor de valor, lista curta de opções, popover de conta.
- O conteúdo é pequeno e de leitura rápida; se cresce muito ou precisa de formulário longo, é modal, não menu.
- Existe uma âncora visível e estável (botão, ícone, campo). Sem trigger claro, não há de onde crescer: use modal.
- A posição pode ser calculada a partir do trigger e, quando falta espaço, reposicionada para o lado oposto sem perder a origem.

## Gatilhos (HTML e estado)

- `data-open="true|false"` no container da superfície é a única fonte de verdade do aberto. O CSS não adivinha estado por classe solta.
- `data-origin="top|bottom|left|right"` define de qual borda a animação parte. Para âncoras fora do fluxo, aceite coordenadas (`data-origin="x,y"`) e traduza para `transform-origin`.
- No trigger: `aria-expanded` reflete o estado, `aria-controls` aponta para o id da superfície, e `aria-haspopup="menu"` quando for menu de ações.
- Na superfície: `role="menu"`, itens com `role="menuitem"`, `tabindex="-1"` para navegação por setas.
- Fechar: clique fora (listener no documento, não no fundo da página), `Esc`, e seleção de um item. Ao fechar, o estado volta a `false` antes de esconder visualmente.

## Como (com os tokens)

- Abrir com `--mov-duracao-rapida`; se houver mais de 6 itens ou conteúdo com imagem, suba para `--mov-duracao-base`.
- `transform` de escala partindo de `0.96` (ou do token de abertura do projeto) até `1`, com `transform-origin` colocado na borda do trigger correspondente a `data-origin`. Um menu que abre para baixo cresce a partir do topo, no eixo do botão.
- Opacidade sobe junto, de `0` a `1`, no mesmo tempo. Nunca a opacidade sozinha: sem escala, o menu "pisca".
- `--mov-ease-suave` na abertura: começa rápido e assenta, parecendo que sai do trigger.
- Fechar mais rápido que abrir — use `--mov-duracao-micro` a `--mov-duracao-rapida` e `--mov-ease-padrao`. A saída é menos observada; a pressa devolve o controle.
- Ao fechar, espere o fim da transição para aplicar `visibility: hidden` e `pointer-events: none`, mantendo o nó montado. Sem isso, sobra um menu invisível capturando cliques.
- Se a altura é previsível, anime também a escala no eixo do crescimento com cuidado; para altura de conteúdo variável, prefira só escala e opacidade (ver "Não faça").

```css
.menu-suspenso {
  transform-origin: var(--menu-origem, top);
  opacity: 0;
  transform: scale(0.96);
  visibility: hidden;
  pointer-events: none;
  transition:
    opacity var(--mov-duracao-rapida) var(--mov-ease-padrao),
    transform var(--mov-duracao-rapida) var(--mov-ease-padrao),
    visibility 0s var(--mov-duracao-rapida);
}
.menu-suspenso[data-open="true"] {
  opacity: 1;
  transform: scale(1);
  visibility: visible;
  pointer-events: auto;
  transition:
    opacity var(--mov-duracao-rapida) var(--mov-ease-suave),
    transform var(--mov-duracao-rapida) var(--mov-ease-suave),
    visibility 0s;
}
@media (prefers-reduced-motion: reduce) {
  .menu-suspenso,
  .menu-suspenso[data-open="true"] {
    transition: opacity var(--mov-duracao-micro) linear;
    transform: none;
  }
}
```

## Não faça

- Animar o container da página, o wrapper da tela ou o `body`. O movimento pertence à superfície, nunca ao fundo.
- Crescer do centro quando o menu é ancorado: parece um modal disfarçado e quebra a leitura de origem.
- Deixar o menu no DOM sem `visibility: hidden` e `pointer-events: none` quando fechado — vira armadilha de clique.
- Animar `height` de conteúdo de tamanho variável: a altura salta e o texto reflui no meio do movimento. Escala e opacidade bastam.
- Deslocar o menu com `translateY` grande: parece cair de longe e perde a âncora. Deslocamento curto (até `--mov-distancia-base`) no máximo.
- Fechar mais devagar que abrir. A saída arrastada trava a sensação de resposta.

## Acessibilidade

- Ao abrir, mova o foco para o primeiro item do menu. Ao fechar por `Esc` ou clique fora, devolva o foco ao trigger.
- `Esc` fecha e devolve o foco; setas movem entre itens; `Home` e `End` vão ao primeiro e ao último.
- `aria-expanded` no trigger acompanha o estado. `aria-controls` liga o trigger à superfície para leitores de tela.
- Com `prefers-reduced-motion: reduce`, sem escala e sem deslocamento: apenas um fade curto de `--mov-duracao-micro`. O menu aparece no lugar.
- Contraste e foco visível do item ativo independentes da animação; reduzir movimento não pode esconder o cursor de navegação.
