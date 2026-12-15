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
<div class="accordion__item" data-open="false">
  <h2>
    <button type="button" class="accordion__trigger"
            aria-expanded="false" aria-controls="panel-shipping"
            id="shipping-title">
      Shipping e timeout
      <svg class="accordion__chevron" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">...</svg>
    </button>
  </h2>
  <div class="accordion__track">
    <div class="accordion__region" role="region"
         id="panel-shipping" aria-labelledby="shipping-title" inert>
      <div class="accordion__content">...</div>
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
.accordion__track {
  display: grid;
  grid-template-rows: 0fr;
  transition: grid-template-rows var(--mov-duration-base) var(--mov-ease-soft);
}
.accordion__item[data-open="true"] .accordion__track {
  grid-template-rows: 1fr;
}
.accordion__region {
  overflow: hidden;
  min-height: 0;
}
.accordion__content {
  opacity: 0;
  transition: opacity var(--mov-duration-fast) var(--mov-ease-standard);
}
.accordion__item[data-open="true"] .accordion__content {
  opacity: 1;
}
.accordion__chevron {
  transition: transform var(--mov-duration-base) var(--mov-ease-soft);
}
.accordion__item[data-open="true"] .accordion__chevron {
  transform: rotate(180deg);
}
```

- `grid-template-rows` from `0fr` to `1fr`, with the child at `overflow: hidden` and `min-height: 0`: the height follows the real content without measuring it in JS.
- Inner padding goes on `.accordion__content`; on the region it would stay visible with the section closed.
- `--mov-duration-base` with `--mov-ease-soft`: the section grows and settles, without bulging.
- The chevron rotates 180° over the same time, working as a state indicator.
- The inner content can enter with a short fade (`--mov-duration-fast`) over the opening, so it does not appear abruptly.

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
  .accordion__track,
  .accordion__content,
  .accordion__chevron {
    transition: none;
  }
}
```
