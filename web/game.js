// Risiko - Game Frontend

const BUILD_VERSION = '2024-dim-all-invalid';

window.addEventListener('error', (e) => {
    const msgEl = document.getElementById('message');
    if (msgEl) {
        msgEl.textContent = 'JS-Fehler: ' + e.message;
        msgEl.className = 'warning';
    }
});

let gameState = null;
let selectedTerritory = null;
let attackFrom = null;
let fortifyFrom = null;
let attackerDice = [];
let defenderDice = [];
let attackerDiceCount = 0;
let defenderDiceCount = 0;
let maxAttackerDice = 0;
let maxDefenderDice = 0;
let selectedCards = [];
let cardsRevealed = false;

const PHASE_NAMES = {
    "Setup": "Setup 1/2: Gebiete claimen",
    "SetupPlace": "Setup 2/2: Armeen verteilen",
    "Reinforce": "Verstärkung",
    "Attack": "Angriff",
    "Fortify": "Bewegung",
    "GameOver": "Spielende"
};

// Card symbol table (must match src/state.blood card_symbol)
// 0=Infanterie, 1=Kavallerie, 2=Artillerie, 3=Wild
const CARD_SYMBOLS = [0,1,0,1,2,0,1,2,0,0,1,2,0,2,1,2,0,1,2,2,0,1,2,0,1,2,0,1,1,2,0,1,2,0,1,2,0,1,2,0,1,2];
const SYMBOL_NAMES = ["Infanterie", "Kavallerie", "Artillerie", "Wild"];
const SYMBOL_SHORT = ["I", "K", "A", "W"];
const SYMBOL_COLORS = ["#3498db", "#27ae60", "#e74c3c", "#f39c12"];

const MISSIONS = [
    "18 Gebiete besetzen, auf jedem Gebiet mindestens 2 Armeen stationieren",
    "24 Gebiete besetzen (beliebig viele Armeen pro Gebiet)",
    "Alle roten Armeen vernichten (eigene Farbe gezogen? Dann: 24 Gebiete besetzen)",
    "Alle blauen Armeen vernichten (eigene Farbe gezogen? Dann: 24 Gebiete besetzen)",
    "Alle grünen Armeen vernichten (eigene Farbe gezogen? Dann: 24 Gebiete besetzen)",
    "Alle orangen Armeen vernichten (eigene Farbe gezogen? Dann: 24 Gebiete besetzen)",
    "Alle lila Armeen vernichten (eigene Farbe gezogen? Dann: 24 Gebiete besetzen)",
    "Alle türkisen Armeen vernichten (eigene Farbe gezogen? Dann: 24 Gebiete besetzen)",
    "Asien und Südamerika vollständig erobern",
    "Asien und Afrika vollständig erobern",
    "Nordamerika und Afrika vollständig erobern",
    "Nordamerika und Australien vollständig erobern",
    "Europa und Südamerika sowie einen dritten Kontinent nach Wahl erobern",
    "Europa und Australien sowie einen dritten Kontinent nach Wahl erobern",
];

function cardInfo(id) {
    if (id >= 42) return { id: id, territory: 255, symbol: 3 };
    return { id: id, territory: id, symbol: CARD_SYMBOLS[id] };
}

function tradeValue(setsTraded) {
    const table = [4, 6, 8, 10, 12, 15];
    if (setsTraded < 6) return table[setsTraded];
    return 15 + (setsTraded - 5) * 5;
}

function isValidSet(cards) {
    const wilds = cards.filter(c => c.symbol === 3).length;
    if (wilds > 0) return true;
    const s = cards.map(c => c.symbol);
    if (s[0] === s[1] && s[1] === s[2]) return true;
    if (s[0] !== s[1] && s[1] !== s[2] && s[0] !== s[2]) return true;
    return false;
}

document.addEventListener('DOMContentLoaded', () => {
    initSetupScreen();
    document.getElementById('new-game').addEventListener('click', () => location.reload());
    document.getElementById('dice-submit').addEventListener('click', submitDice);
    document.getElementById('dice-cancel').addEventListener('click', () => {
        document.getElementById('dice-modal').classList.add('hidden');
    });
    document.getElementById('dice-count-next').addEventListener('click', diceCountNext);
    document.getElementById('dice-back').addEventListener('click', () => {
        document.getElementById('dice-value-step').classList.add('hidden');
        document.getElementById('dice-count-step').classList.remove('hidden');
    });
    document.getElementById('fortify-submit').addEventListener('click', submitFortify);
    document.getElementById('fortify-cancel').addEventListener('click', () => {
        document.getElementById('fortify-modal').classList.add('hidden');
        sendAction({ EndFortify: null });
    });
    document.getElementById('cards-reveal').addEventListener('click', revealCards);
    document.getElementById('cards-hide').addEventListener('click', hideCards);
    document.getElementById('cards-close-cover').addEventListener('click', closeCardsModal);
    document.getElementById('trade-submit').addEventListener('click', submitTrade);
    document.getElementById('missions-info').addEventListener('click', openMissionsModal);
    document.getElementById('missions-close').addEventListener('click', () => {
        document.getElementById('missions-modal').classList.add('hidden');
    });
    document.getElementById('occupy-submit').addEventListener('click', submitOccupy);
    document.getElementById('mission-reveal-confirm').addEventListener('click', confirmMissionReveal);
    document.getElementById('mission-reveal-cancel').addEventListener('click', closeMissionView);
    document.getElementById('mission-hide').addEventListener('click', closeMissionView);
    document.getElementById('notif-modal').addEventListener('click', closeNotif);
    document.getElementById('claim-cancel').addEventListener('click', () => {
        document.getElementById('claim-modal').classList.add('hidden');
    });
    document.getElementById('claim-confirm').addEventListener('click', () => {
        document.getElementById('claim-modal').classList.add('hidden');
        sendAction("ClaimMission");
    });
    buildMissionsList();
});

// === Setup ===

