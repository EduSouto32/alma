---
name: delegate
description: Escreve a tarefa de um agente (explorador, implementador, testador, revisor, Gemini, OpenCode) e confere o que ele devolve. Use antes de mandar trabalho para qualquer agente e quando ele terminar, antes de aceitar o resultado ou pedir retrabalho.
---

# Delegar

A divisão do trabalho (quem faz o quê, partes pequenas, paralelo ou em sequência) está no `CLAUDE.md`, em "Fluxo de trabalho com agentes". Esta skill cobre as duas pontas de cada parte: a tarefa que sai e o resultado que volta. Uma tarefa vaga é a parte mais cara da orquestração: o agente paga por ela, e o retrabalho paga de novo.

## 1. A tarefa está pronta para sair?

Dê uma nota antes de enviar:

| Parte | Nota |
|---|---|
| Objetivo | 0 falta; 1 vago; 2 claro; 3 claro e verificável |
| Resultado esperado | 0 falta; 1 vago; 2 claro; 3 conferível por um comando ou um diff |
| Escopo | 0 nenhum; 1 uma direção; 2 o que ele pode mexer e o que não pode |
| Restrições | 0 nenhuma; 1 algumas; 2 as regras do projeto e as decisões do dono que valem aqui |

Abaixo de 7, não envie: leia o que falta ou pergunte ao dono.

## 2. Como escrever

Nesta ordem, em até ~15 linhas:

1. Uma linha sobre onde a parte se encaixa no todo.
2. O objetivo e o critério de pronto, escritos como verificações que passam ou falham.
3. O que é dela e o que ela não pode tocar.
4. As decisões já tomadas e os contratos de partes anteriores que ela não descobre sozinha.
5. Como você resolveu cada ambiguidade que notou no pedido.
6. A verificação a rodar, com o comando exato, e o pedido de devolver comando, código de saída e caminho do registro.

A tarefa descreve uma parte, não a história da sessão. Aponte caminhos, não cole arquivos. Segredo nunca entra.

## 3. O que pedir de volta

Peça que o agente termine com estas linhas, nesta forma:

```
STATUS: PRONTO | BLOQUEADO | FALTA_CONTEXTO
ARQUIVOS: <os criados e alterados>
VERIFICAÇÃO: <comando> | saída <código> | <caminho do registro>
PENDENTE: <o que ficou de fora, ou nada>
```

Detalhe além disso vai num arquivo, e você só lê se a conferência pedir. O que entra no seu contexto fica nele em todas as mensagens seguintes.

## 4. Conferir o que voltou

- **O relatório é alegação, não prova.** Confira no repositório: o `git diff`, os arquivos novos e o fim do registro da verificação.
- **Leia primeiro a mudança nos testes.** Um teste que ficou verde porque foi enfraquecido, apagado ou desligado é falha, não sucesso.
- Verificação verde é necessária, não suficiente: o diff tem que fazer o que a tarefa pediu, sem nada a mais.
- Código em que um erro perde dados passa pelo `revisor` antes de qualquer coisa depender dele.
- Quem integra e commita é você. O agente nunca.

## 5. Retrabalho

- Mande só a diferença: o achado e o comportamento esperado, não a tarefa inteira de novo. Continue o mesmo agente, que já tem o contexto.
- `BLOQUEADO` ou `FALTA_CONTEXTO` é uma pergunta de volta. Mude o contexto, o escopo ou o executor antes de reenviar; nunca reenvie a mesma tarefa ao mesmo modelo.
- Depois de uma correção, peça ao `revisor` a re-revisão só do diff da correção (ver o agente `revisor`).
