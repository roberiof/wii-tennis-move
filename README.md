# Wii Tennis Move

Tênis no navegador. **O celular é a raquete.**

Projeto da cadeira de Jogos Digitais, UFPE/CIn, 2026.2.

## 👋 Para quem é

**Lucas, 21 anos, universitário** (persona fictícia, dos slides da proposta e do acompanhamento):

> "Quero começar rápido e tentar bater meu recorde."

- Quer partidas curtas entre os estudos, regras fáceis de aprender e desafios para repetir.
- Gosta de jogos casuais, como Fruit Ninja.
- Tem celular e notebook, mas não tem controle.
- Compara pontuações com os amigos.

Para atender o Lucas: conexão simples, instruções visuais e comandos responsivos.

## 🎬 Demo

<!--
  Para colocar o vídeo: edite este README no GitHub (ícone de lápis), arraste o .mp4 para cá
  e apague esta linha e a de baixo. O GitHub gera um link github.com/user-attachments/... e mostra o player.
  Limite do GitHub para vídeo anexado: 100 MB.
-->
_Vídeo da demo (3 a 5 min) em breve._

## 🎾 Jogar agora

Precisa de **um PC** e **um celular**.

1. **No PC**, abra **https://wii-tennis-move.vercel.app**. Se pedir login, entre com o Google e **abra o link de novo**. Na tela "Load game Url", clique em **load debug**.
2. **Clique na tela do jogo** para liberar o som.
3. **No celular**, abra **airconsole.com** e digite o **código** que aparece no PC.
4. **Calibre** seguindo o celular (1 minuto, só na primeira vez).
5. **Escolha o modo** e jogue.

## 🕹️ Como jogar

![Como jogar](docs/img/como-jogar.png)

O boneco anda sozinho: você só faz a raquetada. Essa tela abre no jogo com a tecla `H`.

**A régua de baixo** acompanha a bola: bata no 🟦 azul para cruzada, no 🟩 verde para o centro e no 🟧 laranja para a paralela.

**Teclas:** `1` `2` `3` modos · `H` ajuda · `R` reiniciar · `M` som · `ESC` menu.

## 🆘 Problemas comuns

| Problema | Solução |
|---|---|
| Abriu um Pong ("Only 2 players can play") | Já logado, abra o link de novo |
| Sem som | Clique na tela do PC; confira `M` |
| Celular não controla o boneco | Mexa o celular: quem age assume |
| Forehand e backhand trocados | Recalibre pelo menu do celular |

## 🚀 Publicar na loja do AirConsole (próximo passo)

Hoje o jogo roda pela Vercel, no simulador ou em tela cheia em `airconsole.com/#https://wii-tennis-move.vercel.app/`. Para entrar na loja do AirConsole, falta:

1. **Deploy no console de desenvolvedor:** criar o jogo em [airconsole.com/developers](https://www.airconsole.com/developers) e enviar um `.zip` do `game/dist` (com `screen.html` e `controller.html` na raiz).
2. **Revisão do time do AirConsole**, que testa e diz o que falta.
3. **Ajustes do [checklist deles](https://developers.airconsole.com/airconsole-checklist):** jogo em inglês, anúncios (`showAd`), recorde salvo pela API do AirConsole e testes em mais navegadores e celulares.

Passo a passo oficial: [Publishing your game](https://developers.airconsole.com/publishing-your-game).

## 📁 Para o time

- [`game/`](game/): rodar local, publicar, testes e código.
- [`docs/`](docs/): contexto e público-alvo, game design, plano, premissas e decisões (ADRs).
- [`pocs/poc-01-sensores/`](pocs/poc-01-sensores/): prova de conceito dos sensores.
- Push na `main` publica o jogo sozinho na Vercel.

## Equipe

Antonio Robério Barreto Oliveira Filho · Eric Bezerra Londres Barreto · Gabriel Ayres · Mateus Henrique Ataide de Lima · Toni Cabral Amorim