function initSetupScreen() {
    const versionEl = document.getElementById('build-version');
    if (versionEl) versionEl.textContent = 'Build: ' + BUILD_VERSION;
    const countSelect = document.getElementById('player-count');
    countSelect.addEventListener('change', updatePlayerNameInputs);
    updatePlayerNameInputs();
    document.getElementById('start-game').addEventListener('click', startGame);
}

function updatePlayerNameInputs() {
    const count = parseInt(document.getElementById('player-count').value);
    const container = document.getElementById('player-names');
    container.innerHTML = '';
    for (let i = 0; i < count; i++) {
        const row = document.createElement('div');
        row.className = 'player-name-row';
        const dot = document.createElement('div');
        dot.className = 'player-color-dot';
        dot.style.background = PLAYER_COLORS[i];
        const input = document.createElement('input');
        input.type = 'text';
        input.placeholder = 'Spieler ' + (i + 1);
        input.value = 'Spieler ' + (i + 1);
        input.dataset.player = i;
        row.appendChild(dot);
        row.appendChild(input);
        container.appendChild(row);
    }
}

async function startGame() {
    const count = parseInt(document.getElementById('player-count').value);
    const names = [];
    const colors = [];
    for (let i = 0; i < count; i++) {
        const input = document.querySelector('input[data-player="' + i + '"]');
        names.push(input.value || ('Spieler ' + (i + 1)));
        colors.push(PLAYER_COLORS[i]);
    }
    const missionMode = document.getElementById('mission-mode').checked;
    const debug = parseInt(document.getElementById('debug-scenario').value);
    try {
        const response = await fetch('/api/new', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ player_names: names, player_colors: colors, mission_mode: missionMode, debug: debug })
        });
        const data = await response.json();
        if (data.success) {
            gameState = data.state;
            document.getElementById('setup-screen').classList.add('hidden');
            document.getElementById('game-screen').classList.remove('hidden');
            render();
            maybeShowNotif(null, gameState);
        } else {
            alert(data.message);
        }
    } catch (e) {
        alert('Fehler: ' + e.message);
    }
}

// === Rendering ===

function render() {
    if (!gameState) return;
    renderHeader();
    renderPlayerBar();
    renderBoard();
    renderFooter();
    checkGameOver();
    maybeForceTradeModal();
    maybeShowOccupyModal();
}

function renderHeader() {
    const player = gameState.players[gameState.current_player];
    const phase = gameState.phase;
    const cp = document.getElementById('current-player');
    cp.innerHTML = '';
    const dot = document.createElement('span');
    dot.className = 'player-color-dot';
    dot.style.background = player.color;
    cp.appendChild(dot);
    cp.appendChild(document.createTextNode(player.name));
    let phaseLabel = PHASE_NAMES[phase] || phase;
    if (phase === 'Setup') {
        const claimed = gameState.territories.filter(t => t.owner !== 255).length;
        phaseLabel += ' (' + claimed + '/42)';
    }
    document.getElementById('phase-indicator').textContent = phaseLabel;
    const armiesEl = document.getElementById('armies-available');
    if ((phase === 'Reinforce' || phase === 'Setup' || phase === 'SetupPlace') && player.armies_available > 0) {
        armiesEl.textContent = player.armies_available + ' Armeen';
        armiesEl.style.display = '';
    } else {
        armiesEl.style.display = 'none';
    }
}

function renderPlayerBar() {
    const bar = document.getElementById('player-bar');
    bar.innerHTML = '';
    for (const p of gameState.players) {
        const chip = document.createElement('div');
        chip.className = 'player-chip' + (p.id === gameState.current_player ? ' active' : '') + (p.eliminated ? ' eliminated' : '');
        const dot = document.createElement('span');
        dot.className = 'player-color-dot';
        dot.style.background = p.color;
        chip.appendChild(dot);
        const label = document.createElement('span');
        label.textContent = p.name + ' ';
        chip.appendChild(label);
        const cards = document.createElement('span');
        cards.className = 'card-count';
        cards.textContent = '' + p.cards.length + ' Karten';
        chip.appendChild(cards);
        if (gameState.phase === 'Setup' || gameState.phase === 'SetupPlace') {
            const armies = document.createElement('span');
            armies.className = 'army-count-chip';
            armies.textContent = ' ' + p.armies_available + ' übrig';
            chip.appendChild(armies);
        }
        bar.appendChild(chip);
    }
    const trade = document.createElement('div');
    trade.className = 'trade-value-chip';
    trade.textContent = 'Nächstes Set: ' + tradeValue(gameState.sets_traded) + ' Armeen';
    bar.appendChild(trade);
}

function renderBoard() {
    const svg = document.getElementById('board');
    svg.innerHTML = '';
    drawConnections(svg);
    for (const t of TERRITORIES) {
        drawTerritory(svg, t);
    }
}

function drawConnections(svg) {
    const drawn = new Set();
    for (const t of TERRITORIES) {
        const neighbors = getNeighbors(t.id);
        for (const nId of neighbors) {
            const key = [t.id, nId].sort().join('-');
            if (drawn.has(key)) continue;
            drawn.add(key);
            const n = TERRITORIES.find(x => x.id === nId);
            if (!n) continue;
            const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
            line.setAttribute('x1', t.cx);
            line.setAttribute('y1', t.cy);
            line.setAttribute('x2', n.cx);
            line.setAttribute('y2', n.cy);
            line.setAttribute('stroke', '#2a4a6a');
            line.setAttribute('stroke-width', '0.8');
            line.setAttribute('opacity', '0.25');
            svg.appendChild(line);
        }
    }
}

// Attack selection happens in two states: Reinforce with 0 armies left and
// Attack phase without an active attack (after cancel/conquest/attrition).
function isAttackSelecting() {
    if (!gameState || gameState.pending_move || gameState.must_trade_now || gameState.must_trade) return false;
    if (gameState.phase === 'Attack') return gameState.attack_from == null;
    if (gameState.phase === 'Reinforce') return gameState.players[gameState.current_player].armies_available === 0;
    return false;
}

