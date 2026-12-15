const ZOOM_MIN = 0.4;
const ZOOM_MAX = 1.5;
const ZOOM_FIT_MAX = 1;
const MARGIN = 48;
const GRID_STEP = 24;
const DRAG_THRESHOLD = 5;

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function createCamera({ quadro, palco, aoRedimensionar = null }) {
  let x = 0;
  let y = 0;
  let scale = 1;
  let pointerId = null;
  let dragging = false;
  let startX = 0;
  let startY = 0;
  let originX = 0;
  let originY = 0;
  let suppressClick = false;
  const initialRect = quadro.getBoundingClientRect();
  let lastWidth = initialRect.width;
  let lastHeight = initialRect.height;
  let rafResize = 0;

  function apply() {
    palco.style.transform = `translate(${x}px, ${y}px) scale(${scale})`;
    const step = GRID_STEP * scale;
    quadro.style.backgroundSize = `${step}px ${step}px`;
    quadro.style.backgroundPosition = `${x}px ${y}px`;
  }

  function onPointerDown(event) {
    if (event.button !== 0) return;
    if (event.target.closest("[data-sem-pan], .estado-tela, .aviso-erro")) return;

    pointerId = event.pointerId;
    startX = event.clientX;
    startY = event.clientY;
    originX = x;
    originY = y;
    dragging = false;
    suppressClick = false;

    if (!event.target.closest("button")) {
      dragging = true;
      quadro.setPointerCapture(pointerId);
      quadro.classList.add("arrastando");
    }
  }

  function onPointerMove(event) {
    if (pointerId !== event.pointerId) return;
    const dx = event.clientX - startX;
    const dy = event.clientY - startY;

    if (!dragging) {
      if (Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
      dragging = true;
      suppressClick = true;
      quadro.setPointerCapture(pointerId);
      quadro.classList.add("arrastando");
    }

    x = originX + dx;
    y = originY + dy;
    apply();
  }

  function endDrag(event) {
    if (pointerId !== event.pointerId) return;
    if (quadro.hasPointerCapture(pointerId)) {
      quadro.releasePointerCapture(pointerId);
    }
    pointerId = null;
    dragging = false;
    quadro.classList.remove("arrastando");
    if (suppressClick) {
      setTimeout(() => { suppressClick = false; }, 0);
    }
  }

  function onCaptureClick(event) {
    if (!suppressClick) return;
    event.preventDefault();
    event.stopPropagation();
    suppressClick = false;
  }

  function onWheel(event) {
    if (event.target.closest("[data-sem-pan], .estado-tela")) return;
    event.preventDefault();

    const rect = quadro.getBoundingClientRect();
    const cx = event.clientX - rect.left;
    const cy = event.clientY - rect.top;
    const delta = event.deltaMode === 1 ? event.deltaY * 16 : event.deltaY;
    const newScale = clamp(scale * Math.exp(-delta * 0.0016), ZOOM_MIN, ZOOM_MAX);
    if (newScale === scale) return;

    const wx = (cx - x) / scale;
    const wy = (cy - y) / scale;
    scale = newScale;
    x = cx - wx * scale;
    y = cy - wy * scale;
    apply();
  }

  function onQuadroResize() {
    if (!aoRedimensionar || rafResize) return;
    rafResize = requestAnimationFrame(() => {
      rafResize = 0;
      const rect = quadro.getBoundingClientRect();
      if (rect.width <= 0 && rect.height <= 0) return;
      if (rect.width === lastWidth && rect.height === lastHeight) return;
      const hadSize = lastWidth > 0 || lastHeight > 0;
      lastWidth = rect.width;
      lastHeight = rect.height;
      if (hadSize) aoRedimensionar();
    });
  }

  quadro.addEventListener("pointerdown", onPointerDown);
  quadro.addEventListener("pointermove", onPointerMove);
  quadro.addEventListener("pointerup", endDrag);
  quadro.addEventListener("pointercancel", endDrag);
  quadro.addEventListener("click", onCaptureClick, true);
  quadro.addEventListener("wheel", onWheel, { passive: false });

  if (aoRedimensionar) {
    if (typeof ResizeObserver === "function") {
      new ResizeObserver(onQuadroResize).observe(quadro);
    } else {
      window.addEventListener("resize", onQuadroResize);
    }
  }

  apply();

  return {
    obterLarguraUtil() {
      const width = quadro.getBoundingClientRect().width || window.innerWidth;
      return Math.max(1, width - MARGIN * 2);
    },
    ajustar(box, rightOffset = 0) {
      if (!box) return;
      const rect = quadro.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const usableWidth = Math.max(120, rect.width - rightOffset);
      const usableHeight = rect.height;
      const availX = Math.max(80, usableWidth - MARGIN * 2);
      const availY = Math.max(80, usableHeight - MARGIN * 2);

      scale = clamp(
        Math.min(availX / box.largura, availY / box.altura, ZOOM_FIT_MAX),
        ZOOM_MIN,
        ZOOM_FIT_MAX,
      );
      const scaledWidth = box.largura * scale;
      const scaledHeight = box.altura * scale;
      x = scaledWidth <= usableWidth
        ? Math.round((usableWidth - scaledWidth) / 2)
        : MARGIN;
      y = scaledHeight <= usableHeight
        ? Math.round((usableHeight - scaledHeight) / 2)
        : MARGIN;
      apply();
    },
  };
}
