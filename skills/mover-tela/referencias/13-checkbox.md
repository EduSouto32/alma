# Checkbox: marcar e desmarcar

## Quando usar

Para uma escolha múltipla que nasce de um clique e vale só ali: marcar opções de uma lista, aceitar um termo ("concordo"), filtrar itens. O estado é o resultado de uma ação pontual, não uma preferência que fica valendo depois — por isso ele é diferente do toggle: o switch liga algo que persiste, a caixa marca a escolha do momento e é lida como tal. Uma caixa sozinha não representa ligado/desligado de uma configuração; se for esse o caso, use `08-alternar.md`. Marcadores de progresso ou seleção única "escolha um destes" também não são checkbox: o primeiro é inteiro do fluxo, o segundo é radio.

## Gatilhos (HTML e estado)

Comece pelo `input type="checkbox"` nativo dentro de um `<label>`; o navegador já entrega foco, teclado e leitor de tela. Só customize se o desenho exigir, e então espelhe o estado em `data-checked="true|false"` no contêiner para o CSS reagir, mantendo o input real no DOM, acessível (não `display: none`):

```html
<label class="caixa">
  <input type="checkbox" class="caixa__input" checked>
  <span class="caixa__marca" aria-hidden="true">
    <svg viewBox="0 0 16 16"><path class="caixa__check" d="M3 8.5l3.5 3.5L13 5"/></svg>
  </span>
  <span class="caixa__texto">Concordo com os termos</span>
</label>
```

- O estado visual vem de `data-checked` no contêiner ou de `:checked` no input, via seletor irmão; não dependa de classe trocada por JS solto.
- O check é SVG com `stroke-dasharray`/`stroke-dashoffset`; o comprimento do traço é medido uma vez pelo `pathLength` ou pelo `getTotalLength()`.
- O input nativo continua focável e operável; o visual é a camada por cima, não um substituto.

## Como (com os tokens)

Ao marcar, a caixa preenche primeiro (cor de fundo, borda) e só então o traço se desenha, em sequência — não ao mesmo tempo. Ao desmarcar, seja mais rápido e mais simples: a caixa esvazia e o traço pode sumir por opacidade, sem percorrer o caminho de volta.

```css
.caixa__marca {
  display: grid; place-items: center;
  width: 18px; height: 18px;
  border: 1.5px solid var(--cor-borda);
  border-radius: 4px;
  background: transparent;
  transition: background-color var(--mov-duracao-rapida) var(--mov-ease-padrao),
              border-color var(--mov-duracao-rapida) var(--mov-ease-padrao);
}
.caixa[data-checked="true"] .caixa__marca {
  background: var(--cor-acento);
  border-color: var(--cor-acento);
}

.caixa__check {
  fill: none;
  stroke: var(--cor-sobre-acento);
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-dasharray: var(--traco, 22);
  stroke-dashoffset: var(--traco, 22);
}
.caixa[data-checked="true"] .caixa__check {
  transition: stroke-dashoffset var(--mov-duracao-rapida) var(--mov-ease-padrao)
              var(--mov-duracao-micro);
  stroke-dashoffset: 0;
}
```

- O preenchimento deve começar antes do traço; o pequeno atraso (`--mov-duracao-micro`) no `stroke-dashoffset` garante que o check apareça sobre a caixa já colorida, não sobre o vazio.
- Desmarcando, o traço volta por opacidade curta e a cor some junto, em `--mov-duracao-micro` a `--mov-duracao-rapida`; nada de redesenhar o caminho ao contrário.

## Não faça

- Usar `div`/`span` clicável como caixa, sem `role="checkbox"`, `aria-checked` e teclado; parece caixa e não é.
- Esconder o input com `display: none` ou `visibility: hidden` e perder foco e teclado junto; para custom, mantenha-o acessível (visualmente oculto, não removido).
- Animar `width`, `height`, `margin` ou `padding` da caixa: muda o layout ao redor e trava em listas longas; a caixa tem tamanho fixo e o que muda é cor e traço.
- Traço que "desenha" devagar para uma ação instantânea: marcar precisa parecer imediato; se o desenho do check passa de `--mov-duracao-rapida`, está lento demais.
- Desenhar o check em loop, pulsar ou dar quique na marcação; um check que aparece resolve, o resto é ruído.
- Comunicar o estado só pela cor de fundo; o traço presente/ausente é a diferença que fica para quem não vê cor.

## Acessibilidade

- O input nativo com `label` associada é a base: clique no texto marca, Tab alcança, Espaço alterna. O visual customizado é `aria-hidden`, o estado real mora no input.
- Foco visível na caixa (anel em `:focus-visible`), nunca removido sem substituto; se a borda é o único indicador de foco, ela muda de forma além da cor.
- Contraste da caixa marcada contra o fundo e do traço contra o preenchimento, nos dois estados; alvo de toque de pelo menos 44×44px, com área clicável cobrindo o texto quando houver.
- `aria-label`/texto do `label` descreve a escolha ("Receber novidades por email"), sem "marque aqui".
- Sob `prefers-reduced-motion: reduce`, a marcação aplica na hora, sem traço animado: caixa e check aparecem no estado final de imediato.

```css
@media (prefers-reduced-motion: reduce) {
  .caixa__marca, .caixa__check,
  .caixa[data-checked="true"] .caixa__check {
    transition: none;
  }
}
```
