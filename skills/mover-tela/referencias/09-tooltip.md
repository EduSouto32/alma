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
<button type="button" aria-describedby="dica-salvar" aria-label="Salvar">
  <svg aria-hidden="true">...</svg>
</button>
<span class="tooltip" role="tooltip" id="dica-salvar" data-open="false">Salvar (Ctrl+S)</span>
```

- `role="tooltip"` e `id` no balão; `aria-describedby` no gatilho aponta para esse `id`. Mantenha o nó montado e alterne `data-open="true|false"`; não recrie o elemento a cada abertura.
- Abre em `pointerenter` do gatilho e em `focus` (teclado), depois de um atraso curto.
- Fecha em `pointerleave`, em `blur` e no `Esc`, na hora. Ao cruzar do gatilho para o balão, mantenha aberto: sem essa ponte, ele some no caminho.
- Não dependa do `title` nativo como única via — ele não anima, não é estilizável e some sem controle.

## Como (com os tokens)

Fade com escala mínima e um deslocamento curto, saindo do gatilho.

```css
.tooltip {
  position: absolute;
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
.tooltip[data-open="true"] {
  visibility: visible;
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
- `Esc` fecha sem mover o foco; o balão nunca captura clique nem rouba o cursor (`pointer-events: none`).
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
