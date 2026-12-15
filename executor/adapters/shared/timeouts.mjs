// Prazos padrão de uma chamada de IA. Leitura (explorar, revisar) é rápida: um agente travado ali não pode segurar a entrega.
// Escrita pode levar mais, porque uma parte que escreve tela ou caso de uso passa fácil de 10 minutos.
export const READ_TIMEOUT_MS = 300_000;
export const WRITE_TIMEOUT_MS = 900_000;
