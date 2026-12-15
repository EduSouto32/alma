---
name: animate-screen
description: Defines how a UI interaction moves (menu opening, modal, drawer, notification/toast, loading skeleton, tab switch, drag gesture, page transition) and when not to animate. Use when implementing a component transition, opening or closing a surface, or changing a visual state. To audit existing motion, use review-motion.
---

# Animate a screen

The playbook for animating ONE interaction. Code structure comes from `frontend-feature`, the design from `design-screen`, the screen review from `review-screen`, and the audit of existing motion from `review-motion`.

## 1. Motion with a function

Every animation answers a question: what does it communicate? Where it came from, where it went, what changed, what is loading. Motion without a function stays out.

The same surface behaves the same way across the product. Do not animate two unrelated elements at the same time: they compete for attention and neither wins. Elements with the same spatial relationship move together (§5).

## 2. Motion token scale

The values are **examples**. If the project already has motion tokens, those apply; reuse them, do not duplicate.

| name | value | use |
|---|---|---|
| `--mov-duracao-micro` | 80ms | intent delay (tooltip), uncheck, fade under reduced motion |
| `--mov-duracao-rapida` | 150ms | closing menu/modal/notification, hover, text/icon swap, tooltip appearing |
| `--mov-duracao-base` | 250ms | opening menu/modal, closing drawer, tabs, accordion, page transition, text reveal |
| `--mov-duracao-lenta` | 400ms | opening drawer, notification entering, revealing skeleton content |
| `--mov-duracao-enfase` | 500ms | emphasis moment (success, badge, event number) |
| `--mov-stagger` | 40ms | per-item delay in a cascade |
| `--mov-ease-suave` | cubic-bezier(0.22, 1, 0.36, 1) | opening surfaces, drawer in both directions, slide, hover |
| `--mov-ease-padrao` | ease-in-out | closing menu/modal, icon/text swap, reveal |
| `--mov-ease-saida` | ease-out | tooltip |
| `--mov-ease-mola` | cubic-bezier(0.34, 1.36, 0.64, 1) | landing with overshoot: badge, event number, toggle thumb |
| `--mov-distancia-curta` | 4px | text, digit, tooltip, badge, shake |
| `--mov-distancia-base` | 8px | event number, notification exit |
| `--mov-distancia-media` | 12px | page transition, notification entry, text reveal |
| `--mov-escala-abertura` | 0.96 | initial scale of menu, modal and result block |
| `--mov-blur` | 2px | swap blur (text, icon, skeleton, notification) |

The references also use the colors below, only so the snippet works on its own: replace them with the project's. The full block, with the helper class the skeleton and number use:

```css
:root {
  --mov-duracao-micro: 80ms;
  --mov-duracao-rapida: 150ms;
  --mov-duracao-base: 250ms;
  --mov-duracao-lenta: 400ms;
  --mov-duracao-enfase: 500ms;
  --mov-stagger: 40ms;
  --mov-ease-suave: cubic-bezier(0.22, 1, 0.36, 1);
  --mov-ease-padrao: ease-in-out;
  --mov-ease-saida: ease-out;
  --mov-ease-mola: cubic-bezier(0.34, 1.36, 0.64, 1);
  --mov-distancia-curta: 4px;
  --mov-distancia-base: 8px;
  --mov-distancia-media: 12px;
  --mov-escala-abertura: 0.96;
  --mov-blur: 2px;

  --cor-superficie: #1c1c1f;
  --cor-fundo-escurecido: rgb(0 0 0 / 0.6);
  --cor-esqueleto: #3a3a40;
  --cor-borda: #85858f;
  --cor-acento: #8ab4ff;
  --cor-sobre-acento: #0b1220;
  --cor-erro: #ff7b7f;
  --cor-trilho-desligado: #6b6b76;
  --cor-trilho-ligado: #2f6fe0;
  --cor-polegar: #ffffff;
}

.so-leitor {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}
```

