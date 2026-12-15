# Toggle: switch

## When to use

For an on/off state that persists: a setting, a preference, an option that stays in effect after the click. It is a control, not a momentary action, so the thumb stays in its new position. Do not use a switch to trigger a single action ("send", "sync now"); that is a button. If the change only takes effect after a separate "Save", make that explicit in the label or on the screen.

## Triggers (HTML and state)

The control is a `<button>` with `role="switch"` and `aria-checked="true|false"`, tied to its label by `aria-labelledby` or wrapped in a `<label>`. Space and Enter toggle; the state lives only in `aria-checked`, the source of truth for screen readers and CSS. The thumb is an inner positioned element; the track is the button's background.

```html
<label class="line">
  <span id="theme-label">Dark mode</span>
  <button type="button" role="switch" aria-checked="false" aria-labelledby="theme-label" class="key">
    <span class="thumb" aria-hidden="true"></span>
  </button>
</label>
```

## How (with the tokens)

The thumb travels with `transform: translateX(...)` — never with `left` — in `--mov-duration-fast` and `--mov-ease-spring`, and the track color follows over the same time and curve, so the two move together. In a sober product, swap the spring for `--mov-ease-standard` and the motion becomes pure displacement, with no overshoot. The spring works in both directions because the thumb is an object that goes and comes back, not a surface that closes. Overshoot, when used, is discreet: enough for the thumb to feel physical, not to wobble. The `translateX` distance is the track width minus the thumb minus the gaps, calculated once and stored.

```css
.key {
  position: relative;
  width: 44px; height: 24px;
  padding: 2px;
  border: none; border-radius: 999px;
  background: var(--color-track-off);
  transition: background-color var(--mov-duration-fast) var(--mov-ease-spring);
  cursor: pointer;
}
.key[aria-checked="true"] { background: var(--color-track-on); }

.thumb {
  display: block;
  width: 20px; height: 20px;
  border-radius: 50%;
  background: var(--color-thumb);
  transform: translateX(0);
  transition: transform var(--mov-duration-fast) var(--mov-ease-spring);
}
.key[aria-checked="true"] .thumb { transform: translateX(20px); }
```

## Don't

- Animate `left`, `margin` or the thumb's width; that causes reflow and stutters in long lists. Use `transform`.
- Exaggerated overshoot that makes the control look like a toy; a subtle spring or none.
- Communicate the state by color alone; the thumb must change sides, for people who cannot tell the colors apart.
- Change the label text on every click ("Enable"/"Disable") altering the control's width and pushing the layout; the label describes the option, the state lives on the switch.
- Make the switch look like a momentary action button; a thumb that returns by itself confuses what is state.

## Accessibility

`role="switch"` with a correct `aria-checked` is what makes the state readable; without it, the screen reader does not know whether it is on. Keyboard-operable (Tab reaches it, Space/Enter toggle) with visible focus, never removing the outline without a substitute. Ensure the thumb's contrast against the track, and the track's against the background, in both states. Under `prefers-reduced-motion: reduce`, keep the essential displacement, short, so the thumb still changes sides, and remove the spring: `--mov-ease-exit`, no overshoot.

```css
@media (prefers-reduced-motion: reduce) {
  .key { transition: background-color var(--mov-duration-micro) var(--mov-ease-exit); }
  .thumb { transition: transform var(--mov-duration-micro) var(--mov-ease-exit); }
}
```
