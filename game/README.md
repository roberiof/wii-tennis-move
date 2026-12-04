# Jogo — Wii Tennis Move

O PC roda a cena 3D, a física e as regras. O celular de cada jogador é a raquete: detecta o golpe pelos sensores e manda um evento por golpe, via AirConsole.

**Jogar:** https://wii-tennis-move.vercel.app (passo a passo no [README da raiz](../README.md#-jogar-agora)).

## Sumário

1. [Rodar no seu PC](#rodar-no-seu-pc)
2. [Publicar](#publicar-vercel)
3. [Testes](#testes)
4. [Como o jogo funciona](#como-o-jogo-funciona)
5. [Teclas](#teclas-no-pc)
6. [Onde fica cada coisa](#onde-fica-cada-coisa)
7. [Se algo der errado](#se-algo-der-errado)

## Rodar no seu PC

Para testar uma mudança antes de mandar para a `main`.

1. Instalar (uma vez):
   ```bash
   cd game
   npm install
   ```
2. Subir o jogo (Terminal 1, em `game/`):
   ```bash
   npm start
   ```
   Faz typecheck, build e serve em **http://localhost:4174**. Só no PC, sem celular, já dá pra jogar pelo teclado: abra `http://localhost:4174/screen.html`.
3. Abrir um túnel HTTPS para o celular (Terminal 2, em `game/`):
   ```bash
   npm run tunnel
   ```
   Copie a URL `https://<nome>.trycloudflare.com` que aparecer. Precisa do `cloudflared` (`brew install cloudflared`).
4. No PC, abra (com `https://` e a barra final):
   `https://www.airconsole.com/simulator/#debug:https://<nome>.trycloudflare.com/`
5. No celular, abra **airconsole.com** e digite o código da sala.

A URL do túnel muda a cada `npm run tunnel`. Os dois terminais precisam ficar abertos.

**Por que HTTP/2 no túnel:** por padrão o `cloudflared` usa QUIC (UDP 7844). Em 4/nov/2026, numa rede com UDP bloqueado, o túnel não conectou (`failed to dial to edge with quic`); com `--protocol http2` (TCP 443) conectou. O script já usa HTTP/2.

## Publicar (Vercel)

Todo push na `main` publica sozinho em https://wii-tennis-move.vercel.app (1 a 2 minutos). Decisão em [ADR 0005](../docs/decisoes/0005-hospedagem-na-vercel.md).

Configuração do projeto na Vercel:

| Campo | Valor |
|---|---|
| Framework Preset | Vite |
| Root Directory | `game` |
| Build / Output / Install | Padrão (`npm run build` · `dist` · `npm install`) |
| Variáveis de ambiente | Nenhuma |

A home (`/`) é [`public/index.html`](public/index.html): leva ao simulador do AirConsole com `#debug:<origem>/`. O simulador abre a tela "Load game Url" com o endereço já preenchido; clicar em **load debug** carrega `screen.html` e `controller.html` dessa origem. É o formato de teste do AirConsole (tela do jogo + dois controles virtuais). Tela cheia, sem o simulador, é a plataforma normal do AirConsole, que exige o jogo publicado na loja deles ([Testing your game](https://developers.airconsole.com/testing-your-game)); não avaliado ([ADR 0005](../docs/decisoes/0005-hospedagem-na-vercel.md)).

## Testes

```bash
cd game
npm test            # vitest (285 testes em 04/dez/2026)
npm run typecheck
```

## Como o jogo funciona

### Fluxo

O celular conduz: **calibração → menu → modo**. O PC espelha a fase. Um jogador por vez: quem mexe o celular ou toca num botão assume o jogador.

### Modos

| Modo | Como funciona |
|---|---|
| **Parede** (Paredão) | Parede atrás da quadra adversária. A volta acelera 4% por golpe, até 1,5×. Recorde salvo no PC. O rally acaba com dois quiques do seu lado, bola na rede, por cima ou fora da parede, ou bola parada |
| **Treino com alvos** | Máquina de bolas e 5 lições (No tempo, Bola curta, Bola funda, Cruzada, Paralela). 3 acertos passam de lição; no fim, resumo. A bola muda de cor conforme o timing |
| **Partida vs CPU** | Set até 3 games, 0/15/30/40 sem vantagem, saque alternado (o jogador começa). Saque do jogador: toss perto dele e golpe normal; duas tentativas (falta, dupla falta). A CPU sempre alcança a bola e erra com chance de 12% + um termo pela força e pela lateral do seu golpe (teto 50%) |
| Rally CPU (demo) | A CPU da S2, que não erra. Fora do menu; o código (`cpu-demo.ts`) continua |

### Golpe

| Parte | Como funciona |
|---|---|
| **Instante** | O celular manda o instante do pico do swing no relógio do servidor (`getServerTime()`). A tela compara com o instante em que a bola cruza a linha de contato. Janela: −350 a +250 ms |
| **Timing** | Pela **posição da bola** naquele instante: a mais de 1,5 m antes da linha de contato = adiantado; já 0,7 m depois (passou da raquete) = atrasado; entre os dois = no tempo (`earlyDist`, `lateDist`) |
| **Direção** | Adiantado = cruzada, no tempo = centro, atrasado = paralela. A tela mira o quique (`aimShot`) |
| **Força** | Pico de rotação mapeado pela calibração → profundidade e velocidade |
| **Lado** | O jogo escolhe o golpe pedido pela posição da bola (`chooseSide`, com histerese) e mostra a etiqueta FOREHAND/BACKHAND acima do boneco, que trava quando a bola passa a rede. O celular lê o lado pelos moldes da calibração ([ADR 0004](../docs/decisoes/0004-lado-por-moldes-da-calibracao.md)). Lado errado sai fraco e alto; leitura incerta não é punida |
| **Backswing** | O celular espera 120 ms antes de enviar cada golpe. Se um giro oposto e mais forte começar nesse tempo, ele substitui o primeiro (a preparação) |

**Régua de timing:** enquanto a bola vem, o marcador anda com ela (cinza · azul · verde · laranja). No golpe, congela onde ele caiu.

Todos os valores ajustáveis ficam em [`src/screen/tuning.ts`](src/screen/tuning.ts). Nenhum foi medido com mais de 1 jogador.

### Celular

Telas de calibração, menu (Parede, Treino com alvos, Partida vs CPU, Testar golpes, Recalibrar, Como jogar), jogo e **teste de golpes** (séries declaradas de forehand/backhand com placar de acerto do lado). O perfil fica salvo no celular.

## Teclas no PC

| Tecla | Ação |
|---|---|
| `ESPAÇO` / `Z` | Forehand / backhand forte. Com `OPTION/ALT` = médio; com `SHIFT` = fraco. Clique = forehand forte |
| `1` `2` `3` | Parede · Treino com alvos · Partida vs CPU (ou clicar no modo, no menu do PC) |
| `R` | Reinicia o modo, com confirmação (`Enter`/`R` confirma, `Esc` cancela) |
| `H` | Modal **Como jogar**. Abre sozinho uma vez, ao chegar ao menu. Com ele aberto, `ESC` só fecha o modal |
| `M` | Liga/desliga o som (efeitos sintetizados) |
| `ESC` | Menu |
| `N` | Próxima lição (treino) |
| `D` | Depuração: offset, latência, força, lado esperado × recebido e onde a régua estava no início, pico e fim do golpe |

A barra de baixo muda com a fase: no menu, "Escolha o modo no celular ou aqui" e `H`; jogando, o nome do modo e `ESC` · `R` · `H` · `M`.

## Onde fica cada coisa

| Arquivo / pasta | O que é |
|---|---|
| `screen.html` / `controller.html` | Tela do PC e tela do celular |
| `public/index.html` | Home do deploy: redireciona ao simulador do AirConsole |
| `src/shared/` | Contratos de mensagens e textos compartilhados |
| `src/net/link.ts` | Conexão (`sendSwing` / `onSwing`) sobre o AirConsole |
| `src/controller/rotation.ts`, `detector.ts` | Velocidade de rotação e detector de pico do golpe |
| `src/controller/calibration.ts` | Calibração (mão, moldes, força) e leitura do golpe |
| `src/controller/swing-test.ts` | Modo de teste de golpes |
| `src/screen/main.ts` | Cena, loop do jogo, golpe do jogador |
| `src/screen/game.ts` | Estado (`calib → menu → playing`) e quem controla o jogador |
| `src/screen/shot.ts` | Resolução do golpe: timing, direção, força, lado |
| `src/screen/tuning.ts` | **Todos os valores ajustáveis** |
| `src/screen/physics.ts` | Física da bola, mira (`aimShot`), parede |
| `src/screen/modes/` | `wall.ts`, `targets.ts`, `match.ts`, `cpu-demo.ts` e a interface `mode.ts` |
| `src/screen/score.ts` | Placar da partida |
| `src/screen/timing-bar.ts` | Régua de timing ao vivo |
| `src/screen/side-cue.ts` | Etiqueta FOREHAND/BACKHAND acima do jogador |
| `src/screen/help.ts`, `help.css`, `hint-bar.ts` | Modal Como jogar e barra de baixo |
| `src/screen/restart.ts` | Confirmação do `R` |
| `src/screen/audio.ts` | Sons sintetizados (Web Audio) |
| `src/screen/clock.ts`, `debug.ts` | Relógio do servidor e overlay de depuração |
| `src/screen/court.ts`, `character.ts` | Quadra e personagem |
| `test/` | Testes (vitest) |

## Se algo der errado

| Sintoma | O que fazer |
|---|---|
| Simulador abre um Pong ("Only 2 players can play") | O login perdeu o `#debug:`. Já logado, abra o link de novo |
| Sem som | Clicar uma vez na tela do PC (o navegador só libera áudio depois de um clique ou tecla). Conferir `M` |
| Celular conectado, mas nada acontece no PC | Mexer o celular ou tocar num botão: quem age assume o jogador. No simulador, o controle virtual também conta |
| Deploy da Vercel falha com `vite: command not found` | O Root Directory não está em `game` |
| Túnel responde 502 | O servidor local não está na 4174. Conferir o Terminal 1 |
| `Port 4174 is already in use` | Já há um servidor rodando. `lsof -i :4174` acha o processo |
| A tela parou de carregar (túnel) | O túnel caiu. Rodar `npm run tunnel` de novo e usar a **nova** URL |
| Golpe no laranja julgado como adiantado | Problema conhecido, causa não confirmada (provável: preparação lida como golpe). Abrir o `D` e ver a linha "régua no movimento" |
