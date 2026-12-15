# Page transition (sibling screens)

## When to use

For navigation between two **sibling and related** screens, where the direction of the motion communicates the flow: list → detail, step 1 → step 2, category → subcategory. The question the animation answers is "where did I come from and where did I go within the same journey". It is not for every navigation: switching between unrelated areas (account → reports), a first entry, or any click that must be instant. If the person cannot tell which screen came before, the transition lies and becomes decoration. One transition per pair of related screens, not a global route effect.

## Triggers (HTML and state)

The direction of motion, derived from the history and not from taste, lives on `<html>`: the View Transition pseudo-elements originate from it, so the same attribute drives the API and the fallback.

```html
<html data-direcao="frente">
  ...
  <main id="conteudo">...</main>
```

- `data-direcao="frente"` (forward) when the user advances in the flow (list → detail, step → step); `data-direcao="volta"` (back) when they go back (back button, breadcrumb, back gesture).
- The direction is **state**, not a loose class: compute it by comparing the depth/position of the new route with the current one before rendering. Deeper route = forward; shallower = back; same depth = `data-direcao="nenhuma"` (none), a cross-fade only.
- If the framework has the **View Transitions API** (`document.startViewTransition`), use it: it preserves the snapshot of both screens and you only define the animations through `::view-transition-old`/`::view-transition-new`. `#conteudo` needs a `view-transition-name`, otherwise the whole page becomes a single snapshot. Without support, `data-entrando` (entering) on `#conteudo` animates the new screen.
- The attribute must be removed and set back for the animation to restart; without that, the second navigation in the same direction does not move:

```js
function trocarTela(direcao, renderizar) {
  document.documentElement.dataset.direcao = direcao; // frente | volta | nenhuma
  if (document.startViewTransition) return document.startViewTransition(renderizar).updateCallbackDone;
  renderizar();
  const conteudo = document.getElementById('conteudo');
  conteudo.removeAttribute('data-entrando');
  void conteudo.offsetWidth;
  conteudo.setAttribute('data-entrando', '');
}
```

- The fixed container (header, persistent navigation) stays **outside** `#conteudo`; only the region that swaps animates.

## How (with the tokens)

A **short** lateral slide with a fade: the new screen enters from the side consistent with the direction, the old one leaves to the opposite side, both on the same axis and at a small distance.

```css
html { --sentido: 1; }
html[data-direcao="volta"] { --sentido: -1; }
html[data-direcao="nenhuma"] { --sentido: 0; }

:root { view-transition-name: none; } /* only #conteudo is captured */
#conteudo { view-transition-name: conteudo; }

/* Fallback, when there are no View Transitions */
#conteudo[data-entrando] {
  animation: tela-entra var(--mov-duracao-base) var(--mov-ease-suave);
}

@keyframes tela-entra {
  from { opacity: 0; transform: translateX(calc(var(--mov-distancia-media) * var(--sentido))); }
  to   { opacity: 1; transform: none; }
}
@keyframes tela-sai {
  from { opacity: 1; transform: none; }
  to   { opacity: 0; transform: translateX(calc(var(--mov-distancia-media) * var(--sentido) * -1)); }
}
```

- `--mov-ease-suave` and `--mov-duracao-base`: the screen settles, it does not bounce. No `--mov-duracao-lenta` here — it delays reading the new content.
- `--mov-distancia-media` is the ceiling of the displacement; sliding a whole screen across the viewport width looks like a carousel and tires people. The x axis is enough to convey direction.
- `--sentido` inverts the axis on going back and zeroes the slide when there is no direction: both animations serve all three cases.
- With View Transitions, the pseudo-elements use the same animations. The group does not animate, so the snapshot does not stretch between screens of different heights, and the pointer passes through the transition layer. With the root outside the capture, the header and navigation stay still and clickable:

```css
::view-transition { pointer-events: none; }
::view-transition-group(conteudo) { animation: none; }
::view-transition-old(conteudo) { animation: tela-sai var(--mov-duracao-base) var(--mov-ease-suave) both; }
::view-transition-new(conteudo) { animation: tela-entra var(--mov-duracao-base) var(--mov-ease-suave) both; }
```

- While the API animates, the new screen already accepts focus and keyboard, but not clicks: the browser does not deliver the pointer to a captured element. It lasts 250ms; if an immediate click matters there, use only the fallback.
- If the slide does not fit (wide screens side by side, content with no directional relation), use `data-direcao="nenhuma"`.
- The old and new screens never animate **over** the fixed content: the header and navigation stay still; that is why the root has `view-transition-name: none` and only `#conteudo` has a name.

## Don't

- Slide on **every** navigation: when everything moves, nothing communicates; the motion loses its value of signaling flow, and the product becomes slow and tiring.
- Animate without distinguishing forward and back: the same direction for both breaks the mental model of the history — the user cannot tell whether they advanced or went back.
- Block interaction during the animation: focus and keyboard are valid as soon as the new screen appears, and there is no `pointer-events: none` on `#conteudo` nor any JS wait.
- Animate the whole screen with zoom, scale or rotation: it distorts the layout, loses hierarchy and causes motion sickness. Scale only a small surface (modal), never a page.
- Animate two independent screens at the same time, or animate the swap while the user is already interacting with the new one.

## Accessibility

- On a screen change, **move focus** to the main title (`h1`) or the first focusable element of the new screen, with `tabindex="-1"` on the title so it can receive focus. Focus must not stay on the link/button that disappeared.
- Announce the context change: an `aria-live="polite"` with the new screen's name, or let the `h1` receive focus — the screen reader reads the heading and confirms where it is.
- Manage the history properly (`pushState`/`popstate`); the animation direction is a consequence of the history, not a parameter invented in the screen. Browser back must match the back gesture.
- Under `prefers-reduced-motion: reduce`, the slide becomes a **quick cross-fade** — no `transform`, no displacement:

```css
@media (prefers-reduced-motion: reduce) {
  html[data-direcao] { --sentido: 0; }
  #conteudo[data-entrando],
  ::view-transition-old(conteudo),
  ::view-transition-new(conteudo) { animation-duration: var(--mov-duracao-rapida); }
}
```

- Focus and announcement happen **independently** of the motion: even without animation, the new screen receives focus and is announced.
