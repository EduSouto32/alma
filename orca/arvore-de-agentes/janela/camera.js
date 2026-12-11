const ZOOM_MIN = 0.4;
const ZOOM_MAX = 1.5;
const PASSO_GRADE = 24;
const LIMIAR_ARRASTO = 5;

function limitar(valor, min, max) {
  return Math.min(max, Math.max(min, valor));
}

export function criarCamera({ quadro, palco }) {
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

  quadro.addEventListener("pointerdown", aoPressionar);
  quadro.addEventListener("pointermove", aoMover);
  quadro.addEventListener("pointerup", encerrarArrasto);
  quadro.addEventListener("pointercancel", encerrarArrasto);
  quadro.addEventListener("click", aoClicarCaptura, true);
  quadro.addEventListener("wheel", aoRolar, { passive: false });

  aplicar();

  return {
    ajustar(caixa, deslocamentoDireita = 0) {
      if (!caixa) return;
      const rect = quadro.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const margem = 48;
      const larguraUtil = Math.max(120, rect.width - deslocamentoDireita);
      const alturaUtil = rect.height;
      const dispX = Math.max(80, larguraUtil - margem * 2);
      const dispY = Math.max(80, alturaUtil - margem * 2);

      escala = limitar(
        Math.min(dispX / caixa.largura, dispY / caixa.altura, 1),
        ZOOM_MIN,
        ZOOM_MAX,
      );
      x = Math.round((larguraUtil - caixa.largura * escala) / 2);
      y = Math.round((alturaUtil - caixa.altura * escala) / 2);
      aplicar();
    },
  };
}
