# Skeleton and reveal

## When to use

When content is still loading and you already know its shape: reserve the exact space the content will occupy and show a placeholder on the same grid, so the arrival of the data does not push the screen (zero layout jump). Then reveal the content in the same place, without the layout changing. Do not use it when the shape of the result is unpredictable, or when the wait runs past a few seconds and the data may never arrive without a user action — then the right move is an error or empty state, not a skeleton that spins forever.

## Triggers (HTML and state)

The state lives on the container that represents the loadable region, not on the skeleton:

```html
<p class="so-leitor" role="status">Carregando pedidos</p>
<section class="regiao" data-estado="carregando" aria-busy="true">
  <ul class="esqueleto" aria-hidden="true">
    <li class="item-esqueleto"><span class="linha" style="width: 60%"></span></li>
    <li class="item-esqueleto"><span class="linha" style="width: 45%"></span></li>
  </ul>
  <div class="conteudo"></div>
</section>
```

- `data-estado` is `carregando` (loading), `pronto` (ready), `vazio` (empty) or `erro` (error); it is the single source of what to render.
- `.conteudo` receives what the state asks for: the data, the empty state with the next step, or the error with "try again". All three take the skeleton off the stage the same way.
- `aria-busy="true"` only while `data-estado="carregando"`; in any other state, remove it.
- The announcement lives in a `role="status"` outside the region: inside it, `aria-busy` may hold it back and the reader would read the whole content.
- The skeleton is `aria-hidden="true"`: it is decoration; the screen reader hears the announcement, not each block.
- The skeleton mirrors the real content's grid: same row heights, same column widths, same `gap`. If the content has three 180px cards, the skeleton has three 180px blocks on the same grid.
- Use `grid-template-columns` identical to the final content's; the skeleton inherits the grid class, it does not reinvent it.

## How (with the tokens)

The pulse is soft and continuous, never flickering, and it stops as soon as the wait ends, whether successfully or not:

```css
.esqueleto { list-style: none; margin: 0; padding: 0; }
.esqueleto .linha {
  display: block;
  height: 1lh;
  border-radius: 4px;
  background: var(--cor-esqueleto);
}
.item-esqueleto {
  animation: esqueleto-pulso var(--mov-duracao-lenta) linear infinite alternate;
}
.regiao:not([data-estado="carregando"]) .item-esqueleto { animation-play-state: paused; }
@keyframes esqueleto-pulso {
  from { opacity: 0.55; }
  to   { opacity: 1; }
}
```

- Pulse by opacity, at the `--mov-duracao-lenta` rhythm; no shimmer bar sliding across unless the product asks for it.
- The reveal is a cross-fade with a light blur on exit; skeleton and content share the same grid cell, so the box does not change height:

```css
.regiao { display: grid; }
.regiao > * { grid-area: 1 / 1; min-width: 0; }
.regiao .esqueleto,
.regiao .conteudo {
  transition: opacity var(--mov-duracao-lenta) var(--mov-ease-padrao),
              filter var(--mov-duracao-lenta) var(--mov-ease-padrao);
}
.regiao[data-estado="carregando"] .conteudo { opacity: 0; visibility: hidden; }
.regiao:not([data-estado="carregando"]) .esqueleto {
  opacity: 0;
  visibility: hidden;
  filter: blur(var(--mov-blur));
  transition: opacity var(--mov-duracao-lenta) var(--mov-ease-padrao),
              filter var(--mov-duracao-lenta) var(--mov-ease-padrao),
              visibility 0s var(--mov-duracao-lenta);
}
```

- The swap is opacity and blur, never height.
- The optical offset of the entry, if any, is at most `--mov-distancia-curta`, and only within the reserved box.
- When the data arrives and the real height is larger than the reserved one, accept the growth once, contained; the skeleton should have been sized to err upward, not downward.
- In `erro` and `vazio`, the same rule as `pronto` applies: the skeleton never survives them.

## Don't

- A skeleton with a different height from the content: it causes the very layout jump it should prevent.
- A spinner in place of a skeleton when the content's shape is already known: you waste the chance to reserve the space.
- A fast, flickering or strongly shining pulse: it distracts and tires; the pulse is discreet and slow.
- Keep the skeleton pulsing after an error or an empty state: it signals "coming soon", which is a lie in those states.
- Animate each skeleton block in an endless cascade: it becomes noise; the pulse belongs to the whole piece, one pulse.
- Transition height, `margin` or `gap` on the swap to "accommodate" the content: that is the jump, disguised.

## Accessibility

- The screen reader says "Carregando pedidos" and then the result ("12 orders", "Could not load"), never the skeleton.
- In `prefers-reduced-motion: reduce`, no pulse (static skeleton) and reveal by opacity only, no blur and no displacement:

```css
@media (prefers-reduced-motion: reduce) {
  .item-esqueleto { animation: none; opacity: 0.7; }
  .regiao[data-estado] .conteudo { transition: opacity var(--mov-duracao-rapida) linear; }
  .regiao[data-estado] .esqueleto {
    filter: none;
    transition: opacity var(--mov-duracao-rapida) linear, visibility 0s var(--mov-duracao-rapida);
  }
  .regiao[data-estado="carregando"] .esqueleto { transition: none; }
}
```

- Focus what matters: if the region is a dialog or a route change, move focus to what became ready, without trapping focus on the placeholder.
- Ensure the skeleton's contrast against the background (it must not vanish), and that the error state is read and reachable by keyboard.
