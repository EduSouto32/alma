// O aviso fixo que abre todo prompt do Gemini. Mesmo texto do passo 2 de agentes/gemini.md, sem mudar palavra.

export const AVISO_FIXO =
  "Regras desta execução: para listar e buscar, use o terminal (rg, Get-ChildItem, Select-String); git não funciona aqui. Em modo leitura, não crie nem altere arquivo. Não rode build, testes, instalação de pacotes nem nada que apague arquivos: quem roda o check é quem te chamou. Não abra nada fora desta pasta. Não leia .env, chaves nem certificados.";
