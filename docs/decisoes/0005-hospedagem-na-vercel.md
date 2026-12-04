# ADR 0005 — Jogo publicado na Vercel

- **Status:** aceita
- **Registrada em:** 2026-12-04
- **Complementa:** [ADR 0003](0003-airconsole-condicionado-ao-poc.md) (AirConsole como plataforma)

## Contexto

Até 27/nov, o jogo só ficava acessível com um servidor local (`npm start`) e um túnel do `cloudflared` (`npm run tunnel`) rodando no PC de alguém. A URL do túnel muda a cada execução, e o jogo sai do ar quando o terminal fecha. Para a entrega e para qualquer pessoa jogar, era preciso um endereço fixo.

O AirConsole carrega `screen.html` e `controller.html` da raiz de uma URL HTTPS ([`../03-airconsole.md`](../03-airconsole.md)). O build do jogo (Vite) gera exatamente isso em `game/dist`, sem servidor nem variáveis de ambiente.

## Decisão

- Publicar `game/` na **Vercel**, ligada ao repositório: preset Vite, Root Directory `game`, configuração padrão, sem variáveis de ambiente.
- Todo push na `main` publica em **https://wii-tennis-move.vercel.app**.
- A home (`/`) redireciona ao simulador do AirConsole com o jogo (`game/public/index.html`).
- O túnel continua para testar mudanças locais com o celular antes do push.

## Alternativas consideradas

- **Só o túnel:** URL muda a cada execução e depende de um PC ligado. Descartada para a entrega.
- **GitHub Pages:** também serve arquivos estáticos; não foi testada. A Vercel foi escolhida pelo deploy automático da `main` sem configurar workflow.

## Consequências

- O jogo fica no ar sem nenhum PC do time ligado.
- O que entra na `main` vai direto para o ar: testar antes (`npm test` e o túnel).
- O simulador do AirConsole pede login; o login perde o `#debug:` do link. Depois de logar, é preciso abrir o link de novo (observado em 04/dez).
- Publicação na loja do AirConsole (jogar sem o simulador): não avaliada. [a definir]
