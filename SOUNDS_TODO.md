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

## Kategorie 2: UI-Feedback (OFFEN)
| # | Event | Sound-Idee |
|---|---|---|
| 15 | Ungültige Aktion (success: false) | Error-Blep / tiefes "Uh-uh" |
| 16 | Gebiet auswählbar (Hover über gültigem Ziel) | Ganz leises Tick (optional, abschaltbar) |
| 17 | Gebiet ausgewählt (Klick auf eigenes Gebiet) | Auswahl-Klick |
| 18 | Modal öffnen (Karten, Mission, Würfel) | Dezentes "Aufpoppen" |
| 19 | Modal schließen | Dezentes "Zuklickern" |
| 20 | Warnung (must_trade, must_trade_now) | Attention-Ton (zweimal piepen) |
| 21 | Undo (undoLastAction) | Rückwärts-Spul-Ton |
| 22 | Speichern/Laden | Kurzbestätigungs-Ton |

## Kategorie 3: Ambient & Musik (OFFEN)
| # | Event | Idee |
|---|---|---|
| 23 | Hintergrundmusik | Dezente, schleifende Strategie-Musik (Loop), lautstärke-reduziert |
| 24 | Anspannungs-Musik beim Würfeln | Kurzer Tension-Buildup vor dem Würfelergebnis |
| 25 | Sieg-Musik | Epischer Abschluss-Track beim GameOver |

## TechnischeNotizen
- Web Audio API (AudioContext) für synthetisierte Sounds — keine externen Dateien
- Mute-Button im Header ist Pflicht
- Kategorie 1 ಹucks in sendAction() based on action type + data.success