// Dim every territory that is not a valid target right now. Dimming is the
// single visual language for "not clickable" (orange dashes were removed):
// - Setup: only neutral territories are valid
// - SetupPlace / Reinforce placement: only own territories are valid
// - attack selection, no source chosen: other players' territories dim
// - attack selection, source chosen: only attackable neighbors + source bright
// - active attack: only from/to bright
// - fortify: only valid targets + source bright
function isDimmed(territoryId) {
    if (!gameState) return false;
    const state = gameState.territories[territoryId];
    const cp = gameState.current_player;
    if (gameState.phase === 'Attack' && gameState.attack_from != null) {
        return territoryId !== gameState.attack_from && territoryId !== gameState.attack_to;
    }
    if (isAttackSelecting()) {
        if (attackFrom === null) {
            return state.owner !== cp;
        }
        return territoryId !== attackFrom && !(state.owner !== cp && areAdjacent(attackFrom, territoryId));
    }
    if (gameState.phase === 'Setup') return state.owner !== 255;
    if (gameState.phase === 'SetupPlace' || gameState.phase === 'Reinforce') return state.owner !== cp;
    if (gameState.phase === 'Fortify' && !gameState.fortify_used && gameState.fortify_from == null) {
        return !isValidFortifyTarget(territoryId) && territoryId !== fortifyFrom;
    }
    return false;
}

// Valid fortify targets: step 1 = own territories with >= 2 armies,
// step 2 = own territories adjacent to the chosen source.
function isValidFortifyTarget(territoryId) {
    if (!gameState || gameState.phase !== 'Fortify') return false;
    const state = gameState.territories[territoryId];
    const cp = gameState.current_player;
    if (gameState.fortify_used || gameState.fortify_from != null) return false;
    if (fortifyFrom === null) return state.owner === cp && state.armies >= 2;
    return state.owner === cp && territoryId !== fortifyFrom && areAdjacent(fortifyFrom, territoryId);
}

function drawTerritory(svg, t) {
    const state = gameState.territories[t.id];
    const owner = state.owner;
    const color = owner === 255 ? '#333' : gameState.players[owner].color;
    const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    g.setAttribute('class', 'territory');
    g.dataset.id = t.id;
    if (isDimmed(t.id)) {
        g.setAttribute('opacity', '0.3');
    }
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', t.path);
    path.setAttribute('fill', color);
    path.setAttribute('class', 'territory-border');
    path.setAttribute('stroke', 'rgba(0,0,0,0.45)');
    path.setAttribute('stroke-width', '1.2');
    path.setAttribute('stroke-linejoin', 'round');
    if (gameState && gameState.phase === 'Attack' && gameState.attack_from != null &&
        (t.id === gameState.attack_from || t.id === gameState.attack_to)) {
        path.setAttribute('stroke', '#e74c3c');
        path.setAttribute('stroke-width', '3');
    } else if (selectedTerritory === t.id || attackFrom === t.id || fortifyFrom === t.id) {
        path.setAttribute('stroke', '#fff');
        path.setAttribute('stroke-width', '2.5');
    }
    g.appendChild(path);
    const rot = t.rotation || 0;
    const fs = t.fontSize || 9;
    // Center name+count pair around (cx, cy)
    // Name slightly above center, count slightly below
    const nameY = t.cy - fs * 0.6;
    const countY = t.cy + fs * 0.8;
    const name = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    name.setAttribute('x', t.cx);
    name.setAttribute('y', nameY);
    name.setAttribute('class', 'territory-text');
    name.setAttribute('font-size', fs);
    if (rot !== 0) {
        name.setAttribute('transform', 'rotate(' + rot + ' ' + t.cx + ' ' + t.cy + ')');
    }
    name.textContent = t.name;
    g.appendChild(name);
    if (state.armies > 0) {
        const armies = document.createElementNS('http://www.w3.org/2000/svg', 'text');
        armies.setAttribute('x', t.cx);
        armies.setAttribute('y', countY);
        armies.setAttribute('class', 'army-count');
        armies.setAttribute('font-size', fs + 1);
        if (rot !== 0) {
            armies.setAttribute('transform', 'rotate(' + rot + ' ' + t.cx + ' ' + t.cy + ')');
        }
        armies.textContent = state.armies;
        g.appendChild(armies);
    }
    g.addEventListener('click', () => onTerritoryClick(t.id));
    svg.appendChild(g);
}

