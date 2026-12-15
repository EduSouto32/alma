# Accordion (expand and collapse)

A section that opens and closes in place, pushing the content below without changing screens. The motion says "this was hidden here and now appears", preserving the rest of the page.

## When to use

- Stacked sections that open and close in place: FAQs, configuration groups, an item's details.
- When the person needs to compare titles and decide what to open, without losing the page context.
- A few alternative sections open at a time when the choices compete; several when they are independent and can stay open together.
- Do not use it for content that must always be visible, or for navigation between screens — that is not an accordion.

## Triggers (HTML and state)

The header is a button that controls a region labeled by it:
```html
<div class="acordeao__item" data-open="false">
  <h2>
    <button type="button" class="acordeao__gatilho"
            aria-expanded="false" aria-controls="painel-frete"
            id="titulo-frete">
      Frete e prazo
      <svg class="acordeao__chevron" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">...</svg>
    </button>
  </h2>
  <div class="acordeao__trilho">
    <div class="acordeao__regiao" role="region"
         id="painel-frete" aria-labelledby="titulo-frete" inert>
      <div class="acordeao__conteudo">...</div>
    </div>
  </div>
</div>
```

- `data-open="true|false"` on the item is the source of truth; CSS does not guess state from a loose class.
- The button carries `aria-expanded` (mirrors the state) and `aria-controls` (points to the region's `id`).
- The region has `role="region"` and `aria-labelledby` set to the button's `id`.
- Collapsed content leaves the focus flow: `inert` on the closed region, not just `overflow: hidden`. JS changes `data-open`, `aria-expanded` and `inert` together. `hidden` does not work here: it cuts the animation.
- The chevron is decorative (`aria-hidden`): the state belongs to `aria-expanded`, not to the icon.

## How (with the tokens)

Animate the grid row, not a pixel height. The grid is the track, which has the region as its only child; on the item itself, the title would occupy the animated row and the region would never collapse:

```css
.acordeao__trilho {
  display: grid;
  grid-template-rows: 0fr;
  transition: grid-template-rows var(--mov-duracao-base) var(--mov-ease-suave);
}
.acordeao__item[data-open="true"] .acordeao__trilho {
  grid-template-rows: 1fr;
}
.acordeao__regiao {
  overflow: hidden;
  min-height: 0;
}
.acordeao__conteudo {
  opacity: 0;
  transition: opacity var(--mov-duracao-rapida) var(--mov-ease-padrao);
}
.acordeao__item[data-open="true"] .acordeao__conteudo {
  opacity: 1;
}
.acordeao__chevron {
  transition: transform var(--mov-duracao-base) var(--mov-ease-suave);
}
.acordeao__item[data-open="true"] .acordeao__chevron {
  transform: rotate(180deg);
}
```

- `grid-template-rows` from `0fr` to `1fr`, with the child at `overflow: hidden` and `min-height: 0`: the height follows the real content without measuring it in JS.
- Inner padding goes on `.acordeao__conteudo`; on the region it would stay visible with the section closed.
- `--mov-duracao-base` with `--mov-ease-suave`: the section grows and settles, without bulging.
- The chevron rotates 180° over the same time, working as a state indicator.
- The inner content can enter with a short fade (`--mov-duracao-rapida`) over the opening, so it does not appear abruptly.

## Don't

- Animate a `height` computed in pixels: with variable content the height jumps and the text reflows mid-motion.
- Leave collapsed content focusable or tabbable — use `inert`, not just the visual collapse.
- Open several sections competing for attention at the same time when the choices are exclusive.
- A chevron that does not change to show state, or that rotates unrelated to `aria-expanded`.
- Animate the page container instead of the section; the motion belongs to the item that opens.
- A transition too long: the opening explains, but it must end.

## Accessibility

- `aria-expanded` and `aria-controls` always consistent with the visual state and the real region.
- The region is labeled by the header's `aria-labelledby`; screen readers announce the title before the content.
- Keyboard: `Enter` and `Space` on the button open and close; in a group accordion, arrow keys move between headers, following the group pattern.
- Collapsed content leaves the focus flow; no hidden link or field receives Tab.
- With `prefers-reduced-motion: reduce`, it opens and closes without height animation — the switch is instant:

```css
@media (prefers-reduced-motion: reduce) {
  .acordeao__trilho,
  .acordeao__conteudo,
  .acordeao__chevron {
    transition: none;
  }
}
```