## 3. Timing rules

The right value is not the one nearest a number; it is the one that fits **what the motion does**.

- **Open slowly, close fast.** Opening explains; closing clears the way. Menu and modal: `--mov-duracao-base` and `--mov-duracao-rapida`. Drawer: `--mov-duracao-lenta` and `--mov-duracao-base`. Notification: `--mov-duracao-lenta` and `--mov-duracao-rapida`.
- **Symmetric motions stay symmetric.** A reversible motion uses the same duration and curve in both directions: page transition, tabs and accordion in `--mov-duracao-base`; icon swap, text swap and toggle in `--mov-duracao-rapida`.
- **Overshoot only on landing.** `--mov-ease-mola` is for what arrives and settles: badge, event number, toggle thumb. Never when closing or disappearing: it wobbles and looks like a toy.
- **Hover: direct in, soft out.** Enter in `--mov-duracao-rapida`; leave in `--mov-duracao-base`, so it settles instead of cutting. Both directions use `--mov-ease-suave`, never a spring. The duration that applies is the one of the arriving state:

```css
.cartao { transition: background-color var(--mov-duracao-base) var(--mov-ease-suave); }
.cartao:hover { background-color: var(--cor-superficie); transition-duration: var(--mov-duracao-rapida); }
```

- **Contained stagger.** `--mov-stagger` per item, with the total (delay × items) under ~300ms, or the last one looks late. In long lists, limit how many items stagger.
- **Delay only with a reason.** Filter an accidental trigger (`--mov-duracao-micro` on tooltip) or chain two moments. If it feels slow, shorten the duration. Never delay closing or the hover exit.
- **Distance follows frequency.** The more often a motion happens, the shorter its distance. Above ~40px, only drawers and panels.

## 4. Springs, gestures and interruption

What the person grabs, drags or flicks (drawer, sheet, pull to refresh, swipe) behaves like physics: it has inertia, can be interrupted, and responds to finger speed. Here, fixed duration and curve give way to a real spring, in JS.

- **While dragging, 1:1.** `transform` equal to the pointer delta, with `transition: none`: easing during the drag makes the screen feel like it resists.
- **On release, decide by speed and distance.** A flick decides, in the direction it went; without a flick, the distance already travelled decides.
- **The spring starts from the current value and velocity.** Use the spring from the project's animation library, with *response* (time to settle) of about 0.32s and *damping* 1, no bounce; below 1 only when there was a flick. `--mov-ease-mola` and `linear()` only approximate a spring: interrupted, they restart at zero velocity.
- **Interruptible.** Touched mid-flight, the surface follows the finger again from where it is. A CSS transition already starts from the computed value; in JS, read `getComputedStyle` before cancelling the animation.
- **With a non-drag alternative.** Every gesture has a button or key that does the same (WCAG 2.5.7).

```js
const VELOCIDADE_DE_ARREMESSO = 0.5; // px/ms
const PROGRESSO_QUE_CONCLUI = 0.35;  // fraction of the total distance

/** velocity > 0 goes toward completing; < 0, toward reverting. */
function concluiGesto({ velocidade, progresso }) {
  if (Math.abs(velocidade) >= VELOCIDADE_DE_ARREMESSO) return velocidade > 0;
  return progresso >= PROGRESSO_QUE_CONCLUI;
}
```

## 5. Choreography

The direction of motion tells where something came from and where it went. Three relationships:

- **Shared axis.** Sibling states enter and leave along the same axis, from opposite sides, with a short distance: X for lateral siblings and steps, Y for vertical flow, Z (small scale and fade) for summary → detail. This is the page-transition model.
- **Element that becomes the surface.** The row or card grows and becomes the detail. Use the View Transitions API, with the same `view-transition-name` in both states, or FLIP. Without a shared element, this is not the case.
- **Fade.** States with no spatial relationship only change opacity. Sliding unrelated content lies about direction.

