# Estado do projeto — 04/12/2026

## Visão geral

Penguin Ascent é um jogo Canvas 2D de escalada vertical.
O projeto possui dez fases configuradas em arquivos separados,
interface inicial, seleção de fases, sistema de progressão e
salvamento local.

## Implementado

- Tela inicial aprovada.
- Demonstração animada de fundo na tela inicial.
- Seleção visual de dez fases.
- Ilustrações WebP individuais para as dez fases.
- Configurações próprias de altura, densidade de peixes e plataformas.
- HUD de vidas, cristais, tempo e pontuação da fase.
- Sistema de obstáculos, dano, escudo e itens.
- Coleta de peixes com combo de pontuação.
- Bônus de tempo ao concluir a fase.
- Conversão de pontos em diamantes a cada 1.000 pontos.
- Persistência do excedente de pontos em `scoreRemainder`.
- Registro da altura-alvo concluída, melhor tempo e estrelas por fase.
- Registro persistente de recompensa por coleta perfeita.
- Salvamento local usando `localStorage`.
- Controles de música, efeitos e opções de jogabilidade.

## Parcial ou com divergências

### Coleta perfeita

A lógica de conclusão verifica se todos os peixes foram coletados
e registra a recompensa por fase em `perfectFishRewardsClaimed`.
A recompensa de um diamante é concedida uma única vez por fase.

Entretanto, a apresentação detalhada do resultado e o destaque
de coleta perfeita estão limitados à Fase 1.

### Estrelas

A Fase 1 utiliza:
- 1 estrela: menos de 50%.
- 2 estrelas: a partir de 50%.
- 3 estrelas: a partir de 75%.

Nas fases 2 a 10, o código utiliza 35% como limite de duas estrelas.
Isso diverge da regra definida para o projeto, que estabelece 50%.

### Continuação por anúncio

Existe uma camada chamada `AdBridge`, mas o anúncio recompensado
atual é simulado com `setTimeout` e sempre retorna recompensa válida.

A continuação está limitada a uma vez por tentativa por meio de
`continueUsed`.

A função `rescueFromFall()` restaura no mínimo três vidas, enquanto
a decisão aprovada para o projeto é restaurar cinco vidas.

### Tela de derrota

Existem estados e interface para derrota por vidas ou queda.
Porém, os fluxos auditados de perda de todas as vidas chamam
`startLevel()` imediatamente, reiniciando a fase.
O fluxo precisa ser corrigido para apresentar a tela de derrota.

## Não implementado

- Pontuação total histórica persistente do jogador.
- Recorde de pontuação por fase.
- Corações extras coletáveis aos chegar a três e uma vida.
- Continuação ilimitada por anúncios efetivamente concluídos.
- Integração real com provedor de anúncios.
- Perfil com apelido escolhido pelo jogador e ID único automático.
- Backend para armazenar e validar pontuações.
- Ranking global.
- Progresso de coletas perfeitas 0/10 na interface.
- Aviso antecipado sobre a fase bônus.
- Desbloqueio da fase bônus após dez coletas perfeitas.
- Implementação da fase bônus.

## Validação técnica

Na auditoria de 04/12/2026:
- `node --check script.js`: aprovado.
- `git diff --check`: aprovado.

Essas verificações não substituem testes completos de jogabilidade.

## Persistência atual

Chave local: `penguin_ascent_ptbr_v5`.

Dados persistidos incluem:
- Fase desbloqueada.
- Diamantes.
- Altura-alvo concluída, recordes de estrelas e melhor tempo.
- Recompensas de coleta perfeita.
- Saldo excedente de pontos.
- Itens equipados.
- Preferências de áudio e controles.

O projeto ainda não possui sincronização de progresso entre dispositivos.
