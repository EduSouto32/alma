# Tooltip (rótulo suspenso)

Um rótulo curto que responde "o que este controle faz?" quando ele não tem texto à vista. Nasce perto do gatilho e volta para ele, sem roubar mais atenção que o próprio controle.

## Quando usar

- Controle sem rótulo visível — um ícone-botão, um botão de barra — que precisa se explicar ao passar o mouse ou ao focar pelo teclado.
- Informação acessória de uma linha: o nome da ação, o atalho de teclado, uma dica curta que ajuda mas não é obrigatória.
- Nunca como o único lugar de uma informação essencial. Se a pessoa precisa do texto para agir, ele pertence à tela, não a um balão que depende de hover.
- Só quando existe uma âncora estável (o gatilho) de onde posicionar o balão. Sem âncora, não é tooltip.

## Gatilhos (HTML e estado)

O gatilho anuncia o texto e o balão se identifica como descrição dele:

```html
<span class="com-dica">
  <button type="button" aria-describedby="dica-salvar" aria-label="Salvar">
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">...</svg>
  </button>
  <span class="tooltip" role="tooltip" id="dica-salvar" data-open="false">Salvar (Ctrl+S)</span>
</span>
```

- `role="tooltip"` e `id` no balão; `aria-describedby` no gatilho aponta para esse `id`. Mantenha o nó montado e alterne `data-open="true|false"`; não recrie o elemento a cada abertura.
- Abre em `pointerenter` de `.com-dica` e em `focus` do gatilho (teclado); o atraso curto é do CSS.
- Fecha em `pointerleave` de `.com-dica`, em `blur` e no `Esc`, na hora. O contêiner abraça gatilho e balão, e o `::after` cobre a lacuna entre os dois: o ponteiro cruza sem fechar.
- Não dependa do `title` nativo como única via — ele não anima, não é estilizável e some sem controle.

## Como (com os tokens)

Fade com escala mínima e um deslocamento curto, saindo do gatilho.

```css
.com-dica { position: relative; display: inline-block; }
.tooltip {
  position: absolute;
  inset-block-end: calc(100% + var(--mov-distancia-base));
  inset-inline-start: 0;
  z-index: 80;
  width: max-content;
  max-width: 24ch;
  visibility: hidden;
  opacity: 0;
  transform: scale(0.98) translateY(var(--mov-distancia-curta));
  transform-origin: var(--tooltip-origem, bottom);
  pointer-events: none;
  transition:
    opacity 0s linear,
    transform 0s linear,
    visibility 0s linear;
}
.tooltip::after {
  content: "";
  position: absolute;
  inset: 100% 0 auto;
  height: var(--mov-distancia-base);
}
.tooltip[data-open="true"] {
  visibility: visible;
  pointer-events: auto;
  opacity: 1;
  transform: scale(1) translateY(0);
  transition:
    opacity var(--mov-duracao-rapida) var(--mov-ease-saida) var(--mov-duracao-micro),
    transform var(--mov-duracao-rapida) var(--mov-ease-saida) var(--mov-duracao-micro);
}
```

- Abertura em `--mov-duracao-rapida` com `--mov-ease-saida`, precedida do atraso de `--mov-duracao-micro`: o balão espera o ponteiro assentar antes de aparecer.
- Escala de `0.98` para `1` e deslocamento de `--mov-distancia-curta`: o suficiente para indicar de onde veio, longe de um "pop".
- `transform-origin` e posição são calculados pela origem do gatilho, para o balão crescer do lado certo.
- Saída instantânea (transições de `0s`): no estado fechado não há animação, o balão simplesmente sai.

## Não faça

- Usar tooltip para texto que deveria estar visível na tela — a informação some para quem não usa mouse.
- Mostrar só no hover: o teclado precisa do mesmo rótulo no foco.
- Saída lenta ou com fade demorado: o balão deve sumir assim que a pessoa sai.
- Cortar o texto numa linha sem quebrar: defina `max-width` e permita quebra de linha em vez de esconder o fim.
- Deixar o balão sumir quando o ponteiro cruza a lacuna até ele; mantenha a ponte de hover entre gatilho e balão.
- Animar escala grande, mola ou deslocamento longo: é um rótulo, não um destaque.

## Acessibilidade

- Aparece também no foco do teclado, não só no hover; o gatilho tem `aria-describedby` ligado ao balão.
- `Esc` fecha sem mover o foco; aberto, o balão aceita o ponteiro em cima dele (WCAG 1.4.13), e fechado não captura nada.
- Não é o único lugar da informação: leitor de tela e usuário de teclado chegam ao mesmo texto por outro caminho quando ele importa.
- Com `prefers-reduced-motion: reduce`, só fade, sem escala nem deslocamento:

```css
@media (prefers-reduced-motion: reduce) {
  .tooltip,
  .tooltip[data-open="true"] {
    transform: none;
    transition: opacity var(--mov-duracao-micro) linear;
  }
}
```