function renderFooter() {
    const msgEl = document.getElementById('message');
    const buttonsEl = document.getElementById('action-buttons');
    buttonsEl.innerHTML = '';
    const phase = gameState.phase;
    const player = gameState.players[gameState.current_player];
    msgEl.className = '';
    if (gameState.log.length > 0) {
        msgEl.textContent = gameState.log[gameState.log.length - 1];
    }
    if (phase === 'GameOver') return;

    // Mission mode: view + claim buttons
    if (gameState.mission_mode) {
        addButton(buttonsEl, 'Mission anzeigen', () => openMissionView(), 'btn-action btn-secondary');
        const activePhase = phase === 'Reinforce' || phase === 'Attack' || phase === 'Fortify';
        if (activePhase && !gameState.must_trade_now) {
            addButton(buttonsEl, 'Mission erfüllt!', () => openClaimModal(), 'btn-action btn-mission');
        }
        addButton(buttonsEl, 'Missionen', () => openMissionsModal(), 'btn-action btn-secondary');
    }

    if (phase === 'Setup') {
        const claimed = gameState.territories.filter(t => t.owner !== 255).length;
        msgEl.textContent = player.name + ': graues Gebiet anklicken — ' + claimed + '/42 verteilt, noch ' + (42 - claimed) + ' frei (' + player.armies_available + ' Armeen übrig)';
    } else if (phase === 'SetupPlace') {
        msgEl.textContent = player.name + ': JETZT eigenes Gebiet anklicken zum Verstärken (' + player.armies_available + ' Armeen übrig)';
    } else if (phase === 'Reinforce') {
        if (gameState.must_trade_now) {
            msgEl.textContent = 'Du musst zuerst Karten-Sets eintauschen!';
            msgEl.className = 'warning';
            addButton(buttonsEl, 'Karten eintauschen', () => openCardsModal(), 'btn-action btn-danger');
        } else if (gameState.must_trade) {
            msgEl.textContent = 'Du hast 5+ Karten: Du musst mindestens ein Set eintauschen!';
            msgEl.className = 'warning';
            addButton(buttonsEl, 'Karten (' + player.cards.length + ')', () => openCardsModal(), 'btn-action btn-danger');
        } else if (player.armies_available > 0) {
            msgEl.textContent = 'Platziere ' + player.armies_available + ' Armeen auf deinen Gebieten';
            addButton(buttonsEl, 'Karten (' + player.cards.length + ')', () => openCardsModal(), 'btn-action');
        } else {
            msgEl.textContent = 'Klicke dein Gebiet (min. 2 Armeen), dann ein Feindgebiet zum Angriff';
            addButton(buttonsEl, 'Karten (' + player.cards.length + ')', () => openCardsModal(), 'btn-action');
            addButton(buttonsEl, 'Zug beenden', () => sendAction("EndTurn"), 'btn-action');
        }
    } else if (phase === 'Attack') {
        if (gameState.attack_from != null) {
            msgEl.textContent = 'Angriff: ' + getTerritoryName(gameState.attack_from) + ' → ' + getTerritoryName(gameState.attack_to);
            addButton(buttonsEl, 'Würfeln', () => showDiceModal(), 'btn-action');
            addButton(buttonsEl, 'Anderes Gebiet angreifen', () => sendAction("CancelAttack"), 'btn-action');
            addButton(buttonsEl, 'Angriffsphase beenden', () => sendAction("EndAttack"), 'btn-action btn-danger');
        } else {
            msgEl.textContent = 'Wähle dein Gebiet (min. 2 Armeen), dann ein angrenzendes Feindgebiet';
            addButton(buttonsEl, 'Angriffsphase beenden', () => sendAction("EndAttack"), 'btn-action btn-danger');
        }
    } else if (phase === 'Fortify') {
        if (gameState.fortify_used) {
            msgEl.textContent = 'Bewegung durchgeführt. Zug beenden.';
            addButton(buttonsEl, 'Zug beenden', () => sendAction("EndTurn"), 'btn-action');
        } else if (gameState.fortify_from != null) {
            msgEl.textContent = 'Bewegung: ' + getTerritoryName(gameState.fortify_from) + ' → ' + getTerritoryName(gameState.fortify_to);
            addButton(buttonsEl, 'Truppen wählen', () => showFortifyModal(), 'btn-action');
        } else {
            msgEl.textContent = 'Optional: 1x Truppen zwischen eigenen Nachbargebieten verschieben';
            addButton(buttonsEl, 'Überspringen', () => sendAction("EndFortify"), 'btn-action');
            addButton(buttonsEl, 'Zug beenden', () => sendAction("EndTurn"), 'btn-action');
        }
    }
}

function addButton(container, text, onClick, className) {
    const btn = document.createElement('button');
    btn.textContent = text;
    btn.className = className || 'btn-action';
    btn.addEventListener('click', onClick);
    container.appendChild(btn);
}

// === Territory Interaction ===

function onTerritoryClick(territoryId) {
    if (!gameState) return;
    if (gameState.pending_move) return;
    const phase = gameState.phase;
    const state = gameState.territories[territoryId];
    const currentPlayer = gameState.current_player;
    const ownerName = state.owner === 255 ? 'niemandem (neutral)' : gameState.players[state.owner].name;
    const tname = getTerritoryName(territoryId);
    if (phase === 'Setup') {
        if (state.owner === 255) {
            sendAction({ PlaceArmy: { territory: territoryId } });
        } else {
            const claimed = gameState.territories.filter(t => t.owner !== 255).length;
            showMessage(tname + ' gehört schon ' + ownerName + '. Erst müssen ALLE 42 Gebiete verteilt sein (' + claimed + '/42 bisher), DANN wird verstärkt. Klicke ein graues Gebiet!');
        }
    } else if (phase === 'SetupPlace') {
        if (state.owner === currentPlayer) {
            sendAction({ PlaceArmy: { territory: territoryId } });
        } else {
            showMessage(tname + ' gehört ' + ownerName + '. Setup 2/2: Nur EIGENE Gebiete verstärken!');
        }
    } else if (phase === 'Reinforce') {
        if (gameState.must_trade_now) return;
        if (playerHasArmies() && state.owner === currentPlayer) {
            sendAction({ Reinforce: { territory: territoryId } });
        } else if (!playerHasArmies() && !gameState.must_trade) {
            handleAttackSelect(territoryId);
        } else if (playerHasArmies()) {
            showMessage(tname + ' gehört ' + ownerName + '. Nur eigene Gebiete verstärken!');
        }
    } else if (phase === 'Attack') {
        handleAttackSelect(territoryId);
    } else if (phase === 'Fortify') {
        handleFortifySelect(territoryId);
    }
}

function playerHasArmies() {
    return gameState.players[gameState.current_player].armies_available > 0;
}

function handleAttackSelect(territoryId) {
    const state = gameState.territories[territoryId];
    const currentPlayer = gameState.current_player;
    if (gameState.attack_from != null) return;
    if (attackFrom === null) {
        if (state.owner === currentPlayer && state.armies >= 2) {
            attackFrom = territoryId;
            selectedTerritory = territoryId;
            render();
        }
    } else {
        if (territoryId === attackFrom) {
            attackFrom = null;
            selectedTerritory = null;
            render();
        } else if (state.owner !== currentPlayer && areAdjacent(attackFrom, territoryId)) {
            const from = attackFrom;
            attackFrom = null;
            selectedTerritory = null;
            sendAction({ StartAttack: { from: from, to: territoryId } });
        } else if (state.owner === currentPlayer && state.armies >= 2) {
            attackFrom = territoryId;
            selectedTerritory = territoryId;
            render();
        }
    }
}

