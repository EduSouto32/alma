---
name: painel
description: Leva uma decisão difícil a dois ou três modelos independentes, um a favor, um contra e um neutro, e junta o resultado numa recomendação. Use antes de recomendar ao dono uma decisão de uma via (banco, autenticação, contrato público, fornecedor difícil de trocar, ferramenta nova na máquina) ou uma que muda custo ou prazo. Não serve para revisar diff.
---

# Painel

Uma decisão de uma via é do dono (ver "Leis de trabalho" no `CLAUDE.md`). O painel existe para que a recomendação que chega a ele não seja a opinião de um modelo só. Diff não vai a painel: diff vai ao `revisor`.

## 1. A pergunta

Escreva uma pergunta só, que cada membro lê sozinho:

- A decisão, numa frase, e as opções reais (inclua "não fazer nada" quando for uma opção).
- O contexto que não se descobre lendo: as decisões do dono que valem, as restrições, os números conhecidos.
- Os caminhos que cada membro pode ler, e o que não pode (segredo nunca entra).
- O que devolver: o veredito, as três razões mais fortes, o maior risco, o que mudaria a opinião dele e uma confiança de 0 a 10.

## 2. Os membros

Dois ou três, cada um numa sessão nova, sem ver a resposta dos outros:

- **A favor:** defende a opção, mas aponta pelo menos um problema real.
- **Contra:** ataca a opção, mas não se opõe a uma ideia boa só para discordar.
- **Neutro:** relata o equilíbrio real, não um empate forçado.

Prefira modelos diferentes, porque erros iguais se confirmam. O Gemini entra pelo `chamar.mjs` em modo leitura (ver o `CLAUDE.md`), na pasta do projeto; o Claude, como agente novo (nunca continuando uma sessão que já opinou). Um membro nunca é a sessão que vai juntar as respostas.

## 3. Juntar

Você escreve, sem repetir o que eles disseram:

- **Onde concordam,** e com que confiança.
- **Onde discordam e por quê:** fato diferente, peso diferente ou premissa diferente. Fato em disputa, confira você mesmo antes de seguir.
- **A recomendação,** com a razão em uma ou duas frases.
- **Os riscos** que sobram, e o sinal que diria que a decisão foi errada.

Entregue ao dono a recomendação primeiro e a divergência logo depois. A decisão é dele.
