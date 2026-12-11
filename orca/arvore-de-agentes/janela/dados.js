export function criarFonteDeDados({ intervaloMs = 2000, aoReceber, aoErro }) {
  let temporizador = null;
  let controlador = null;

  function cancelarPendentes() {
    if (temporizador !== null) {
      clearTimeout(temporizador);
      temporizador = null;
    }
    if (controlador !== null) {
      controlador.abort();
      controlador = null;
    }
  }

  function agendarProxima() {
    temporizador = setTimeout(() => {
      temporizador = null;
      buscar();
    }, intervaloMs);
  }

  async function buscar() {
    const atual = new AbortController();
    controlador = atual;

    try {
      const resposta = await fetch("./dados", {
        cache: "no-store",
        signal: atual.signal,
      });

      if (!resposta.ok) {
        throw new Error(`Não foi possível carregar os dados (HTTP ${resposta.status}).`);
      }

      const corpo = await resposta.json();
      if (!corpo || !Array.isArray(corpo.sessoes)) {
        throw new Error("Resposta inválida do servidor local.");
      }

      if (controlador === atual) {
        aoReceber(corpo);
      }
    } catch (erro) {
      if (erro?.name === "AbortError") return;
      if (controlador === atual) {
        const mensagem = erro instanceof Error && erro.message
          ? erro.message
          : "Falha de conexão com o servidor local.";
        aoErro(mensagem);
      }
    } finally {
      if (controlador === atual) {
        controlador = null;
        agendarProxima();
      }
    }
  }

  function iniciarOuTentar() {
    cancelarPendentes();
    buscar();
  }

  return {
    iniciar: iniciarOuTentar,
    tentarDeNovo: iniciarOuTentar,
  };
}
