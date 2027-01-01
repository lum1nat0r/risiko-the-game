# Sounds & Effekte — TODO

## Kategorie 1: Spielaktionen (ERLEDIGT — VOLLVERSION)

### Sound-Dateien (14 WAVs in web/sounds/)
Generiert via Node-Skript (16-bit PCM, 44.1kHz):
place-claim, place-army, trade-cards, start-attack, dice-roll, attack-win, attack-lose, conquer, fortify, end-turn, player-change, eliminated, victory, error

### 3D-Würfel-Animation
CSS 3D Transforms (Dice3D-Modul in game.js):
- Würfel fliegen über den Screen, rotieren, landen mit Bounce
- Zeigen echte Würfelwerte (Pips)
- Angreifer=rot, Verteidiger=blau

### Partikel-System
Canvas-Overlay (Particles-Modul in game.js):
- conquest(): Explosion in Spielerfarbe bei Eroberung
- impact(): Funken bei Würfel-Einschlag
- puff(): Kleine Wolke bei Arme-Platzierung
- confetti(): Konfetti-Regen bei Sieg

### Server (src/server.blood)
- 14 neue Routen für /sounds/*.wav
- serve_binary() für binäre WAV-Auslieferung (audio/wav)

### Verifiziert
- blood check: OK
- blood test: 39/39 passed
- node --check game.js: OK

## Kategorie 2: UI-Feedback (ERLEDIGT)

Alle Sounds synthetisiert via Web Audio API (Oszillatoren) in der Sound-Modul in game.js — keine externen Dateien nötig. Ein "tone()"-Helper erzeugt Frequenzen mit optionalem Slide.

| # | Event | Umsetzung | Wo |
|---|---|---|---|
| 15 | Ungültige Aktion (success: false) | error.wav (existierte bereits) | playActionEffects() |
| 16 | Gebiet auswählbar (Hover) | uiTick() — 2400Hz Square, 30ms, sehr leise | drawTerritory() mouseenter |
| 17 | Gebiet ausgewählt | uiSelect() — 700→350Hz Sink | handleAttackSelect(), handleFortifySelect() |
| 18 | Modal öffnen | modalOpen() — 300→600Hz Rise | alle open*Modal() + showNotif() |
| 19 | Modal schließen | modalClose() — 600→250Hz Fall | alle close*Modal() + Submit/Cancel-Handler |
| 20 | Warnung (must_trade) | warning() — 2x 880Hz Square-Beep | renderFooter() |
| 21 | Undo | undo() — 900→180Hz Sawtooth-Rewind | undoLastAction() |
| 22 | Speichern/Laden | confirm() — 660Hz + 990Hz Doppelton | saveGame(), loadGame() |

### Verifiziert
- node --check game.js: OK
- blood check: OK
- blood test: 39/39 passed

## Kategorie 3: Ambient & Musik (TEILWEISE ERLEDIGT)

| # | Event | Status | Umsetzung |
|---|---|---|---|
| 23 | Hintergrundmusik | Entfernt | — |
| 24 | Anspannungs-Musik beim Würfeln | Entfernt | — |
| 25 | Sieg-Musik | ERLEDIGT | fanfare() — C-E-G-C Melodie + C-Dur Schlussakkord, GameOver-Transition in playActionEffects() |

### Verifiziert
- node --check game.js: OK
- blood check: OK
- blood test: 39/39 passed

## TechnischeNotizen
- Web Audio API (AudioContext) für synthetisierte Sounds — keine externen Dateien
- Mute-Button im Header ist Pflicht
- Kategorie 1 ಹucks in sendAction() based on action type + data.success
