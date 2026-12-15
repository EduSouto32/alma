---
name: frontend-feature
description: Cria ou altera uma funcionalidade de frontend (tela, seção, formulário, lista) na organização por feature. Use ao criar uma tela nova, ligar uma tela a um endpoint, ou quebrar um componente grande em partes.
---

# Feature de frontend

As regras estão no `CLAUDE.md` global, em "Frontend: pastas e componentização". Esta skill é o roteiro.

## 1. Antes de escrever

- Abra a feature mais recente do projeto e use-a como molde: cliente HTTP, padrão de hook, primitivos de `components/ui`, tokens, como os testes montam a tela. Onde o projeto diverge desta skill, vale o projeto.
- Liste os primitivos de UI e os tokens que já existem. Componente novo em `components/ui` só se não houver um que sirva e se for usado por mais de uma feature.
- Escreva os estados da tela antes do código: carregando, vazio, erro, sucesso, e o que muda com permissão ou tela estreita.

## 2. A ordem de construção

1. **`types.ts`**: o formato que a API devolve e o que a tela usa.
2. **`api/`**: uma função tipada por endpoint, usando o cliente HTTP do projeto.
3. **Funções puras** (`<regra>.ts`): textos, formatação, ordenação, cálculos, cada uma com teste.
4. **`hooks/`**: busca, estado e efeitos, um hook por arquivo (`use<Algo>`).
5. **`components/`**: um componente por arquivo, só com props e JSX. Uma tela (`TelaDe<Algo>`) compõe e orquestra; seções e linhas só exibem.
6. **Rota**: o arquivo em `app/`, ou a página do roteador, só renderiza a tela.

Nenhuma importação do interior de outra feature. Se duas features precisam da mesma coisa, ela sobe (ver o `CLAUDE.md`).

## 3. Cada estado, de verdade

- **Carregando:** um esqueleto no formato do conteúdo, sem pulo de layout quando os dados chegam.
- **Vazio:** diz por que está vazio e qual é o próximo passo.
- **Erro:** diz o que aconteceu e o que fazer, com como tentar de novo. Nunca um erro cru da API.
- **Sucesso:** o conteúdo. Ações com retorno visível em menos de 100 ms (estado de envio, botão desabilitado).

## 4. Acessibilidade e tela estreita

Tudo funciona no teclado, o foco é visível, todo campo e todo ícone-botão tem rótulo. Sem rolagem horizontal em 390 px.

## 5. Testes

Em `__tests__/`, espelhando o caminho do arquivo testado: as funções puras, cada hook (sucesso, erro, vazio) e cada componente com regra visível (o que aparece em cada estado, o que acontece no clique). Dados e montadores de teste ficam ali também.

## 6. Pronto quando

- Typecheck, lint e testes do projeto rodaram agora e a saída foi lida.
- A tela foi vista rodando nos quatro estados, larga e estreita, sem erro novo no console.
- Para a qualidade visual, use a skill `review-screen`.
