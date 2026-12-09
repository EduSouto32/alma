// Prepara uma máquina para seguir a alma. Roda uma vez por máquina (e de novo quando quiser; não estraga nada):
//
//   node instalar.mjs                          instala tudo
//   node instalar.mjs --projetos C:\Projetos   e liga o kernel do HM Orbit em todo projeto abaixo dessa pasta
//   node instalar.mjs --sem-orbit              sem o HM Orbit
//
// O que já existia no lugar não é apagado: vai para <nome>.antes-da-alma-<data>-<hora>. Depois disso, a
// sincronização roda sozinha a cada sessão do Claude.
import { lerArgumentos } from "./padroes/argumentosDaInstalacao.mjs";
import { locaisDaMaquina } from "./padroes/destinos.mjs";
import { instalar } from "./padroes/instalacao.mjs";
import { instalarOrbit } from "./padroes/instalarOrbit.mjs";

try {
  const locais = locaisDaMaquina();
  const { feito, sincronizacao } = instalar(locais, { ...lerArgumentos(process.argv.slice(2)), instalarOrbit });
  console.log(feito.length > 0 ? `\nAlma instalada a partir de ${locais.alma}:\n- ${feito.join("\n- ")}` : `\nA alma já estava instalada a partir de ${locais.alma}.`);
  if (sincronizacao.recusa) console.log(`\nPadrões: ${sincronizacao.recusa}`);
  else if (sincronizacao.avisos.length > 0) console.log(`\nPadrões sincronizados:\n- ${sincronizacao.avisos.join("\n- ")}`);
} catch (erro) {
  console.error(`\nA instalação parou: ${erro.message}`);
  process.exitCode = 1;
}
