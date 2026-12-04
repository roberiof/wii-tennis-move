# Wii Tennis Move

Tênis no navegador. **O celular é a raquete.**

O jogo roda no PC. Você segura o celular como uma raquete e faz o movimento de verdade: os sensores do celular viram o golpe na tela.

Projeto da cadeira de Jogos Digitais, UFPE/CIn, 2026.2.

## 👋 Para quem é

Para quem **não é muito de games**, mas quer uma pausa rápida e divertida.

- **Sem controle e sem instalar nada:** só o notebook e o celular que você já tem.
- **Partidas curtas:** dá pra jogar uns minutos entre uma coisa e outra.
- **Regras fáceis:** você não anda nem aperta botões. É fazer o gesto da raquetada.
- **Vontade de repetir:** recorde no Paredão para tentar bater de novo.

A persona do projeto é o Lucas, 21 anos, universitário: joga casuais como Fruit Ninja e quer partidas curtas entre os estudos ([`docs/00-contexto.md`](docs/00-contexto.md#persona)).

## 🎾 Jogar agora

Você precisa de **um PC** (navegador) e **um celular**. Não precisa instalar nada.

1. **No PC**, abra **https://wii-tennis-move.vercel.app**
   - Ele leva ao simulador do AirConsole. Se pedir login, entre com sua conta Google.
   - Depois do login, **abra o link de novo**. (O login perde o endereço do jogo; sem ele, o AirConsole abre um jogo de exemplo, um Pong.)
2. **Clique uma vez na tela do jogo** para liberar o som.
3. **No celular**, abra **airconsole.com** e digite o **código** que aparece no PC.
4. **Calibre** seguindo o celular (cerca de 1 minuto, só na primeira vez):
   - escolha a mão (destro ou canhoto);
   - faça 3 forehands, depois 3 backhands;
   - faça um golpe forte e um fraco.
5. **Escolha o modo** no celular ou clicando no PC. Pronto!

> Fique parado antes de cada golpe da calibração e só bata quando aparecer **"Agora!"**.

## 🕹️ Como jogar

**Você não anda.** O boneco corre sozinho até a bola. Você só faz o golpe.

| O que você faz | O que acontece |
|---|---|
| **Qual golpe** | A etiqueta acima do boneco diz o golpe pedido: **FOREHAND →** ou **← BACKHAND**. A seta aponta o lado da bola |
| **Quando bater** | A **régua embaixo** mostra, enquanto a bola vem, o que seu golpe daria agora |
| **Mais forte ou mais fraco** | Golpe forte = bola funda e rápida. Golpe fraco = bola curta |

### A régua de timing

O marcador anda junto com a bola. A cor em que ele está é a direção da sua bola se você bater agora:

| Cor | Momento | Para onde a bola vai |
|---|---|---|
| ⬜ cinza | **Aguarde**: bola longe | Bater aqui erra (cedo demais) |
| 🟦 azul | **Adiantado**: bola chegando | **Cruzada** (diagonal) |
| 🟩 verde | **No tempo**: bola na raquete | **Centro** |
| 🟧 laranja | **Atrasado**: bola já passou da raquete | **Paralela** (reta pela lateral) |

Depois do golpe, o marcador para onde você bateu.

### Modos

| Modo | Como funciona |
|---|---|
| **1 · Parede** | Rebata contra a parede. A bola acelera a cada golpe. Objetivo: bater o seu recorde |
| **2 · Treino com alvos** | 5 lições curtas (no tempo, bola curta, bola funda, cruzada, paralela). Bom para aprender |
| **3 · Partida vs CPU** | Um set até 3 games. Você saca primeiro: a bola sobe perto de você e você bate normal |

### Teclas no PC

| Tecla | Ação |
|---|---|
| `1` `2` `3` | Escolher o modo (ou clicar nele no menu) |
| `H` | Como jogar (explicação na tela) |
| `R` | Reiniciar o modo (pede confirmação) |
| `M` | Liga/desliga o som |
| `ESC` | Volta ao menu |

Sem celular? Dá pra testar pelo teclado: `ESPAÇO` = forehand, `Z` = backhand.

## 🆘 Se algo der errado

| Problema | O que fazer |
|---|---|
| Abriu um jogo de Pong ("Only 2 players can play") | É o exemplo do AirConsole. Já logado, abra **wii-tennis-move.vercel.app** de novo |
| Sem som | Clique uma vez na tela do PC. Confira se o som não está desligado (`M`) |
| O celular não controla o boneco | Mexa o celular ou toque num botão dele: quem age assume o jogador |
| Golpe não sai | Recalibre pelo menu do celular |
| Forehand e backhand trocados | Recalibre. Na calibração, faça cada golpe do jeito que vai jogar |

**Problema conhecido:** às vezes um golpe dado no laranja é julgado como adiantado. Causa provável, ainda não confirmada: o movimento de preparação (levar a raquete para trás) é lido como golpe. Palpite, não testado: começar com a raquete já atrás, parada, e fazer só o movimento para frente.

## 📁 Para o time

| Pasta / arquivo | Conteúdo |
|---|---|
| [`game/`](game/) | O jogo: como rodar local, publicar, testar e onde fica cada coisa |
| [`docs/00-contexto.md`](docs/00-contexto.md) | Projeto, equipe, prazo, histórico |
| [`docs/01-game-design.md`](docs/01-game-design.md) | Golpe, calibração, modos, valores |
| [`docs/02-plano-de-projeto.md`](docs/02-plano-de-projeto.md) | Stack, arquitetura, cronograma, situação na entrega |
| [`docs/03-airconsole.md`](docs/03-airconsole.md) | Pesquisa sobre o AirConsole |
| [`docs/04-premissas.md`](docs/04-premissas.md) | Premissas P1–P14 e o que foi medido |
| [`docs/decisoes/`](docs/decisoes/) | Registros de decisão (ADR 0001–0005) |
| [`pocs/poc-01-sensores/`](pocs/poc-01-sensores/) | Prova de conceito de sensores e latência |
| [`docs/slides/`](docs/slides/) | Apresentações da cadeira |
| [`CLAUDE.md`](CLAUDE.md) | Instruções para agentes de IA |

Todo push na `main` publica o jogo sozinho na Vercel em 1 ou 2 minutos.

## Equipe

- Antonio Robério Barreto Oliveira Filho
- Eric Bezerra Londres Barreto
- Gabriel Ayres
- Mateus Henrique Ataide de Lima
- Toni Cabral Amorim

## Uso de IA

O time usa agentes de IA no desenvolvimento. Este repositório é a fonte de contexto deles: toda decisão, premissa e resultado de POC fica em `docs/` ou no README do POC, não só em conversas.