**FLIP** moves an element between two places in the layout (reordering a list, grid → list) without animating `width`, `height`, `top` or `left`, which reflow the page: measure the old position, apply the new layout, measure again, put the element back at the old place with `transform`, and transition `transform` to zero.

**Intensity per surface.** Frequent use is productive: `--mov-duracao-rapida` or `--mov-duracao-base`, with no overshoot or cascade. A rare moment (success, first time) can be expressive: `--mov-duracao-enfase`, cascade. If everything is emphasis, nothing is.

## 6. Motion accessibility

- **`prefers-reduced-motion: reduce` replaces the motion, it does not just speed it up.** Slide, scale, blur and spring become a short fade (up to `--mov-duracao-rapida`) or an instant swap. A displacement that is the state itself, like the toggle thumb, stays, short and without a spring. Apply this in JS too (`matchMedia`).
- **The reduced-motion rule must win.** `@media` adds no specificity: its selector repeats the state attribute it overrides (`.x[data-estado]`, not `.x`). Check with the preference on, in each state.
- **Anything that moves on its own for more than 5s** (carousel, marquee, feed) has a visible pause control, even for people who did not ask for less motion (WCAG 2.2.2).
- **Motion never carries information alone.** Pair it with focus, text or `aria-live`.
- **Never block input.** The new surface accepts focus and clicks as soon as it appears, not on the last frame. Only exception: a click on the region captured by a View Transition, which the browser holds until the end (reference 17).
- **No flashing:** nothing above 3 flashes per second (WCAG 2.3.1).

## 7. Which transition to use

| element/verb | reference | file |
|---|---|---|
| trigger + surface that grows from it | dropdown menu | references/01-dropdown-menu.md |
| centered surface, no anchor | modal | references/02-modal.md |
| surface that slides from an edge | drawer | references/03-drawer.md |
| temporary notice that enters and leaves by itself | notification (toast) | references/04-notification.md |
| content loading | skeleton | references/05-skeleton.md |
| tab/segment switch | tabs | references/06-tabs.md |
| completed action (paid, sent, saved) | success | references/07-success.md |
| persistent on/off control | toggle | references/08-toggle.md |
| short label for a control without text | tooltip | references/09-tooltip.md |
| section that opens/closes in place | accordion | references/10-accordion.md |
| numeric value that updates | number | references/11-number.md |
| counter/indicator over an icon | notification badge | references/12-notification-badge.md |
| multiple selection that can be checked | checkbox | references/13-checkbox.md |
| same slot swaps its icon | icon swap | references/14-icon-swap.md |
| a control's text changes in place | text swap | references/15-text-swap.md |
| invalid field on blur or submit | field error | references/16-field-error.md |
| list ↔ detail, step 1 ↔ 2 | page transition | references/17-page-transition.md |
| text block enters in a cascade | text reveal | references/18-reveal-text.md |

Each reference covers when to use it, triggers, how (with the tokens), what not to do, and accessibility. Open only the one the case needs. A transition not listed here is added as a new file in `references/`, in the same format.

## 8. Output format

1. Install the tokens once in the project's global styles, or reuse the ones that already exist.
2. Apply the transition with the `data-*`/`aria-*` triggers from the reference, without inventing another convention.
3. Set the initial state before animating, so there is no layout jump and no animation on first render.
4. Always include the reduced-motion block (§6).
5. In JS, follow `transitionend`/`animationend`, or read the duration from the token with `getComputedStyle`; never repeat the number.
6. Keep the diff small; do not rename existing variables.

## 9. When NOT to animate

- A click response that must be instant.
- Data that updates more than once per second.
- First render.
- Anything purely decorative.

## 10. Done when

The motion has a function, follows the timing rules, uses the tokens, causes no layout jump, is interruptible when it is a gesture, and was seen running: open, close, the error state, keyboard only, and with `prefers-reduced-motion` on.
