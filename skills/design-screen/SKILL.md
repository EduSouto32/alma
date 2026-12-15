---
name: design-screen
description: Define a direção visual e constrói uma tela ou componente novo na barra de design do dono. Use antes de escrever o visual de uma tela nova, ao redesenhar uma existente, ou quando pedirem uma interface no nível das referências (Apple, Linear, Stripe, Vercel).
---

# Desenhar tela

A barra está no `CLAUDE.md` global, em "Padrão de design". Esta skill diz como chegar nela. A estrutura de pastas e a ordem de construção são da skill `frontend-feature`; a revisão, da `review-screen`.

## 1. Antes do código: a direção

Escreva em poucas linhas, e mostre ao dono quando a tela for nova ou de destaque:

- **O que é próprio:** a ideia, o dado ou a interação que faz a tela ser deste produto e não de qualquer outro.
- **Hierarquia:** a única coisa principal e o que recua.
- **Paleta, escala tipográfica e espaçamento,** saídos dos tokens do projeto. Valor sem token só quando não houver um, e aí ele vira token.
- **Movimento:** o que se mexe e por quê (ver `animate-screen`). Movimento sem função não entra.

Se o projeto já tem telas, abra a mais recente e bem resolvida e use como molde de linguagem visual: a tela nova é da mesma família.

## 2. Vícios a evitar

Saídas de sempre, que denunciam tela feita sem direção:

- Fundo creme ou bege como atalho para "elegante".
- Uma palavra do título em itálico ou em outra cor como destaque.
- Rótulos de seção numerados "01 / 02 / 03".
- Gradiente roxo ou violeta genérico; brilho, blur ou aurora de fundo sem função.
- Tudo em card com a mesma borda e sombra; card dentro de card.
- Grade de três cards iguais com ícone, título e uma frase.
- Ícone decorativo ao lado de todo título; emoji no lugar de ícone.
- Texto cinza-claro demais sobre fundo escuro.
- Raio, sombra e peso de fonte variando sem regra.
- Movimento sem função: animação que não comunica estado, origem ou carregamento.
- Vários elementos animando ao mesmo tempo, sem relação, competindo pela atenção.

Quando uma tela do dono sair repetindo um padrão que não está aqui, acrescente-o a esta lista na soul-agents (`skills/design-screen/SKILL.md`), com commit e push.

## 3. Construir

- Primitivos e tokens do projeto primeiro; componente visual novo só se nenhum servir.
- Tipografia com poucos tamanhos, peso com função e números tabulares em valores e tabelas.
- Dark-first. Se houver tema claro, ele recebe o mesmo cuidado, não uma inversão.
- Todos os estados (carregando, vazio, erro, sucesso) e todos os estados de controle (hover, foco, ativo, desabilitado).
- Movimento pela skill `animate-screen`: regras de tempo, tokens e `prefers-reduced-motion`.

## 4. Pronto quando

A tela foi vista rodando em cada estado, larga e estreita, nenhum item da lista de vícios aparece, e ela passou pela `review-screen`.