function handleFortifySelect(territoryId) {
    const state = gameState.territories[territoryId];
    const currentPlayer = gameState.current_player;
    if (state.owner !== currentPlayer) return;
    if (gameState.fortify_from != null || gameState.fortify_used) return;
    if (fortifyFrom === null) {
        if (state.armies >= 2) {
            fortifyFrom = territoryId;
            selectedTerritory = territoryId;
            render();
        }
    } else {
        if (territoryId === fortifyFrom) {
            fortifyFrom = null;
            selectedTerritory = null;
            render();
        } else if (areAdjacent(fortifyFrom, territoryId)) {
            const from = fortifyFrom;
            fortifyFrom = null;
            selectedTerritory = null;
            sendAction({ StartFortify: { from: from, to: territoryId } });
        }
    }
}

// === Dice Modal ===

function showDiceModal() {
    const from = gameState.attack_from;
    const to = gameState.attack_to;
    maxAttackerDice = Math.min(3, gameState.territories[from].armies - 1);
    maxDefenderDice = Math.min(2, gameState.territories[to].armies);
    attackerDiceCount = 0;
    defenderDiceCount = 0;
    attackerDice = [];
    defenderDice = [];
    document.getElementById('attacker-max').textContent = maxAttackerDice;
    document.getElementById('defender-max').textContent = maxDefenderDice;
    renderCountButtons('attacker-count-buttons', maxAttackerDice, 'attacker');
    renderCountButtons('defender-count-buttons', maxDefenderDice, 'defender');
    document.getElementById('dice-count-step').classList.remove('hidden');
    document.getElementById('dice-value-step').classList.add('hidden');
    document.getElementById('dice-modal').classList.remove('hidden');
}

function renderCountButtons(containerId, max, type) {
    const container = document.getElementById(containerId);
    container.innerHTML = '';
    const selected = type === 'attacker' ? attackerDiceCount : defenderDiceCount;
    for (let i = 1; i <= max; i++) {
        const btn = document.createElement('button');
        btn.className = 'dice-btn' + (selected === i ? ' selected' : '');
        btn.textContent = i;
        btn.addEventListener('click', () => {
            if (type === 'attacker') { attackerDiceCount = i; } else { defenderDiceCount = i; }
            renderCountButtons('attacker-count-buttons', maxAttackerDice, 'attacker');
            renderCountButtons('defender-count-buttons', maxDefenderDice, 'defender');
        });
        container.appendChild(btn);
    }
}

function diceCountNext() {
    if (attackerDiceCount === 0 || defenderDiceCount === 0) {
        alert('Bitte für beide Seiten die Würfelanzahl wählen');
        return;
    }
    attackerDice = [];
    defenderDice = [];
    document.getElementById('attacker-dice-count').textContent = attackerDiceCount;
    document.getElementById('defender-dice-count').textContent = defenderDiceCount;
    renderDicePicker('attacker-dice', attackerDice, attackerDiceCount);
    renderDicePicker('defender-dice', defenderDice, defenderDiceCount);
    document.getElementById('dice-count-step').classList.add('hidden');
    document.getElementById('dice-value-step').classList.remove('hidden');
}

// One row of value buttons 1-6. Click toggles a value in/out of the
// selection (max = the count chosen in step 1). Note: each value can be
// selected at most once, so duplicate dice values are not representable.
function renderDicePicker(containerId, dice, count) {
    const container = document.getElementById(containerId);
    container.innerHTML = '';
    const row = document.createElement('div');
    row.className = 'dice-row';
    for (let v = 1; v <= 6; v++) {
        const btn = document.createElement('button');
        btn.className = 'dice-btn' + (dice.includes(v) ? ' selected' : '');
        btn.textContent = v;
        btn.addEventListener('click', () => {
            const idx = dice.indexOf(v);
            if (idx >= 0) {
                dice.splice(idx, 1);
            } else if (dice.length < count) {
                dice.push(v);
            }
            renderDicePicker(containerId, dice, count);
        });
        row.appendChild(btn);
    }
    container.appendChild(row);
}

// Floating "-N" labels over both territories after a dice roll.
function showAttackLosses(prev, curr) {
    const from = prev.attack_from;
    const to = prev.attack_to;
    if (from == null || to == null) return;
    const attLoss = prev.territories[from].armies - curr.territories[from].armies;
    const defLoss = prev.territories[to].armies - curr.territories[to].armies;
    if (attLoss > 0) showFloatingLoss(from, '-' + attLoss);
    if (defLoss > 0) showFloatingLoss(to, '-' + defLoss);
}

function showFloatingLoss(territoryId, text) {
    const t = TERRITORIES.find(tt => tt.id === territoryId);
    if (!t) return;
    const label = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    label.setAttribute('x', t.cx);
    label.setAttribute('y', t.cy);
    label.setAttribute('class', 'loss-float');
    label.textContent = text;
    document.getElementById('board').appendChild(label);
    setTimeout(() => {
        if (label.parentNode) label.parentNode.removeChild(label);
    }, 1300);
}

function submitDice() {
    if (attackerDice.length !== attackerDiceCount || defenderDice.length !== defenderDiceCount) {
        alert('Bitte alle Würfel eingeben: ' + attackerDiceCount + ' für den Angreifer, ' + defenderDiceCount + ' für den Verteidiger');
        return;
    }
    document.getElementById('dice-modal').classList.add('hidden');
    sendAction({ ResolveAttack: { attacker_dice: attackerDice, defender_dice: defenderDice } });
}

// === Fortify Modal ===

