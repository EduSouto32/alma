---
name: caso-de-uso-backend
description: Cria ou altera um caso de uso de backend (endpoint, comando, consulta, job) no padrão de camadas e CQRS. Use ao adicionar uma operação nova de escrita ou de leitura num backend, ou ao tirar regra de um controller e levar para o lugar certo.
---

# Caso de uso de backend

As regras estão no `CLAUDE.md` global, em "Backend: camadas e CQRS". Esta skill é o roteiro para aplicá-las sem esquecer nada.

## 1. Antes de escrever

- Ache o caso de uso mais recente da mesma área (`git log --format=%ad --date=short -- <pasta>`) e use-o como molde: namespace, sufixos, registro do handler, ligação do validator, transação, auditoria. Onde o projeto diverge desta skill, vale o projeto.
- Escrita é Command, leitura é Query. Uma operação que escreve e devolve uma listagem são dois casos de uso.
- Descreva o caso de uso numa frase. Se a frase precisar de "e", são dois.

## 2. Onde fica cada arquivo

```
<Area>/Commands/<VerboCoisa>/   <VerboCoisa>Command, <VerboCoisa>Handler, <VerboCoisa>Validator
<Area>/Queries/<VerboCoisa>/    <VerboCoisa>Query, <VerboCoisa>Handler, <VerboCoisa>Validator, o modelo de leitura
```

Uma peça que só este caso de uso usa (um passo grande, um cálculo) fica na mesma pasta, um arquivo por peça. Ela sobe para o domínio quando um segundo caso de uso precisar dela, não antes. O endpoint vai no controller da área. Os testes espelham a pasta.

## 3. O papel de cada camada

- **Endpoint:** recebe, manda para o handler, devolve. Traduz erro de negócio em status HTTP. Nenhuma regra.
- **Validator:** formato da entrada (obrigatório, tamanho, faixa, formato). Banco só para unicidade, e só se o projeto já faz assim.
- **Handler:** carrega, confere se o usuário pode agir sobre *este* recurso (dono, time, tenant), chama o domínio, grava, audita. Cálculo não fica no handler.
- **Entidade:** guarda as invariantes. Mudanças por método com nome do negócio, não por setter público.
- **Repositório ou consulta:** a Query projeta só os campos que a tela usa, com limite ou paginação, sem N+1 e sem carregar a entidade de escrita. Confira se existe índice para o filtro e a ordenação.
- **Retorno:** Command devolve o id ou o resultado mínimo. Nenhum DTO leva hash, segredo ou chave.
- Relógio e serviços externos entram por injeção (`TimeProvider`, interface), para a regra ser testável.

## 4. Erros

Erro esperado de negócio usa o tipo que o projeto já tem para isso. Erro inesperado sobe com contexto. Nenhum `catch` genérico que engole a exceção, nenhum retry que esconde a causa.

## 5. Testes mínimos

- **Handler:** caminho feliz; permissão negada (outro usuário ou outro tenant); recurso que não existe; cada regra de negócio violada.
- **Validator:** cada regra no limite exato (vazio, o máximo, o máximo + 1).
- **Entidade:** cada invariante recusa o estado inválido.
- **Query:** devolve só o que pertence a quem pediu; não devolve campo sensível.
- **Endpoint**, se o projeto tem teste de integração: um sucesso e um erro, com o status certo.

## 6. Pronto quando

- O build e os testes do projeto rodaram agora, do jeito que a CI roda, e a saída foi lida.
- A migration, se houve, foi aplicada e revertida num banco de teste.
- A árvore de arquivos criada passa na revisão: uma responsabilidade por arquivo, camada certa, nomes no idioma do domínio.
