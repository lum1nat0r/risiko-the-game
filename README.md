# Risiko

A hot-seat Risiko (Risk) implementation built with Blood.

## Running

```sh
blood run --release
```

Then open http://localhost:8080 in a browser.

## Features

- 2-6 players, hot-seat (pass device)
- Full official rules: setup, reinforcement, attack, fortify, card trading
- Secret mission mode
- Optional server-side dice with confirmation step
- Save/Load game state as JSON
- Debug scenarios for quick testing

## Known Limitations

### Mission visibility
When mission mode is enabled, all players' secret missions are included
in the GameState JSON sent to the client on every API response. The
hot-seat privacy screen prevents casual viewing, but any player can
inspect the JSON via browser dev tools to see other players' missions.
Server-side mission storage would be needed to fully hide missions.

### No AI opponents
The game requires all players to be present on the same device.

### No networked multiplayer
The server is stateless — each request carries the full game state.
There are no rooms, lobbies, or persistent games.

### 2-player variant
The official 2-player rules use a third neutral army. This
implementation gives both players 40 armies each without a neutral player.