function showFortifyModal() {
    const from = gameState.fortify_from;
    const to = gameState.fortify_to;
    const maxArmies = gameState.territories[from].armies - 1;
    document.getElementById('fortify-info').textContent =
        getTerritoryName(from) + ' (' + gameState.territories[from].armies + ') → ' +
        getTerritoryName(to) + ' (' + gameState.territories[to].armies + ')';
    const slider = document.getElementById('fortify-armies');
    slider.min = 1;
    slider.max = maxArmies;
    slider.value = 1;
    document.getElementById('fortify-count').textContent = '1';
    slider.oninput = () => {
        document.getElementById('fortify-count').textContent = slider.value;
    };
    document.getElementById('fortify-modal').classList.remove('hidden');
}

function submitFortify() {
    const armies = parseInt(document.getElementById('fortify-armies').value);
    document.getElementById('fortify-modal').classList.add('hidden');
    sendAction({ ResolveFortify: { armies: armies } });
}

// === Card Modal (privacy screen + trading) ===

function openCardsModal() {
    cardsRevealed = false;
    selectedCards = [];
    const player = gameState.players[gameState.current_player];
    document.getElementById('cards-cover-title').textContent = 'Karten von ' + player.name;
    document.getElementById('cards-cover-text').textContent =
        'Gib das Gerät an ' + player.name + ' weiter. Erst dann aufdecken - die anderen Spieler sollen nicht mitsehen!';
    document.getElementById('cards-cover').classList.remove('hidden');
    document.getElementById('cards-revealed').classList.add('hidden');
    // forced trade: no closing allowed
    const closable = !gameState.must_trade_now;
    document.getElementById('cards-close-cover').style.display = closable ? '' : 'none';
    document.getElementById('cards-modal').classList.remove('hidden');
}

function closeCardsModal() {
    if (gameState.must_trade_now) return;
    document.getElementById('cards-modal').classList.add('hidden');
    cardsRevealed = false;
    selectedCards = [];
}

function revealCards() {
    cardsRevealed = true;
    selectedCards = [];
    document.getElementById('cards-cover').classList.add('hidden');
    document.getElementById('cards-revealed').classList.remove('hidden');
    renderCardsGrid();
}

function hideCards() {
    if (gameState.must_trade_now) return;
    cardsRevealed = false;
    selectedCards = [];
    document.getElementById('cards-modal').classList.add('hidden');
}

function renderCardsGrid() {
    const player = gameState.players[gameState.current_player];
    document.getElementById('cards-title').textContent = player.name + ': ' + player.cards.length + ' Karten';
    const grid = document.getElementById('cards-grid');
    grid.innerHTML = '';
    if (player.cards.length === 0) {
        grid.innerHTML = '<p>Noch keine Karten. Erobere mindestens ein Gebiet pro Zug, um eine Karte zu erhalten.</p>';
    }
    for (const id of player.cards) {
        const info = cardInfo(id);
        const card = document.createElement('div');
        card.className = 'game-card' + (selectedCards.includes(id) ? ' selected' : '');
        const sym = document.createElement('div');
        sym.className = 'card-symbol';
        sym.style.background = SYMBOL_COLORS[info.symbol];
        sym.textContent = SYMBOL_SHORT[info.symbol];
        card.appendChild(sym);
        const label = document.createElement('div');
        label.className = 'card-label';
        label.textContent = info.territory === 255 ? 'Wildcard' : getTerritoryName(info.territory);
        card.appendChild(label);
        const sub = document.createElement('div');
        sub.className = 'card-sub';
        sub.textContent = SYMBOL_NAMES[info.symbol];
        card.appendChild(sub);
        card.addEventListener('click', () => toggleCardSelection(id));
        grid.appendChild(card);
    }
    updateTradeInfo();
}

function toggleCardSelection(id) {
    const idx = selectedCards.indexOf(id);
    if (idx >= 0) {
        selectedCards.splice(idx, 1);
    } else if (selectedCards.length < 3) {
        selectedCards.push(id);
    }
    renderCardsGrid();
}

function canTradeNow() {
    return gameState.phase === 'Reinforce' || gameState.must_trade_now;
}

function updateTradeInfo() {
    const info = document.getElementById('trade-info');
    const btn = document.getElementById('trade-submit');
    const value = tradeValue(gameState.sets_traded);
    if (!canTradeNow()) {
        info.textContent = 'Eintauschen ist nur zu Beginn deines Zugs möglich. Nächstes Set: ' + value + ' Armeen.';
        btn.style.display = 'none';
        return;
    }
    btn.style.display = '';
    if (selectedCards.length !== 3) {
        info.textContent = 'Wähle 3 Karten für ein Set. Nächstes Set bringt ' + value + ' Armeen.';
        btn.disabled = true;
        btn.textContent = 'Set eintauschen';
        return;
    }
    const cards = selectedCards.map(cardInfo);
    if (!isValidSet(cards)) {
        info.textContent = 'Ungültiges Set: 3 gleiche Symbole, 1 von jeder Sorte oder 2 beliebig + Wildcard.';
        btn.disabled = true;
        return;
    }
    info.textContent = 'Gültiges Set! Bringt ' + value + ' Armeen.';
    btn.disabled = false;
    btn.textContent = 'Set eintauschen (+' + value + ' Armeen)';
}

function submitTrade() {
    if (selectedCards.length !== 3) return;
    const cards = selectedCards.map(cardInfo);
    if (!isValidSet(cards)) return;
    const ids = selectedCards.slice();
    selectedCards = [];
    sendAction({ TradeCards: { cards: ids } }, () => {
        if (gameState.must_trade_now || gameState.must_trade) {
            renderCardsGrid();
        } else {
            closeCardsModalForce();
        }
    });
}

function closeCardsModalForce() {
    document.getElementById('cards-modal').classList.add('hidden');
    cardsRevealed = false;
    selectedCards = [];
}

function maybeForceTradeModal() {
    if (!gameState || !gameState.must_trade_now) return;
    const modal = document.getElementById('cards-modal');
    if (modal.classList.contains('hidden')) {
        openCardsModal();
    }
}

// === Missions ===

function buildMissionsList() {
    const list = document.getElementById('missions-list');
    list.innerHTML = '';
    for (const m of MISSIONS) {
        const li = document.createElement('li');
        li.textContent = m;
        list.appendChild(li);
    }
}

