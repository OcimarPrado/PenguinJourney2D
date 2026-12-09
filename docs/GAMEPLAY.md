# Gameplay e regras

## Estrutura das fases

O jogo possui dez fases com alturas-alvo crescentes:

| Fase | Nome interno | Altura |
|---|---|---:|
| 1 | Encosta Gelada | 400 m |
| 2 | Geleira Azul | 550 m |
| 3 | Fendas do Vento | 700 m |
| 4 | Cavernas de Cristal | 850 m |
| 5 | Penhasco da Tempestade | 1.000 m |
| 6 | Crepúsculo Polar | 1.150 m |
| 7 | Aurora Boreal | 1.300 m |
| 8 | Pico das Avalanches | 1.450 m |
| 9 | Estratosfera Congelada | 1.650 m |
| 10 | Cume Celestial | 2.000 m |

Os nomes exibidos nos cartões de seleção podem ser diferentes
dos nomes internos dos arquivos de fase.

## Vidas

- O jogador começa com cinco vidas.
- Dano por obstáculos e ataques reduz uma vida.
- Escudo pode absorver um dano.
- O sistema de corações extras ainda será implementado.

## Peixes e combo

A pontuação por peixe segue o combo:

| Combo | Pontos |
|---|---:|
| 1 | 25 |
| 2 | 50 |
| 3 | 75 |
| 4 | 100 |
| 5 ou mais | 125 |

O combo é reiniciado quando um peixe não é coletado e sai pela
parte inferior da tela.

## Pontuação e diamantes

Cada fase começa com pontuação própria igual a zero.

Ao concluir uma fase:
1. É calculado o bônus de tempo.
2. O bônus é somado à pontuação da fase.
3. A pontuação é somada ao excedente anterior.
4. Cada 1.000 pontos concedem um diamante.
5. O excedente permanece salvo para a próxima conversão.

Fórmula conceitual:

`diamantes = floor((excedente anterior + pontos da fase) / 1000)`

O restante é salvo em `scoreRemainder`.

A pontuação total histórica do jogador ainda não está implementada.

## Bônus de tempo

O bônus máximo é de 300 pontos.

O tempo de referência é de dez segundos para cada 100 metros
da altura-alvo da fase.

- Até o tempo de referência: 300 pontos.
- Entre uma e duas vezes o tempo de referência: bônus decrescente.
- A partir do dobro do tempo: zero pontos.

## Estrelas

Regra definida para todas as fases:

- Menos de 50% dos peixes: 1 estrela.
- De 50% até menos de 75%: 2 estrelas.
- A partir de 75%: 3 estrelas.

A implementação atual das fases 2 a 10 ainda utiliza 35%
como limite de duas estrelas e precisa ser corrigida.

## Coleta perfeita

Coleta perfeita significa capturar todos os peixes disponíveis
na fase.

A recompensa definida é um diamante adicional, uma única vez
por fase. O registro é persistido em `perfectFishRewardsClaimed`.

A apresentação visual completa ainda precisa ser estendida
para todas as fases.

## Continuação

Decisão aprovada:
- Após um anúncio recompensado validado, restaurar cinco vidas.
- Continuar na mesma fase.
- Preservar pontuação e progresso da tentativa.
- Permitir novas continuações enquanto houver anúncios válidos.

A implementação atual é apenas uma simulação e não atende
a essas regras.

## Fase bônus

Regra planejada:
- Completar as dez fases.
- Obter coleta perfeita em cada uma.
- Desbloquear a fase bônus após o Cume Celestial.

O sistema ainda não foi implementado.
