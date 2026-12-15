// Prazos padrão de uma chamada de IA. Leitura (explorar, revisar) é rápida: um agente travado ali não pode segurar a entrega.
// Escrita pode levar mais, porque uma parte que escreve tela ou caso de uso passa fácil de 10 minutos.
export const PRAZO_DE_LEITURA_EM_MS = 300_000;
export const PRAZO_DE_ESCRITA_EM_MS = 900_000;