function openMissionsModal() {
    document.getElementById('missions-modal').classList.remove('hidden');
}

function openClaimModal() {
    const player = gameState.players[gameState.current_player];
    document.getElementById('claim-text').textContent =
        player.name + ', die App prüft, ob deine Geheimmission erfüllt ist. ' +
        'Mission aufdecken und gewinnen?';
    document.getElementById('claim-modal').classList.remove('hidden');
}

// === Occupation (after conquest) ===

function maybeShowOccupyModal() {
    if (!gameState || !gameState.pending_move) {
        document.getElementById('occupy-modal').classList.add('hidden');
        return;
    }
    const pm = gameState.pending_move;
    const modal = document.getElementById('occupy-modal');
    if (!modal.classList.contains('hidden')) return;
    document.getElementById('occupy-info').textContent =
        getTerritoryName(pm.from) + ' (' + gameState.territories[pm.from].armies + ') → ' +
        getTerritoryName(pm.to);
    const slider = document.getElementById('occupy-armies');
    slider.min = pm.min;
    slider.max = pm.max;
    slider.value = pm.min;
    document.getElementById('occupy-count').textContent = pm.min;
    document.getElementById('occupy-hint').textContent =
        'Mindestens ' + pm.min + ' (gewürfelte Würfel), höchstens ' + pm.max + ' Armeen nachrücken. Auf dem Ausgangsgebiet muss mindestens 1 Armee bleiben.';
    slider.oninput = () => {
        document.getElementById('occupy-count').textContent = slider.value;
    };
    modal.classList.remove('hidden');
}

function submitOccupy() {
    const armies = parseInt(document.getElementById('occupy-armies').value);
    document.getElementById('occupy-modal').classList.add('hidden');
    sendAction({ OccupyTerritory: { armies: armies } });
}

// === Mission view (with misclick protection) ===

function missionText(m) {
    if (m.kind === 0) {
        return 'Besetze 18 Gebiete und stationiere auf jedem Gebiet mindestens 2 Armeen.';
    }
    if (m.kind === 1) {
        return 'Besetze 24 Gebiete (beliebig viele Armeen pro Gebiet).';
    }
    if (m.kind === 2) {
        const target = gameState.players[m.color];
        return 'Vernichte alle Armeen von ' + target.name + '.';
    }
    const names = [];
    for (let c = 0; c < 6; c++) {
        if (Math.floor(m.mask / Math.pow(2, c)) % 2 === 1) {
            names.push(CONTINENT_NAMES[c]);
        }
    }
    let text = 'Erobere ' + names.join(' und ') + ' vollständig';
    if (m.any_third) {
        text += ' sowie einen weiteren Kontinent nach deiner Wahl';
    }
    return text + '.';
}

function openMissionView() {
    const player = gameState.players[gameState.current_player];
    document.getElementById('mission-confirm-text').textContent =
        'Willst du die Geheimmission von ' + player.name + ' wirklich anzeigen? ' +
        'Achte darauf, dass die anderen Spieler nicht mitsehen!';
    document.getElementById('mission-confirm').classList.remove('hidden');
    document.getElementById('mission-revealed').classList.add('hidden');
    document.getElementById('mission-view-modal').classList.remove('hidden');
}

function confirmMissionReveal() {
    const player = gameState.players[gameState.current_player];
    const m = player.mission;
    document.getElementById('mission-confirm').classList.add('hidden');
    document.getElementById('mission-revealed').classList.remove('hidden');
    document.getElementById('mission-view-title').textContent = 'Geheimmission von ' + player.name;
    const textEl = document.getElementById('mission-text');
    textEl.innerHTML = '';
    if (!m) {
        textEl.textContent = 'Keine Mission zugewiesen.';
    } else {
        if (m.kind === 2) {
            const target = gameState.players[m.color];
            const dot = document.createElement('span');
            dot.className = 'player-color-dot';
            dot.style.background = target.color;
            dot.style.display = 'inline-block';
            dot.style.verticalAlign = 'middle';
            textEl.appendChild(dot);
            textEl.appendChild(document.createTextNode(' '));
        }
        textEl.appendChild(document.createTextNode(missionText(m)));
    }
    const statusEl = document.getElementById('mission-status');
    if (player.mission_done) {
        statusEl.textContent = 'Mission erfüllt! Klicke auf "Mission erfüllt!" um zu gewinnen.';
        statusEl.className = 'mission-done';
    } else {
        statusEl.textContent = 'Noch nicht erfüllt - weiterkämpfen.';
        statusEl.className = '';
    }
}

function closeMissionView() {
    document.getElementById('mission-view-modal').classList.add('hidden');
    document.getElementById('mission-confirm').classList.remove('hidden');
    document.getElementById('mission-revealed').classList.add('hidden');
}

// === Turn notification popups ===
// Transition-based: compared on every state change in sendAction/startGame.
// At most one popup per transition - a player change absorbs the placement/
// attack info into its own text, so popups never stack.

function notifCanPlace(s) {
    if (!s || s.pending_move || s.must_trade_now) return false;
    if (s.phase !== 'Setup' && s.phase !== 'SetupPlace' && s.phase !== 'Reinforce') return false;
    return s.players[s.current_player].armies_available > 0;
}

function notifCanAttack(s) {
    if (!s || s.pending_move || s.must_trade_now || s.must_trade) return false;
    if (s.phase === 'Reinforce') return s.players[s.current_player].armies_available === 0;
    if (s.phase === 'Attack') return s.attack_from == null;
    return false;
}

