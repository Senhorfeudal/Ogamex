# Velocidade do Universo (Speed)

Referência sobre o multiplicador global de velocidade do Ogamex Pro.

## Resumo

"Speed" é um multiplicador global guardado no estado do universo, no servidor.
Ele acelera a produção de recursos e encurta a duração de construções,
pesquisas, naves/defesas e viagens de frota.

A velocidade **não fica no navegador** (localStorage) nem no save do cliente:
ela faz parte do estado do universo persistido em JSON no servidor.

## Valores suportados

| Valor | Efeito          |
| ----- | --------------- |
| 10x   | Universo lento  |
| 60x   | Padrão          |
| 300x  | Universo rápido |

- Lista oficial: `UNIVERSE_SPEEDS` em `src/shared/ogame_catalog.ts`.
- Padrão: `DEFAULT_UNIVERSE_SPEED = 60`.
- Valores fora da lista (incluindo `NaN`) são normalizados para 60 por
  `normalizeUniverseSpeed`.

Para adicionar um valor novo, altere `UNIVERSE_SPEEDS`: a interface e o
servidor usam a mesma lista.

## O que a velocidade afeta

| Sistema                                | Onde é aplicada                                              |
| -------------------------------------- | ------------------------------------------------------------ |
| Produção de metal/cristal/deutério/DM  | `computePlanetRates`, a cada tick e a cada snapshot          |
| Tempo de construção de edifícios       | `getBuildingBuildDurationMs`, no início da obra              |
| Tempo de pesquisa                      | `getResearchDurationMs`, no início da pesquisa               |
| Tempo de naves e defesas               | `getUnitBuildDurationMs`, ao entrar na fila do hangar        |
| Tempo de viagem de frota               | `computeFlightMetrics`, no despacho                          |

## O que ela não faz

- Não altera retroativamente filas e timers já iniciados. Ao mudar de 60x para
  300x, uma construção em andamento termina na data original; a próxima já usa
  300x.
- Não muda custos, capacidades de carga, combate ou requisitos.
- Não é por jogador: é um valor único do universo/servidor. Como o jogo é
  offline (uma instância por jogador), esse é o comportamento esperado. Se um
  dia virar multiplayer compartilhado, o endpoint deve ser restrito a um
  administrador.

## Como alterar

### Pela interface

No topo da tela, os botões `10x`, `60x` e `300x` chamam:

```
POST /api/ogame/speed
Content-Type: application/json
X-Meadow-Client: 1

{ "speed": 300 }
```

A resposta é o snapshot atualizado, com `ok: true` e `universeSpeed`.

### Direto na API

```bash
curl -i -X POST http://127.0.0.1:3000/api/ogame/speed \
  -H 'content-type: application/json' \
  -H 'x-meadow-client: 1' \
  -H 'origin: http://127.0.0.1:3000' \
  -c cookies.txt -b cookies.txt \
  -d '{"speed":300}'
```

O endpoint exige a mesma proteção CSRF das demais mutações e a identidade de
visitante (cookie/token), como todas as rotas `/api/ogame/*`.

## Onde o valor fica e como é persistido

1. O valor vive em `PersistedUniverse.universeSpeed`
   (`src/ogame_universe.ts`), dentro do `OgameUniverseStore`.
2. O seed cria o universo com `DEFAULT_UNIVERSE_SPEED`.
3. `setUniverseSpeed` valida, aplica e agenda a persistência.
4. Todo o estado (jogadores, planetas, frotas e a velocidade) é serializado em
   um único JSON:
   - `WORLD_STATE_PATH`, se definido; senão
   - `data/universe.json` na raiz do projeto.
5. Ao iniciar, `loadOrSeed` relê esse JSON e restaura a velocidade.
6. `getSnapshot` envia `universeSpeed` ao cliente; a interface usa esse valor
   para marcar o botão ativo e calcular durações e estimativas.

## Persistência e jogo offline

Por padrão o estado é salvo em `data/universe.json`, na raiz do projeto. A pasta
`data/` já está no `.gitignore`, então o save não vai para o repositório e
sobrevive a reinícios do servidor/app.

Para usar outro local, defina `WORLD_STATE_PATH`:

```bash
# desenvolvimento
WORLD_STATE_PATH=/root/projects/Ogamex/data/universe.json npm run dev

# produção
WORLD_STATE_PATH=/caminho/persistente/universe.json npm start
```

O arquivo antigo em `/tmp/ogamex_pro_universe_v1.json` não é lido por padrão.
Se você tiver um save lá e quiser mantê-lo, copie manualmente para
`data/universe.json` antes de iniciar.

Se o diretório configurado não puder ser criado ou escrito (por exemplo, um
filesystem somente leitura no Cloud Run), o servidor volta automaticamente para
`/tmp/ogamex_pro_universe_v1.json`.

Observação: o servidor não carrega `.env` automaticamente (`tsx server.ts`).
As variáveis precisam vir do ambiente do processo (shell, systemd, Docker,
Cloud Run etc.) ou ser passadas com `--env-file`.

## Referências de código

- `src/shared/ogame_catalog.ts` — `UNIVERSE_SPEEDS`,
  `DEFAULT_UNIVERSE_SPEED`, `normalizeUniverseSpeed`, `computePlanetRates`,
  `computeFlightMetrics`.
- `src/ogame_universe.ts` — `PersistedUniverse`, `createSeedUniverse`,
  `setUniverseSpeed`, `getSnapshot`, `loadOrSeed`.
- `server.ts` — rota `POST /api/ogame/speed`.
- `src/client/App.tsx` — botões de velocidade e uso de
  `snapshot.universeSpeed`.
