# Tabs and segmented control (sliding pill)

## When to use

When the same screen switches between small, sibling views — filters, periods, subsections of one panel — and the control is a segmented control where the active indicator (the pill) slides to the chosen tab. Use it when the switch is local and quick, and the person needs to see which of a few options is active. Do not use it for navigation between distinct screens (that is a route) or for more than a handful of options (it becomes a menu or a select). The pill only makes sense if the tabs are visible at the same time on one continuous track.

## Triggers (HTML and state)

The semantics are tabs, not loose buttons:

```html
<div role="tablist" aria-label="Período" class="segmentado">
  <span class="pill" aria-hidden="true"></span>
  <button type="button" role="tab" id="aba-dia" aria-selected="true" aria-controls="painel-dia" tabindex="0">Dia</button>
  <button type="button" role="tab" id="aba-semana" aria-selected="false" aria-controls="painel-semana" tabindex="-1">Semana</button>
  <button type="button" role="tab" id="aba-mes" aria-selected="false" aria-controls="painel-mes" tabindex="-1">Mês</button>
</div>
<section class="painel" role="tabpanel" id="painel-dia" aria-labelledby="aba-dia" tabindex="0">...</section>
<section class="painel" role="tabpanel" id="painel-semana" aria-labelledby="aba-semana" tabindex="0" hidden>...</section>
<section class="painel" role="tabpanel" id="painel-mes" aria-labelledby="aba-mes" tabindex="0" hidden>...</section>
```

- `role="tablist"`, `role="tab"`, `role="tabpanel"`; each tab has `aria-controls` for its panel, and the panel has `aria-labelledby` pointing to its tab.
- `aria-selected="true"` only on the active one; the rest `false`.
- Roving tabindex: the active tab is `tabindex="0"`, the others `tabindex="-1"`, so Tab enters the group only once.
- The pill is state decoration (`aria-hidden="true"`): what carries the state is `aria-selected`, never the pill's position.
- The active tab's panel starts visible and the others with `hidden`: without JS, the first tab is read normally. `data-entrando` (entering) is set only on a switch, by JS.
- The track is `position: relative` and isolates stacking; the pill sits behind the tab text, positioned by measuring the active tab, not by a fixed width in CSS.

## How (with the tokens)

The pill measures the active tab at runtime and slides to it:

```css
.segmentado { position: relative; isolation: isolate; display: flex; gap: var(--mov-distancia-curta); }
.segmentado [role="tab"] { border: 0; background: none; color: inherit; }
.segmentado [role="tab"][aria-selected="true"] { color: var(--cor-sobre-acento); }
.pill {
  position: absolute;
  z-index: -1;
  inset-block: 0;
  left: 0;
  width: var(--pill-largura, 0);
  border-radius: 6px;
  background: var(--cor-acento);
  transform: translateX(var(--pill-x, 0));
}
.segmentado[data-medido] .pill {
  transition: transform var(--mov-duracao-base) var(--mov-ease-suave),
              width var(--mov-duracao-base) var(--mov-ease-suave);
}
```

- Measure the active tab's `offsetLeft` and `offsetWidth` and store them in `--pill-x` and `--pill-largura`. The first measurement goes in without a transition (`data-medido` is set only after it); measure again when the track changes size:

```js
function moverPill(trilho) {
  const ativa = trilho.querySelector('[aria-selected="true"]');
  trilho.style.setProperty('--pill-x', `${ativa.offsetLeft}px`);
  trilho.style.setProperty('--pill-largura', `${ativa.offsetWidth}px`);
  void trilho.offsetWidth; // apply the measurement before enabling the transition
  trilho.dataset.medido = 'true';
}
```

- Movement on the x axis with `--mov-ease-suave` and `--mov-duracao-base`: it slides, it does not pulse.
- The pill's width follows the tab's text when tabs have different widths; animating `width` from the measurement is acceptable here because it is the small, isolated piece. Avoid animating the width of the panel's content.
- The panel switch enters with a short fade, without dragging the layout:

```css
.painel[hidden] { display: none; }
.painel[data-entrando] {
  animation: painel-entra var(--mov-duracao-rapida) var(--mov-ease-padrao);
}
@keyframes painel-entra {
  from { opacity: 0; }
  to   { opacity: 1; }
}
```

- For tabs of equal width, prefer a pure `transform: translateX` over animating `width`; the pill keeps its width and only travels.
- `data-entrando` goes on the panel that appears; since `hidden` removes it from rendering, the fade restarts on its own with each switch.
- Focus never leaves the track on a switch: the pill moves, focus goes to the new tab.

## Don't

- A pill that jumps instantly from one tab to another: it loses the continuity that justifies the component; the slide is short and smooth.
- A fixed-width pill that ignores the tab's text: it covers or leaves gaps, and misrepresents the selection.
- Rely on hover to show the active tab: it needs focus and keyboard; hover is decoration, `aria-selected` is the state.
- Animate the whole panel (sliding sideways, scaling) on every switch: too much content in motion; the panel enters with a short opacity change, nothing more.
- Reparent or recreate the tabs on every click, losing focus; only change state and measurement.
- Use clickable `div`/`span` without a `role` and without keyboard support in place of `button role="tab"`.

## Accessibility

- Keyboard: Left/Right arrows move the selection between tabs (with wrapping), Home/End go to the first and last; activation can follow focus or wait for Enter/Space — pick one and be consistent.
- `aria-selected` and the visible focus must always agree with the pill; the focus ring must not be clipped: no `overflow: hidden` on the track.
- Each panel points back to its tab through `aria-labelledby`; the panel gets `tabindex="0"` when it has no focusable content of its own, so Tab reaches the content.
- With `prefers-reduced-motion: reduce`, the pill switches without sliding and the panel switches instantly:

```css
@media (prefers-reduced-motion: reduce) {
  .segmentado[data-medido] .pill { transition: none; }
  .painel[data-entrando] { animation: none; }
}
```

- Contrast of the pill against the track and of the active tab's text against the pill: the selection must be legible, not merely perceptible through motion.
