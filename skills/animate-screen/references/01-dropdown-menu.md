# Menu suspenso (dropdown)

Uma superfície ancorada ao controle que a abriu. Ela nasce da origem — o próprio trigger — e se move para fora dele, nunca surge no centro da tela. O movimento diz "isto veio daqui", então o olho não precisa procurar o que apareceu.

## Quando usar

- Um trigger abre uma superfície presa a ele: menu de ações, seletor de valor, lista curta de opções, popover de conta.
- O conteúdo é pequeno e de leitura rápida; se cresce muito ou precisa de formulário longo, é modal, não menu.
- Existe uma âncora visível e estável (botão, ícone, campo). Sem trigger claro, não há de onde crescer: use modal.
- A posição pode ser calculada a partir do trigger e, quando falta espaço, reposicionada para o lado oposto sem perder a origem.

## Gatilhos (HTML e estado)

- `data-open="true|false"` no container da superfície é a única fonte de verdade do aberto. O CSS não adivinha estado por classe solta.
- `data-origin="top|bottom|left|right"` diz qual borda da superfície toca o trigger, e o CSS traduz em `transform-origin`. Para âncora fora do fluxo (menu de contexto), grave o ponto em `--menu-origem` no próprio elemento.
- No trigger: `aria-expanded` reflete o estado, `aria-controls` aponta para o id da superfície, e `aria-haspopup="menu"` quando for menu de ações.
- Na superfície: `role="menu"`, itens com `role="menuitem"`, `tabindex="-1"` para navegação por setas.
- Fechar: clique fora (listener no documento, não no fundo da página), `Esc`, e seleção de um item. Ao fechar, o estado volta a `false` antes de esconder visualmente.

```html
<div class="ancora">
  <button type="button" id="abrir-acoes" aria-haspopup="menu" aria-expanded="false" aria-controls="menu-acoes">Ações</button>
  <div class="menu-suspenso" id="menu-acoes" role="menu" aria-labelledby="abrir-acoes" data-open="false" data-origin="top">
    <button type="button" role="menuitem" tabindex="-1">Renomear</button>
    <button type="button" role="menuitem" tabindex="-1">Duplicar</button>
  </div>
</div>
```

## Como (com os tokens)

- Abrir em `--mov-duracao-base`, fechar em `--mov-duracao-rapida`.
- `transform` de escala partindo de `--mov-escala-abertura` até `1`, com `transform-origin` colocado na borda do trigger correspondente a `data-origin`. Um menu que abre para baixo cresce a partir do topo, no eixo do botão.
- Opacidade sobe junto, de `0` a `1`, no mesmo tempo. Nunca a opacidade sozinha: sem escala, o menu "pisca".
- `--mov-ease-suave` na abertura: começa rápido e assenta, parecendo que sai do trigger.
- Fechar usa `--mov-ease-padrao`. A saída é menos observada; a pressa devolve o controle.
- Ao fechar, espere o fim da transição para aplicar `visibility: hidden` e `pointer-events: none`, mantendo o nó montado. Sem isso, sobra um menu invisível capturando cliques.

```css
.ancora { position: relative; display: inline-block; }
.menu-suspenso {
  position: absolute;
  inset-block-start: 100%;
  inset-inline-start: 0;
  z-index: 40;
  transform-origin: var(--menu-origem, top);
  opacity: 0;
  transform: scale(var(--mov-escala-abertura));
  visibility: hidden;
  pointer-events: none;
  transition:
    opacity var(--mov-duracao-rapida) var(--mov-ease-padrao),
    transform var(--mov-duracao-rapida) var(--mov-ease-padrao),
    visibility 0s var(--mov-duracao-rapida);
}
.menu-suspenso[data-origin="bottom"] { --menu-origem: bottom; inset-block: auto 100%; }
.menu-suspenso[data-origin="left"] { --menu-origem: left; inset-block-start: 0; inset-inline-start: 100%; }
.menu-suspenso[data-origin="right"] { --menu-origem: right; inset-block-start: 0; inset-inline: auto 100%; }
.menu-suspenso[data-open="true"] {
  opacity: 1;
  transform: scale(1);
  visibility: visible;
  pointer-events: auto;
  transition:
    opacity var(--mov-duracao-base) var(--mov-ease-suave),
    transform var(--mov-duracao-base) var(--mov-ease-suave),
    visibility 0s;
}
@media (prefers-reduced-motion: reduce) {
  .menu-suspenso {
    transform: none;
    transition: opacity var(--mov-duracao-micro) linear, visibility 0s var(--mov-duracao-micro);
  }
  .menu-suspenso[data-open="true"] {
    transform: none;
    transition: opacity var(--mov-duracao-micro) linear, visibility 0s;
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
