# Penguin Ascent

Jogo de escalada vertical 2D desenvolvido com HTML, CSS e JavaScript,
utilizando Canvas para renderização.

## Estado atual

- Tela inicial e demonstração animada de fundo.
- Seleção visual de 10 fases.
- Configurações individuais para cada fase.
- Sistema de vidas, obstáculos, peixes e itens.
- Pontuação por coleta de peixes e bônus de tempo.
- Conversão de pontos em diamantes ao concluir fases.
- Salvamento local de progresso, recordes e preferências.
- Ilustrações individuais para as dez fases.

O projeto está em desenvolvimento. Alguns sistemas planejados, como
ranking global, perfil de jogador, fase bônus e anúncios reais,
ainda não estão implementados.

## Tecnologias

- HTML5
- CSS3
- JavaScript
- Canvas 2D
- localStorage

## Estrutura

- `index.html`: estrutura e interface.
- `style.css`: estilos e apresentação.
- `script.js`: lógica principal do jogo.
- `src/fases/`: configurações e recursos específicos das fases.
- `assets/levels/`: ilustrações das fases.
- `docs/`: documentação técnica e planejamento.

## Documentação

- [Estado atual](docs/STATUS.md)
- [Gameplay e regras](docs/GAMEPLAY.md)
- [Arquitetura](docs/ARCHITECTURE.md)
- [Roadmap](docs/ROADMAP.md)
- [Histórico](docs/CHANGELOG.md)

## Executar

Abra `index.html` em um navegador compatível. Para testar recursos
que dependem de carregamento local de arquivos, utilize um servidor
HTTP local.

## Observação

Este README descreve o estado auditado em 04/12/2026.
Consulte a documentação antes de considerar qualquer funcionalidade
planejada como concluída.
