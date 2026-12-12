---
name: revisar-tela
description: Revisa uma tela ou componente já implementado contra a barra de design do dono e aponta o que corrigir, por prioridade. Use quando pedirem para revisar, avaliar ou aprovar uma tela, e antes de entregar uma tela nova.
---

# Revisar tela

A barra está no `CLAUDE.md` global, em "Padrão de design": referências Apple, Airbnb, Linear, Stripe e Vercel, dark-first, nada com cara de template.

## 1. Ver a tela, não só o código

Rode o app e capture cada estado (carregando, vazio, erro, sucesso) em 390, 768 e 1440 px, no tema escuro e no claro, se houver. Se não der para renderizar, diga isso no topo da revisão e revise só o código. Revisão sem ver a tela é uma revisão parcial.

Se o dono citou uma referência, compare lado a lado: o mesmo estado e a mesma largura.

## 2. O que olhar

- **Primeira impressão:** parece template? Poderia ser de qualquer produto? O que a tela tem de próprio? Repete algum item da lista de vícios da skill `desenhar-tela`?
- **Hierarquia:** uma coisa principal por tela; o olho sabe onde começar; o secundário recua.
- **Tipografia:** escala com poucos tamanhos, pesos com função, altura de linha confortável, números tabulares em tabela e valor.
- **Espaço:** só os tokens de espaçamento do projeto; ritmo consistente; alinhamento a uma grade.
- **Cor:** só os tokens; contraste de 4,5:1 em texto e 3:1 em controle; cor nunca é o único sinal de estado.
- **Estados:** carregando no formato do conteúdo; vazio com próximo passo; erro que diz o que fazer; hover, foco, ativo e desabilitado em todo controle.
- **Movimento:** retorno em menos de 100 ms; o resto é da skill `revisar-movimento`, que audita tempo, tokens, salto de layout e `prefers-reduced-motion`.
- **Acessibilidade:** tudo no teclado, na ordem certa; foco visível; rótulos em campos e ícones; alvo de pelo menos 24 px (44 px no toque).
- **Texto:** botão com verbo; sem jargão técnico para o usuário; o mesmo termo para a mesma coisa em toda a tela.
- **Tela estreita:** sem rolagem horizontal; nada cortado ou sobreposto; ações principais ao alcance.

## 3. Como entregar

Agrupe por severidade:

- **Bloqueia:** quebra uso, acessibilidade ou confiança (estado faltando, contraste reprovado, layout quebrado).
- **Importante:** afasta da barra (hierarquia confusa, valor fixo fora dos tokens, cara de template).
- **Polimento:** detalhe que separa bom de excelente.

Cada item diz onde está (`arquivo:linha` ou a captura), o que está errado e como corrigir. No fim, o veredito: **aprovada** ou **precisa de ajuste**. Só corrija se pedirem.
