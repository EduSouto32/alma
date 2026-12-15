---
name: review-motion
description: Audita o movimento de um projeto que já existe contra a escala de tokens e as regras da skill animate-screen e aponta o que corrigir, por arquivo, sem editar. Use ao pedir "revisar as animações", "o timing está estranho", "alinhar aos tokens de movimento", "auditar transições", ou antes de entregar uma tela com movimento.
---

# Revisar movimento

A régua é a skill `animate-screen`: escala de tokens (§2), regras de tempo (§3), gesto (§4), coreografia (§5) e acessibilidade (§6). Abra-a antes de começar; aqui está só como auditar. Se o projeto tem tokens próprios, valem os dele. Esta skill **não edita**: quem aplica é a implementação, com a `animate-screen`. A revisão da tela inteira é da `review-screen`.

## 1. Case pelo uso, nunca pelo número mais próximo

Um valor não está errado por estar a 20ms do token. Está errado quando **não combina com o que o movimento faz**. Descubra o uso pelo seletor, pelo componente e pelo estado (fechar modal, tooltip, selo, shake, hover) e só então escolha o token cujo uso documentado bate. Um fechamento de modal de 300ms vira `--mov-duracao-rapida` (150ms) porque os dois são "fechar modal", mesmo com números diferentes. Se o uso não corresponde a nenhum token, deixe como está e registre "sem uso correspondente".

## 2. O que varrer

Vá além da folha de estilo: `style=` inline, CSS-in-JS, `<style>` em componente, utilitários do Tailwind (`duration-300`, `ease-[…]`) e animação em JS (`element.animate`, `startViewTransition`, biblioteca de animação, `setTimeout` que espera uma transição). Procure duração, easing, distância, escala e blur; leia os `@keyframes` pela `animation` que os dispara.

Para cada movimento, confira:

- **Tempo:** cada regra do §3 da `animate-screen`, não só se o valor está na escala.
- **Token que existe:** `var(--…)` sem definição invalida a declaração inteira, em silêncio, e a animação some.
- **Seletor que casa:** toda classe e todo atributo do CSS existe no HTML, e alguém muda o atributo. `data-checked` num input nativo, por exemplo, nunca muda.
- **Gesto:** 1:1 no arrasto, interrompível, com decisão por velocidade e distância.
- **Coreografia:** a direção bate com a navegação, e a volta é o inverso da ida.

## 3. Defeitos que reprovam

- `transition: all`: declare as propriedades.
- Animar `width`, `height`, `top`, `left`, `margin` ou `box-shadow` quando `transform` e `opacity` resolvem. Aceitos: a linha de grid do acordeão e o indicador pequeno e isolado das abas.
- Salto de layout, ou animação no primeiro render.
- `will-change` espalhado por tudo.
- Superfície fechada que ainda recebe foco ou clique: falta `visibility: hidden` ou `inert`.
- Movimento reduzido ausente, ou que perde em especificidade para a regra do estado.
- Conteúdo que só aparece se o JS rodar.
- Valor ou estado escondido do leitor de tela pelo `aria-hidden` da animação.
- Animação que não repete na segunda vez: o atributo não saiu antes de voltar.

## 4. Ver rodando

Ler o CSS não mostra especificidade perdida, foco preso nem traço que não se desenha. Rode a tela e, em cada interação: abra, feche, interrompa no meio, repita, provoque o erro, use só o teclado e ligue `prefers-reduced-motion` (no DevTools, em Rendering). Se não der para rodar, diga no topo que a auditoria foi só por leitura.

## 5. Como entregar

Lista numerada, agrupada por arquivo, com os defeitos do §3 primeiro e só o que deve mudar:

```
1. caminho/Painel.css:88 — fechado, o painel ainda recebe Tab — visibility: hidden ao fim da saída
2. caminho/Modal.css:42 — fechar modal: 300ms → var(--mov-duracao-rapida) — fechar é mais rápido que abrir (250ms)
3. caminho/Lista.css:20 — stagger: 120ms → var(--mov-stagger) — 8 itens × 120ms = 960ms, o último parece atrasado
```

Cada linha diz o local, o que está errado **e por quê** (o uso, não o número), e a correção. Os "sem uso correspondente" vão numa linha à parte. No fim, quantos itens mudam e o veredito: **alinhado** ou **precisa de ajuste**. Encerre oferecendo aplicar.

## 6. Pronto quando

Varreu CSS, estilos inline, CSS-in-JS, utilitários e JS; casou cada valor pelo uso; conferiu as regras de tempo e os defeitos do §3; viu rodando, ou disse que não viu; e a lista traz só o que muda, com o motivo.
