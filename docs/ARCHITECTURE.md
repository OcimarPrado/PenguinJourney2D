# Arquitetura técnica

## Visão geral

O projeto utiliza HTML, CSS e JavaScript sem framework principal.
A renderização do jogo é feita em Canvas 2D.

## Arquivos principais

- `index.html`: estrutura da interface e carregamento dos recursos.
- `style.css`: estilos da interface, HUD, overlays e telas.
- `script.js`: estado do jogo, renderização, física, progressão,
  áudio, controles, persistência e monetização simulada.

## Fases modulares

Cada fase possui diretório próprio:

`src/fases/fase-NN/`

Arquivos:
- `level.js`: configuração da fase.
- `level.css`: espaço para estilos específicos da fase.

As configurações são reunidas em `window.PENGUIN_LEVELS`.
O script principal ordena as fases pelo campo `id`.

## Recursos gráficos

As ilustrações dos cartões ficam em:

`assets/levels/level-01.webp` até `level-10.webp`.

O cenário de gameplay é desenhado no Canvas.
A demonstração animada da tela inicial possui lógica própria.

## Persistência

O progresso é armazenado localmente no navegador por meio
de `localStorage`.

Chave atual:

`penguin_ascent_ptbr_v5`

Não há backend nem sincronização remota confirmados.

## Monetização

O objeto `AdBridge` centraliza chamadas relacionadas a anúncios.

No estado auditado, a continuação recompensada é simulada.
A presença de uma verificação de Capacitor/AdMob não significa
que o SDK esteja integrado ou que anúncios reais estejam ativos.

## Validações de desenvolvimento

Verificar sintaxe JavaScript:

`node --check script.js`

Verificar espaços e erros básicos no diff:

`git diff --check`

Executar também testes manuais no navegador após mudanças
de interface, física ou gameplay.
