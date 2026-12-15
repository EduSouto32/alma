// A mensagem do commit que junta uma parte na integração. Mora aqui porque quem junta e quem reconcilia a retomada
// (que procura esse commit para saber se a junção aconteceu) têm de concordar nela.

/** @param {string} idDaParte */
export const mensagemDaJuncaoDaParte = (idDaParte) => `junta a parte ${idDaParte}`;
