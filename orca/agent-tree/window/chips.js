import { sessionLabelParts } from "./format.js";

export function createChipBand(container, aoSelecionar) {
  const mapaBotoes = new Map();

  function criarChip(sessao) {
    const botao = document.createElement("button");
    botao.type = "button";
    botao.className = "chip-sessao";
    botao.dataset.sessaoId = sessao.id;

    const ponto = document.createElement("span");
    ponto.className = "ponto";
    ponto.setAttribute("aria-hidden", "true");

    const titulo = document.createElement("span");
    titulo.className = "chip-titulo";

    const projeto = document.createElement("span");
    projeto.className = "chip-projeto";

    const contagem = document.createElement("span");
    contagem.className = "chip-contagem";

    botao.append(ponto, titulo, projeto, contagem);
    botao.addEventListener("click", () => aoSelecionar(sessao.id));

    return { botao, ponto, titulo, projeto, contagem };
  }

  function atualizarChip(registro, sessao, ativa) {
    const trabalhando = sessao.estado === "trabalhando";
    const total = Array.isArray(sessao.agentes) ? sessao.agentes.length : 0;
    const { principal, secundario } = sessionLabelParts(sessao);
    const estadoTexto = trabalhando ? "trabalhando" : "parada";
    const rotuloCompleto = secundario ? `${principal} · ${secundario}` : principal;

    registro.botao.classList.toggle("chip-ativo", ativa);
    registro.botao.setAttribute("aria-pressed", String(ativa));
    registro.botao.title = `${rotuloCompleto} — ${estadoTexto} (${total})`;
    registro.ponto.classList.toggle("ponto-trabalhando", trabalhando);

    if (registro.titulo.textContent !== principal) {
      registro.titulo.textContent = principal;
    }
    registro.projeto.hidden = secundario === "";
    if (registro.projeto.textContent !== secundario) {
      registro.projeto.textContent = secundario;
    }
    const textoContagem = String(total);
    if (registro.contagem.textContent !== textoContagem) {
      registro.contagem.textContent = textoContagem;
    }
  }

  return {
    renderizar(sessoes, sessaoAtivaId) {
      const idsAtuais = new Set(sessoes.map((s) => s.id));
      for (const [id, registro] of mapaBotoes.entries()) {
        if (!idsAtuais.has(id)) {
          registro.botao.remove();
          mapaBotoes.delete(id);
        }
      }

      let cursor = container.firstElementChild;
      for (const sessao of sessoes) {
        let registro = mapaBotoes.get(sessao.id);
        if (!registro) {
          registro = criarChip(sessao);
          mapaBotoes.set(sessao.id, registro);
        }
        atualizarChip(registro, sessao, sessao.id === sessaoAtivaId);

        if (registro.botao !== cursor) {
          container.insertBefore(registro.botao, cursor);
        } else {
          cursor = cursor.nextElementSibling;
        }
      }
    },
    limpar() {
      mapaBotoes.clear();
      container.replaceChildren();
    },
  };
}
