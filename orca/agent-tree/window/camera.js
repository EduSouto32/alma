const ZOOM_MIN = 0.4;
const ZOOM_MAX = 1.5;
const ZOOM_AJUSTAR_MAX = 1;
const MARGEM = 48;
const PASSO_GRADE = 24;
const LIMIAR_ARRASTO = 5;

function limitar(valor, min, max) {
  return Math.min(max, Math.max(min, valor));
}

export function createCamera({ quadro, palco, aoRedimensionar = null }) {
  let x = 0;
  let y = 0;
  let escala = 1;
  let ponteiroId = null;
  let arrastando = false;
  let inicioX = 0;
  let inicioY = 0;
  let origemX = 0;
  let origemY = 0;
  let suprimirClique = false;
  const rectInicial = quadro.getBoundingClientRect();
  let ultimaLargura = rectInicial.width;
  let ultimaAltura = rectInicial.height;
  let rafResize = 0;

  function aplicar() {
    palco.style.transform = `translate(${x}px, ${y}px) scale(${escala})`;
    const passo = PASSO_GRADE * escala;
    quadro.style.backgroundSize = `${passo}px ${passo}px`;
    quadro.style.backgroundPosition = `${x}px ${y}px`;
  }

  function aoPressionar(evento) {
    if (evento.button !== 0) return;
    if (evento.target.closest("[data-sem-pan], .estado-tela, .aviso-erro")) return;

    ponteiroId = evento.pointerId;
    inicioX = evento.clientX;
    inicioY = evento.clientY;
    origemX = x;
    origemY = y;
    arrastando = false;
    suprimirClique = false;

    if (!evento.target.closest("button")) {
      arrastando = true;
      quadro.setPointerCapture(ponteiroId);
      quadro.classList.add("arrastando");
    }
  }

  function aoMover(evento) {
    if (ponteiroId !== evento.pointerId) return;
    const dx = evento.clientX - inicioX;
    const dy = evento.clientY - inicioY;

    if (!arrastando) {
      if (Math.hypot(dx, dy) < LIMIAR_ARRASTO) return;
      arrastando = true;
      suprimirClique = true;
      quadro.setPointerCapture(ponteiroId);
      quadro.classList.add("arrastando");
    }

    x = origemX + dx;
    y = origemY + dy;
    aplicar();
  }

  function encerrarArrasto(evento) {
    if (ponteiroId !== evento.pointerId) return;
    if (quadro.hasPointerCapture(ponteiroId)) {
      quadro.releasePointerCapture(ponteiroId);
    }
    ponteiroId = null;
    arrastando = false;
    quadro.classList.remove("arrastando");
    if (suprimirClique) {
      setTimeout(() => { suprimirClique = false; }, 0);
    }
  }

  function aoClicarCaptura(evento) {
    if (!suprimirClique) return;
    evento.preventDefault();
    evento.stopPropagation();
    suprimirClique = false;
  }

  function aoRolar(evento) {
    if (evento.target.closest("[data-sem-pan], .estado-tela")) return;
    evento.preventDefault();

    const rect = quadro.getBoundingClientRect();
    const cx = evento.clientX - rect.left;
    const cy = evento.clientY - rect.top;
    const delta = evento.deltaMode === 1 ? evento.deltaY * 16 : evento.deltaY;
    const novaEscala = limitar(escala * Math.exp(-delta * 0.0016), ZOOM_MIN, ZOOM_MAX);
    if (novaEscala === escala) return;

    const wx = (cx - x) / escala;
    const wy = (cy - y) / escala;
    escala = novaEscala;
    x = cx - wx * escala;
    y = cy - wy * escala;
    aplicar();
  }

  function aoRedimensionarQuadro() {
    if (!aoRedimensionar || rafResize) return;
    rafResize = requestAnimationFrame(() => {
      rafResize = 0;
      const rect = quadro.getBoundingClientRect();
      if (rect.width <= 0 && rect.height <= 0) return;
      if (rect.width === ultimaLargura && rect.height === ultimaAltura) return;
      const tinhaTamanho = ultimaLargura > 0 || ultimaAltura > 0;
      ultimaLargura = rect.width;
      ultimaAltura = rect.height;
      if (tinhaTamanho) aoRedimensionar();
    });
  }

  quadro.addEventListener("pointerdown", aoPressionar);
  quadro.addEventListener("pointermove", aoMover);
  quadro.addEventListener("pointerup", encerrarArrasto);
  quadro.addEventListener("pointercancel", encerrarArrasto);
  quadro.addEventListener("click", aoClicarCaptura, true);
  quadro.addEventListener("wheel", aoRolar, { passive: false });

  if (aoRedimensionar) {
    if (typeof ResizeObserver === "function") {
      new ResizeObserver(aoRedimensionarQuadro).observe(quadro);
    } else {
      window.addEventListener("resize", aoRedimensionarQuadro);
    }
  }

  aplicar();

  return {
    obterLarguraUtil() {
      const largura = quadro.getBoundingClientRect().width || window.innerWidth;
      return Math.max(1, largura - MARGEM * 2);
    },
    ajustar(caixa, deslocamentoDireita = 0) {
      if (!caixa) return;
      const rect = quadro.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const larguraUtil = Math.max(120, rect.width - deslocamentoDireita);
      const alturaUtil = rect.height;
      const dispX = Math.max(80, larguraUtil - MARGEM * 2);
      const dispY = Math.max(80, alturaUtil - MARGEM * 2);

      escala = limitar(
        Math.min(dispX / caixa.largura, dispY / caixa.altura, ZOOM_AJUSTAR_MAX),
        ZOOM_MIN,
        ZOOM_AJUSTAR_MAX,
      );
      const larguraEscalada = caixa.largura * escala;
      const alturaEscalada = caixa.altura * escala;
      x = larguraEscalada <= larguraUtil
        ? Math.round((larguraUtil - larguraEscalada) / 2)
        : MARGEM;
      y = alturaEscalada <= alturaUtil
        ? Math.round((alturaUtil - alturaEscalada) / 2)
        : MARGEM;
      aplicar();
    },
  };
}