function notifTaskText(s) {
    const player = s.players[s.current_player];
    if (s.phase === 'Setup') {
        return 'Aufgabe: Klicke ein GRAUES (neutrales) Gebiet, um es mit 1 Armee zu beanspruchen.';
    }
    if (s.phase === 'SetupPlace') {
        return 'Aufgabe: Klicke ein EIGENES Gebiet, um 1 Armee zu platzieren. Noch ' + player.armies_available + ' übrig.';
    }
    if (s.phase === 'Reinforce') {
        if (s.must_trade_now) return 'Wichtig: Du musst zuerst Karten-Sets eintauschen!';
        if (player.armies_available > 0) {
            let text = 'Aufgabe: Platziere ' + player.armies_available + ' Verstärkungs-Armeen auf deinen Gebieten.';
            if (s.must_trade) text += '\nDu hast 5+ Karten: Ein Set eintauschen bringt extra Armeen.';
            return text;
        }
        return 'Alle Armeen platziert - du kannst jetzt angreifen!';
    }
    if (s.phase === 'Attack') return 'Du bist in der Angriffsphase.';
    if (s.phase === 'Fortify') return 'Zum Abschluss: optional 1x Truppen verschieben, dann Zug beenden.';
    return '';
}

function showNotif(title, text, color) {
    const modal = document.getElementById('notif-modal');
    const content = document.getElementById('notif-content');
    document.getElementById('notif-title').textContent = title;
    document.getElementById('notif-text').textContent = text;
    if (color) {
        modal.classList.add('notif-turn');
        content.style.setProperty('--notif-color', color);
    } else {
        modal.classList.remove('notif-turn');
        content.style.removeProperty('--notif-color');
    }
    modal.classList.remove('hidden');
}

function closeNotif() {
    document.getElementById('notif-modal').classList.add('hidden');
}

function maybeShowNotif(prev, curr, action) {
    if (!curr || curr.phase === 'GameOver') return;
    if (curr.pending_move || curr.must_trade_now) return; // occupy/cards modal has priority
    const player = curr.players[curr.current_player];
    const playerChanged = !prev || prev.current_player !== curr.current_player;
    if (playerChanged) {
        showNotif(player.name + ' ist an der Reihe!',
            'Gib das Gerät an ' + player.name + ' weiter.\n\n' + notifTaskText(curr),
            player.color);
        return;
    }
    if (notifCanPlace(curr)) {
        const prevArmies = notifCanPlace(prev) ? prev.players[prev.current_player].armies_available : 0;
        if (!notifCanPlace(prev) || curr.phase !== prev.phase || player.armies_available > prevArmies) {
            showNotif('Truppen platzieren',
                'Du darfst ' + player.armies_available + ' Armeen platzieren. Klicke ein eigenes Gebiet.',
                null);
            return;
        }
    }
    if (prev && action !== 'CancelAttack' && notifCanAttack(curr) && !notifCanAttack(prev)) {
        showNotif('Angriff möglich',
            'Du kannst jetzt einen Angriff starten: Klicke dein Gebiet (min. 2 Armeen), dann ein angrenzendes Feindgebiet.',
            null);
    }
}

// === API ===

async function sendAction(action, onSuccess) {
    try {
        const response = await fetch('/api/action', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ state: gameState, action: action })
        });
        const data = await response.json();
        if (data.success) {
            const prev = gameState;
            gameState = data.state;
            selectedTerritory = null;
            attackFrom = null;
            fortifyFrom = null;
            render();
            if (action && action.ResolveAttack) {
                showAttackLosses(prev, gameState);
            }
            maybeShowNotif(prev, gameState, action);
            if (onSuccess) onSuccess();
        } else {
            showMessage(data.message);
        }
    } catch (e) {
        showMessage('Fehler: ' + e.message);
    }
}

function showMessage(msg) {
    const msgEl = document.getElementById('message');
    msgEl.textContent = msg;
    msgEl.className = 'warning';
    setTimeout(() => { if (gameState) render(); }, 2500);
}

function checkGameOver() {
    if (gameState.phase === 'GameOver') {
        const winner = gameState.players[gameState.winner];
        document.getElementById('winner-text').textContent = winner.name + ' gewinnt!';
        const lastLog = gameState.log[gameState.log.length - 1] || '';
        document.getElementById('winner-detail').textContent = lastLog;
        document.getElementById('gameover-modal').classList.remove('hidden');
        closeCardsModalForce();
    }
}

// === Helpers ===

function getNeighbors(territoryId) {
    const NEIGHBORS = {
        0: [5, 1, 31], 1: [0, 5, 6, 8], 2: [8, 3, 12], 3: [2, 8, 6, 7],
        4: [5, 6, 7, 14], 5: [0, 1, 6, 4], 6: [1, 5, 7, 3, 8, 4], 7: [6, 3, 4],
        8: [1, 6, 3, 2], 9: [11, 10], 10: [9, 11, 12, 24], 11: [9, 10, 12],
        12: [11, 10, 2], 13: [14, 16, 15, 19], 14: [4, 13, 16], 15: [13, 16, 19, 17, 18],
        16: [13, 14, 15, 18], 17: [15, 19, 18, 24, 22, 32], 18: [16, 15, 17, 36, 26, 32],
        19: [13, 15, 17, 24], 20: [24, 21, 25], 21: [20, 24, 22, 32, 25, 23],
        22: [24, 21, 17, 32], 23: [21, 25], 24: [20, 21, 22, 19, 17, 10],
        25: [20, 21, 23], 26: [18, 36, 27, 28, 32], 27: [26, 36, 35, 33, 34, 28],
        28: [26, 27, 32, 34], 29: [35, 37, 31, 33], 30: [31, 33], 31: [0, 37, 29, 33, 30],
        32: [18, 17, 22, 21, 26, 28], 33: [27, 35, 29, 31, 30], 34: [27, 28, 39],
        35: [36, 27, 33, 29, 37], 36: [18, 35, 27, 26], 37: [35, 29, 31],
        38: [40, 41], 39: [34, 40, 41], 40: [39, 38, 41], 41: [39, 40, 38]
    };
    return NEIGHBORS[territoryId] || [];
}

function areAdjacent(a, b) {
    return getNeighbors(a).includes(b);
}

function getTerritoryName(id) {
    const t = TERRITORIES.find(x => x.id === id);
    return t ? t.name : ('Gebiet ' + id);
}