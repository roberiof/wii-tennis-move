# 02 — Plano de projeto

## Stack

Proposta: AirConsole para conexão e sensores, Three.js para o jogo, tudo em TypeScript com Vite. Sem servidor próprio. **Adoção do AirConsole condicionada ao POC 01** ([ADR 0003](decisoes/0003-airconsole-condicionado-ao-poc.md)).

| Camada | Escolha | Por quê |
|---|---|---|
| Linguagem | TypeScript | Domínio do time |
| Build | Vite, gerando `screen.html` e `controller.html` na raiz | O AirConsole carrega esses dois arquivos da URL do jogo |
| Conexão e sensores | API JS do AirConsole | Conexão, código de sala e sensores prontos |
| Render | Three.js | Câmera atrás do jogador e altura da bola (lob) pedem 3D; tela dividida com viewport/scissor |
| Física | Própria: gravidade, quique, rede | Física de uma bola só; engine seria excesso |
| Controle | TS puro | UI mínima |
| Tipos compartilhados | Pasta `shared` | Tela e controle falam o mesmo contrato |
| Testes em rede | Cloudflare Tunnel (`npm run tunnel`) | Recomendado pela doc do AirConsole para redes com isolamento (universidade); usado para testar mudanças locais com o celular |
| Hospedagem | Vercel, deploy automático da `main` | Endereço fixo: https://wii-tennis-move.vercel.app ([ADR 0005](decisoes/0005-hospedagem-na-vercel.md)) |

Versões de bibliotecas: no [`game/package.json`](../game/package.json) (Three.js 0.170, Vite 5.4, TypeScript 5.6.3, Vitest 2.1.9).

### Plano B sem AirConsole

Servidor Node com WebSocket (Socket.IO) hospedado em São Paulo e controle servido por HTTPS usando `DeviceMotionEvent`. A lógica do jogo não muda.

A conexão fica atrás de uma **interface própria** (`sendSwing` / `onSwing`) desde o início, para a troca ser barata.

### Em aberto

- Alguém do time tem experiência com Three.js? Se não, avaliar 2D com perspectiva falsa (a física continua 3D).
- Hospedagem do plano B (provedor): [a definir].

## Arquitetura

A tela (PC) roda o jogo e decide tudo. Cada celular detecta o próprio swing e envia **um evento por golpe**.

### Fluxo de um golpe

1. O controle recebe `onDeviceMotion` no intervalo configurado.
2. O detector local encontra o pico de rotação e calcula força e lado (efeito: S6).
3. O controle envia `{ type: "swing", power, side, peak, calibrated, t, sideMargin }` para a tela, com `t` = instante do pico no relógio do servidor (`getServerTime()`).
4. A tela compara `t` com o instante em que a bola cruza a linha de contato e resolve o acerto (janela de −350 a +250 ms, S3).
5. A tela atualiza a física e, no acerto, manda `vibrate` para aquele celular.

```
Celular (controller)                         PC (screen)
  onDeviceMotion ─▶ detector ─▶ sendSwing ──▶ onSwing ─▶ resolve acerto (t x bola)
                                                 │
                         vibrate ◀───────────────┘ (no acerto)
```

### Pastas previstas do jogo

| Pasta | Conteúdo |
|---|---|
| `screen/` | Cena, física, regras, CPU, modos |
| `controller/` | Detector, calibração, UI mínima |
| `shared/` | Tipos das mensagens |
| `net/` | Interface de conexão (`sendSwing` / `onSwing`), implementações AirConsole e plano B |

### Calibração

