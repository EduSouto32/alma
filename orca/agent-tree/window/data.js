export function createDataSource({ intervaloMs = 2000, aoReceber, aoErro }) {
  let timer = null;
  let controller = null;

  function cancelPending() {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
    if (controller !== null) {
      controller.abort();
      controller = null;
    }
  }

  function scheduleNext() {
    timer = setTimeout(() => {
      timer = null;
      fetchData();
    }, intervaloMs);
  }

  async function fetchData() {
    const current = new AbortController();
    controller = current;

    try {
      const response = await fetch("./dados", {
        cache: "no-store",
        signal: current.signal,
      });

      if (!response.ok) {
        throw new Error(`Could not load the data (HTTP ${response.status}).`);
      }

      const body = await response.json();
      if (!body || !Array.isArray(body.sessoes)) {
        throw new Error("Invalid response from the local server.");
      }

      if (controller === current) {
        aoReceber(body);
      }
    } catch (error) {
      if (error?.name === "AbortError") return;
      if (controller === current) {
        const message = error instanceof Error && error.message
          ? error.message
          : "Connection to the local server failed.";
        aoErro(message);
      }
    } finally {
      if (controller === current) {
        controller = null;
        scheduleNext();
      }
    }
  }

  function startOrRetry() {
    cancelPending();
    fetchData();
  }

  return {
    iniciar: startOrRetry,
    tentarDeNovo: startOrRetry,
  };
}
