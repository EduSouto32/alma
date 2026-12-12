---
name: mover-tela
description: Defina como uma interação de UI se move (menu que abre, modal, gaveta, notificação/toast, esqueleto de carregamento, troca de abas) e quando não animar. Use ao implementar ou revisar transição de componente, abertura/fechamento de superfície, ou troca de estado visual.
---

# Mover tela

A régua está no `CLAUDE.md` global, em "Padrão de design" (movimento); esta skill é o roteiro para animar UMA interação. A estrutura do código é da `feature-frontend`, o desenho da `desenhar-tela`, a revisão da `revisar-tela`.

## 1. Movimento com função

Toda animação responde a uma pergunta: o que ela comunica? De onde veio, para onde foi, o que mudou, o que está carregando. Movimento sem função não entra.

Abrir mais devagar que fechar é aceitável (a abertura explica, o fechamento livra o caminho), mas coerência pesa mais que gosto: a mesma superfície se comporta igual em todo o produto. Não anime dois elementos sem relação ao mesmo tempo; dois movimentos simultâneos competem pela atenção e nenhum vence.

## 2. Escala de tokens de movimento

Os valores abaixo são de **exemplo**. Se o projeto já tem tokens de movimento, valem os do projeto; reuse, não duplique.

| nome | valor | uso |
|---|---|---|
| `--mov-duracao-micro` | 80ms | atraso de tooltip, passo de stagger |
| `--mov-duracao-rapida` | 150ms | fechar modal/menu, troca de texto, tooltip aparecer |
| `--mov-duracao-base` | 250ms | abrir menu/modal, troca de abas, slide de página |
| `--mov-duracao-lenta` | 400ms | abrir gaveta, revelar esqueleto, limpar campo |
| `--mov-duracao-enfase` | 500ms | momento de destaque (sucesso, badge) |
| `--mov-stagger` | 40ms | deslocamento por item em lista |
| `--mov-ease-suave` | cubic-bezier(0.22, 1, 0.36, 1) | abrir/fechar superfícies, slide, redimensionar |
| `--mov-ease-padrao` | ease-in-out | troca de ícone/texto, revelar |
| `--mov-ease-saida` | ease-out | tooltip |
| `--mov-ease-mola` | cubic-bezier(0.34, 1.36, 0.64, 1) | pop de badge/notificação |
| `--mov-distancia-curta` | 4px | deslocamento de texto |
| `--mov-distancia-base` | 8px | deslocamento de página/badge |
| `--mov-distancia-media` | 12px | revelar texto |
| `--mov-escala-abertura` | 0.96 | escala inicial de modal abrindo |
| `--mov-blur` | 2px | blur de troca (texto, ícone, esqueleto) |

## 3. Qual transição usar (decisão)

| elemento/verbo | referência | arquivo |
|---|---|---|
| trigger + superfície que cresce dele | menu suspenso | referencias/01-menu-suspenso.md |
| superfície centralizada, sem âncora | modal | referencias/02-modal.md |
| superfície que desliza de uma borda | gaveta | referencias/03-gaveta.md |
| aviso temporário que entra e sai sozinho | notificação (toast) | referencias/04-notificacao.md |
| conteúdo carregando | esqueleto | referencias/05-esqueleto.md |
| troca de aba/segmento | abas | referencias/06-abas.md |
| ação concluída (pago, enviado, salvo) | sucesso | referencias/07-sucesso.md |
| controle ligado/desligado persistente | alternar | referencias/08-alternar.md |
| rótulo curto de um controle sem texto | tooltip | referencias/09-tooltip.md |
| seção que abre/fecha no lugar | acordeão | referencias/10-acordeao.md |
| valor numérico que atualiza | número | referencias/11-numero.md |
| contador/indicador sobre um ícone | selo de notificação | referencias/12-selo-de-notificacao.md |
| seleção múltipla marcável | checkbox | referencias/13-checkbox.md |
| mesmo slot troca de ícone | troca de ícone | referencias/14-troca-de-icone.md |
| texto de um controle muda no lugar | troca de texto | referencias/15-troca-de-texto.md |
| campo inválido ao sair ou submeter | erro de campo | referencias/16-erro-de-campo.md |
| lista↔detalhe, passo 1↔2 | transição de página | referencias/17-transicao-de-pagina.md |
| bloco de texto entra em cascata | revelar texto | referencias/18-revelar-texto.md |

Cada referência traz **quando usar / gatilhos / como (com os tokens) / não faça / acessibilidade**. Abra só a que o caso pede. Uma transição que não está aqui entra como novo arquivo em `referencias/`, no mesmo formato.

## 4. Formato de saída

1. Instale os tokens uma vez no estilo global do projeto, ou reuse os que já existem; nunca duplique.
2. Aplique a transição com os gatilhos `data-*`/`aria-*` documentados na referência, sem inventar outra convenção.
3. Preserve **sempre** `@media (prefers-reduced-motion: reduce)` reduzindo a movimento/opacidade.
4. Defina o estado inicial antes de animar, para não haver salto de layout.
5. Se precisar de JS, leia a duração do token via `getComputedStyle` para casar o timing.
6. Diff pequeno; não renomeie variáveis que já existem.

## 5. Quando NÃO animar

- Resposta a clique que precisa ser instantânea.
- Atualização frequente de dado: use mudança discreta, não transição.
- Primeira renderização.
- `prefers-reduced-motion`.
- O que é só decorativo.

## 6. Pronto quando

O movimento tem função, usa os tokens, respeita `prefers-reduced-motion`, não dá salto de layout, e foi visto rodando: abrir, fechar e o estado de erro.
