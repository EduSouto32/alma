# Staggered text reveal

## When to use

When a **stacked block of text** appears all at once and the staggered entry helps read the hierarchy: a section's highlighted title, the list of section headings on a page, a short set of items that enter together. The stagger gives the eye an order — first the top one, then the one below — and the reader understands what came first. Do not use it on **long reading text** (paragraphs, articles, document bodies): revealing word by word or line by line gets in the way of someone who just wants to read, and turns content into a show. It fits a few items (a title, up to about 6–8 short lines), not a wall of text.

## Triggers (HTML and state)

A container marks the set with `data-reveal` (reveal); each line is a child item. The reveal runs **only once**, when the block enters the view:

```html
<h2 class="title" data-reveal>
  <span class="line" style="--i: 0">Engineering</span>
  <span class="line" style="--i: 1">that holds up</span>
  <span class="line" style="--i: 2">in production</span>
</h2>
```

- `data-reveal` on the container; each item (line, icon, section title) gets `--i` with its index. The delay is `calc(var(--i) * var(--mov-stagger))` — the index is data, the stagger value is a token.
- JS is what hides, in the same step it attaches the observer: `data-revealed="false"` hides, `"true"` reveals, and **without the attribute the text is in view**. If the script fails or does not arrive, no one loses the text.
- Trigger with an `IntersectionObserver` when the container crosses the viewport, then stop observing: it reveals once, and does not re-animate when scrolling up and down.

```js
const observer = new IntersectionObserver((inputs) => {
  for (const { isIntersecting, target } of inputs) {
    if (!isIntersecting) continue;
    target.dataset.revealed = 'true';
    observer.unobserve(target);
  }
});
for (const block of document.querySelectorAll('[data-reveal]')) {
  block.dataset.revealed = 'false';
  observer.observe(block);
}
```

- Run this before the first paint (a plain script right after the block, not `defer` or a module; in React, `useLayoutEffect`), or the text that is already visible will flash.
- The state belongs to the container, not to each item; the CSS derives the rest. No loop, no `infinite`.
- The content **is already in the DOM** on first render. The hiding is only visual (opacity/displacement), never `display:none` or removal.

## How (with the tokens)

Each item rises from `--mov-distance-medium` with a fade and a light blur, on `--mov-ease-standard` and `--mov-duration-base`, offset by `--mov-stagger`:

```css
.title .line { display: block; }

[data-reveal][data-revealed="false"] .line {
  opacity: 0;
  transform: translateY(var(--mov-distance-medium));
  filter: blur(var(--mov-blur));
}

[data-reveal][data-revealed="true"] .line {
  transition:
    opacity var(--mov-duration-base) var(--mov-ease-standard),
    transform var(--mov-duration-base) var(--mov-ease-standard),
    filter var(--mov-duration-base) var(--mov-ease-standard);
  transition-delay: calc(min(var(--i), 6) * var(--mov-stagger));
}
```

- Displacement **from below upward** (positive `translateY` in the initial state), consistent with text rising into place. `--mov-distance-medium` keeps the motion perceptible without looking like the line falls from far away.
- `--mov-ease-standard` (not the spring) because revealing text is settling, not celebrating: no overshoot in typography.
- The stagger is `--mov-stagger` per item. If the list grows, the **last** item must not take long — the total delay has to fit before reading starts; `min(var(--i), 6)` caps the total at 240ms.
- The blur is `--mov-blur`, light; it goes to zero together with the opacity. On low-performance screens, prefer only opacity + `translateY` and drop the `filter`.
- Animate only `opacity`, `transform` and `filter` — composited properties. Do not animate `height`, `top` or `margin` to "push" a line: it causes a jump and reflow.

## Don't

- Animate long reading paragraphs, letter by letter or line by line: it distracts from reading and turns essential content into showcase animation.
- Run on a loop or re-animate on every scroll: the reveal is a door that opens once; repeating it annoys and wipes out the hierarchy effect.
- A stagger so long that the last item looks stuck waiting its turn: when the total delay exceeds the duration of a quick read, it becomes sluggishness.
- Hiding essential content until the animation happens: if JS fails or the observer does not fire, the text must be visible — which is why the CSS never hides on its own.
- Animating top-down, or from one side, unrelated to the text that rises; an inconsistent displacement confuses reading.

## Accessibility

- The content exists in the DOM **before** animating: initial opacity and `transform` are purely visual, never `display:none`, `visibility:hidden` (which removes it from the screen reader), or content injected by JS. Anyone with JS off or a screen reader reads the full text.
- Visibility for screen readers does not depend on opacity: text at `opacity: 0` stays in the accessibility tree, which is correct here — the content does not vanish, it just arrives.
- Do not rely on the fade to convey that the content appeared; the semantics (`h2`, list of headings) already carry the hierarchy.
- Under `prefers-reduced-motion: reduce`, reveal **everything at once**, with no motion and no stagger, only with opacity:

```css
@media (prefers-reduced-motion: reduce) {
  [data-reveal][data-revealed] .line {
    transform: none;
    filter: none;
    transition: opacity var(--mov-duration-fast) var(--mov-ease-standard);
  }
  [data-reveal][data-revealed="false"] .line { transition: none; }
}
```

- With reduced motion, `data-revealed` is still applied, but the eye sees no displacement or cascade; the reading starts immediately.