Na entrada: mão, 3 forehands e 3 backhands (moldes do lado), um swing forte e um fraco (limiares do aparelho). Detalhes em [`01-game-design.md`](01-game-design.md#calibração).

## Cronograma

Atualizado em 04/dez/2026. **Entrega final: sex 04/dez/2026.** Checkpoints com o professor: **sex 20/nov** e **sex 27/nov**.

### O que já foi feito

Fonte: histórico do Git (`origin/main`). Mostra só quem fez o commit; trabalho fora do repositório (slides, testes, reuniões) não aparece aqui.

| Entrega | Data | Quem (commit) | O que entrou |
|---|---|---|---|
| Planejamento | 12/out | Antonio Robério | Contexto, game design, plano, pesquisa AirConsole, premissas P1–P14, ADRs 0001–0003, escopo do POC 01 |
| S1 — POC 01 | 16/out | Mateus Ataide | Plano A (AirConsole): detector, modo demo, gráficos, CSV, roteiro de teste |
| S2 — Jogo base | 22/out | Toni Cabral Amorim | Quadra 3D, física, personagem, movimento automático; validação do POC 01 (ADR 0003 aceito) |
| S3 — Golpe | 06/nov | Gabriel Ayres | Golpe completo, calibração, moldes do lado (ADR 0004), Parede, Treino com alvos, modo de teste, 203 testes |

### Até a entrega

O plano original previa 8 semanas (S1–S8). Restam ~3 semanas para S4–S8. A proposta abaixo junta as semanas por marco e **corta escopo** (ver P14 em [`04-premissas.md`](04-premissas.md)). Os cortes são proposta, a confirmar com o time.

| Marco | Entrega | Critério de pronto | Responsáveis |
|---|---|---|---|
| **Checkpoint 1 — sex 20/nov** (antiga S4) | Saque; regras e placar (formato curto); CPU básica que erra; Paredão com recorde; medir latência p50/p95 (P8) | Partida single completa contra a CPU, do saque ao fim | [a definir] |
| **Checkpoint 2 — sex 27/nov** (antiga S5 + teste) | Multiplayer 1v1 com tela dividida; primeiro teste com colegas; medir lado (P2) em Android e com mais pessoas | Duas pessoas jogam uma partida inteira | [a definir] |
| **Entrega — sex 04/dez** (antigas S7 e S8) | Sons, instruções na tela, ajuste da curva de força; testes com pessoas de fora; correções; documentação; demo | Pessoa de fora joga sem explicação verbal; demo roda do início ao fim | [a definir] |

**Cortes propostos (antiga S6):**
- **Torneio:** cortado.
- **Efeitos (topspin, slice, lob):** só se sobrar tempo depois do Checkpoint 2. É a premissa de maior risco do sensor (P4, nunca testada).

**Decisões do Checkpoint 1** (saque, formato, regras): tomadas na implementação de 27/nov. Ver [`01-game-design.md`](01-game-design.md).

### Situação na entrega (04/dez/2026)

Tudo na `main` e no ar em https://wii-tennis-move.vercel.app. Testes automatizados: 285 passando. Playtest com pessoas de fora: [a definir].

| Item | Situação |
|---|---|
| Partida vs CPU (saque, regras, placar, CPU que erra) | Implementado (27/nov) |
| Paredão com recorde e aceleração | Implementado (27/nov) |
| Sons | Implementado (27/nov) |
| Instruções na tela (modal Como jogar, barra de atalhos) | Implementado (27/nov) |
| Etiqueta do golpe pedido (FOREHAND/BACKHAND) acima do jogador | Implementado (27/nov) |
| Timing pela posição da bola em relação à raquete | Implementado (27/nov) |
| Régua de timing ao vivo, enquanto a bola vem | Implementado (27/nov) |
| Reiniciar com `R` e escolher o modo clicando no PC | Implementado (27/nov) |
| Publicação com endereço fixo (Vercel) | Implementado (04/dez, [ADR 0005](decisoes/0005-hospedagem-na-vercel.md)) |
| Golpe no laranja julgado como adiantado | Problema aberto. Causa provável (não confirmada): a preparação do golpe é lida como golpe. Duas correções tentadas em 27/nov pioraram o jogo e foram desfeitas; ficou só a espera de 120 ms no celular |
| Multiplayer 1v1 com tela dividida | Não implementado |
| Ajuste da curva de força | Não feito |
| Medir latência p50/p95 (P8) e lado em Android (P2) | Não feito |
| Teste com pessoas de fora | [a definir] |

#### Histórico: situação em 27/nov/2026

Na branch `checkpoint-27nov` (testes automatizados: 259 passando; playtest com celular: [a definir]):

| Item | Situação |
|---|---|
| Saque, regras, placar, CPU que erra (Partida vs CPU) | Implementado |
| Paredão com recorde e aceleração | Implementado |
| Sons | Implementado (antecipado da entrega final) |
| Celular real ignorado no simulador (controle virtual ocupava o jogador) | Corrigido: quem age assume |
| Medir latência p50/p95 (P8) | Pendente: precisa de celular (overlay `D`) |
| Multiplayer 1v1 com tela dividida | Não iniciado; candidato a corte |
| Medir lado (P2) em Android | Pendente |

> O slide 10 do acompanhamento descreve a S1 como "conexão celular ↔ PC (sala, QR code) e detector de swing em 2 a 3 celulares". Este plano trata a S1 como o POC 01; sala e QR code entram quando a camada de conexão for decidida.

## Riscos

| Risco | Como reduzimos |
|---|---|
| Intervalo do `device_motion` longo demais para o pico do swing | Medir no POC; plano B se insuficiente |
| Dados de giroscópio são ângulos, não velocidade | Derivar pela diferença entre amostras |
| Latência alta na rede da universidade | `getServerTime()`, bola lenta, janela generosa; ngrok |
| Limiares diferentes entre celulares | Calibração por jogador; testar iPhone e Android |
| Sentido forehand/backhand não confiável | Lado automático |
| Dependência do serviço do AirConsole na demo | Plano B atrás da mesma interface |
| Anúncios da versão gratuita na demo | Testar; pausar som em `onAdShow` |

Riscos adicionais levantados na revisão das premissas (ver [`04-premissas.md`](04-premissas.md)): escopo das 8 semanas (P14) e leitura de efeito pelo sensor (P4).

## Referências

- https://developers.airconsole.com/
- https://airconsole.github.io/airconsole-api/
- https://developers.airconsole.com/testing-your-game
- https://developers.airconsole.com/best-practices
- https://developers.airconsole.com/best-practices-for-web-games-on-airconsole
- https://github.com/AirConsole/airconsole-api/

