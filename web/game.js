// Risiko - Game Frontend

const BUILD_VERSION = '2024-attack-dim-fix';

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
let previousState = null; // for single-level undo

// === Sound Engine (file-based WAV playback via Web Audio API) ===
const Sound = (() => {
    let ctx = null;
    let muted = localStorage.getItem('risiko-muted') === '1';
    let unlocked = false;
    const rawData = {};   // raw ArrayBuffers, fetched without AudioContext
    const buffers = {};   // decoded AudioBuffers, filled after unlock
    const Files = {
        placeClaim: 'sounds/place-claim.wav',
        placeArmy: 'sounds/place-army.wav',
        tradeCards: 'sounds/trade-cards.wav',
        startAttack: 'sounds/start-attack.wav',
        diceRoll: 'sounds/dice-roll.wav',
        attackWin: 'sounds/attack-win.wav',
        attackLose: 'sounds/attack-lose.wav',
        conquer: 'sounds/conquer.wav',
        fortify: 'sounds/fortify.wav',
        endTurn: 'sounds/end-turn.wav',
        playerChange: 'sounds/player-change.wav',
        eliminated: 'sounds/eliminated.wav',
        victory: 'sounds/victory.wav',
        error: 'sounds/error.wav',
    };

    // Browsers block AudioContext until a user gesture. Create it lazily
    // on first interaction, then decode all prefetched buffers.
    function unlock() {
        if (unlocked) return;
        unlocked = true;
        ctx = new (window.AudioContext || window.webkitAudioContext)();
        if (ctx.state === 'suspended') ctx.resume();
        // Decode all prefetched raw data now that we have a context
        for (const [key, arr] of Object.entries(rawData)) {
            ctx.decodeAudioData(arr.slice(0)).then(buf => { buffers[key] = buf; })
                .catch(e => console.warn('Decode failed:', key, e));
        }
    }

    function ensureCtx() {
        if (!ctx) unlock();
        if (ctx && ctx.state === 'suspended') ctx.resume();
        return ctx;
    }

    // Fetch raw WAV data without needing an AudioContext (avoids autoplay block)
    async function loadAll() {
        const entries = Object.entries(Files);
        await Promise.all(entries.map(async ([key, url]) => {
            try {
                const resp = await fetch(url);
                rawData[key] = await resp.arrayBuffer();
            } catch (e) {
                console.warn('Sound fetch failed:', key, e);
            }
        }));
        // If context already exists (e.g. reload after interaction), decode now
        if (ctx) {
            for (const [key, arr] of Object.entries(rawData)) {
                ctx.decodeAudioData(arr.slice(0)).then(buf => { buffers[key] = buf; }).catch(() => {});
            }
        }
    }

    function play(key, vol) {
        if (muted) return;
        const c = ensureCtx();
        if (!c || !buffers[key]) return;
        const src = c.createBufferSource();
        src.buffer = buffers[key];
        const gain = c.createGain();
        gain.gain.value = vol || 1.0;
        src.connect(gain).connect(c.destination);
        src.start();
    }

    // Synthesized UI tone (no file needed). Optional freq slide for sweeps.
    function tone(freq, dur, type, vol, slideTo, delay) {
        if (muted) return;
        const c = ensureCtx();
        if (!c) return;
        const t = c.currentTime + (delay || 0);
        const osc = c.createOscillator();
        const gain = c.createGain();
        osc.type = type || 'sine';
        osc.frequency.setValueAtTime(freq, t);
        if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
        gain.gain.setValueAtTime(vol || 0.12, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
        osc.connect(gain).connect(c.destination);
        osc.start(t);
        osc.stop(t + dur);
    }

    return {
        get muted() { return muted; },
        loadAll,
        unlock,
        toggle() {
            muted = !muted;
            localStorage.setItem('risiko-muted', muted ? '1' : '0');
            return muted;
        },
        placeClaim()  { play('placeClaim'); },
        placeArmy()   { play('placeArmy', 0.7); },
        tradeCards()  { play('tradeCards'); },
        startAttack() { play('startAttack'); },
        diceRoll()    { play('diceRoll'); },
        attackWin()   { play('attackWin'); },
        attackLose()  { play('attackLose'); },
        conquer()     { play('conquer'); },
        fortify()     { play('fortify', 0.7); },
        endTurn()     { play('endTurn', 0.7); },
        playerChange(){ play('playerChange', 0.8); },
        eliminated()  { play('eliminated'); },
        victory()     { play('victory'); },
        error()       { play('error', 0.8); },
        // --- Category 2: synthesized UI feedback (Web Audio API, no files) ---
        uiTick()      { tone(2400, 0.03, 'square', 0.025); },
        uiSelect()    { tone(700, 0.06, 'sine', 0.12, 350); },
        modalOpen()   { tone(300, 0.09, 'sine', 0.1, 600); },
        modalClose()  { tone(600, 0.07, 'sine', 0.1, 250); },
        warning()     { tone(880, 0.12, 'square', 0.08); tone(880, 0.12, 'square', 0.08, null, 0.18); },
        undo()        { tone(900, 0.18, 'sawtooth', 0.07, 180); },
        confirm()     { tone(660, 0.07, 'sine', 0.1); tone(990, 0.1, 'sine', 0.1, null, 0.08); },
        // --- Category 3: Victory fanfare ---
        fanfare() {
            tone(261.63, 0.2, 'square', 0.1);
            tone(329.63, 0.2, 'square', 0.1, null, 0.15);
            tone(392.00, 0.2, 'square', 0.1, null, 0.30);
            tone(523.25, 0.5, 'square', 0.1, null, 0.45);
            tone(261.63, 1.5, 'sawtooth', 0.04, null, 0.7);
            tone(329.63, 1.5, 'sawtooth', 0.04, null, 0.7);
            tone(392.00, 1.5, 'sawtooth', 0.04, null, 0.7);
            tone(523.25, 1.5, 'sawtooth', 0.04, null, 0.7);
        },
    };
})();

// === 3D Dice Animation (CSS 3D transforms) ===
const Dice3D = (() => {
    const PIP_MAP = {
        1: [4],
        2: [0, 8],
        3: [0, 4, 8],
        4: [0, 2, 6, 8],
        5: [0, 2, 4, 6, 8],
        6: [0, 2, 3, 5, 6, 8],
    };

    // Standard die: opposite faces sum to 7.
    // Given the front value, compute all 6 face values.
    // Arrangement: front=V, back=7-V, then remaining 4 values on
    // top/right/bottom/left such that top+bottom=7 and left+right=7.
    function faceValues(front) {
        const back = 7 - front;
        const remaining = [1, 2, 3, 4, 5, 6].filter(v => v !== front && v !== back);
        // Pick top from remaining, bottom = 7-top, then left/right from what's left
        const top = remaining[0];
        const bottom = 7 - top;
        const leftRight = remaining.filter(v => v !== top && v !== bottom);
        const right = leftRight[0];
        const left = 7 - right;
        return { front, back, top, bottom, left, right };
    }

    function buildDie(value, color) {
        const fv = faceValues(value);
        const die = document.createElement('div');
        die.className = 'dice-3d';
        die.style.setProperty('--dice-color', color || '#e74c3c');
        const faces = [
            ['front', fv.front], ['back', fv.back],
            ['right', fv.right], ['left', fv.left],
            ['top', fv.top], ['bottom', fv.bottom],
        ];
        faces.forEach(([name, val]) => {
            const face = document.createElement('div');
            face.className = 'dice-face dice-' + name;
            const pips = PIP_MAP[val] || [];
            for (let p = 0; p < 9; p++) {
                const pip = document.createElement('span');
                pip.className = 'dice-pip' + (pips.includes(p) ? ' visible' : '');
                face.appendChild(pip);
            }
            die.appendChild(face);
        });
        return die;
    }

    // Roll dice: tumble in from the side, decelerate, land showing the
    // rolled value on the front face. Ends at a multiple of 360deg so
    // the front face (which has the target value) faces the viewer.
    function roll(attackerValues, defenderValues, onDone) {
        const overlay = document.getElementById('dice-3d-overlay');
        if (!overlay) { if (onDone) onDone(); return; }
        overlay.innerHTML = '';
        overlay.classList.remove('hidden');

        const allValues = [
            ...attackerValues.map(v => ({ v, side: 'attacker' })),
            ...defenderValues.map(v => ({ v, side: 'defender' })),
        ];

        const total = allValues.length;
        const dice = allValues.map((d, i) => {
            const color = d.side === 'attacker' ? '#e74c3c' : '#3498db';
            const die = buildDie(d.v, color);
            // Stagger start, spread landing positions horizontally
            const delay = i * 0.15;
            const landX = (50 + (i - (total - 1) / 2) * 18); // vw, centered spread
            // Random tumble direction, but always ends at multiple of 360
            const spinsX = 2 + Math.floor(Math.random() * 2); // 2-3 full X spins
            const spinsY = 2 + Math.floor(Math.random() * 2); // 2-3 full Y spins
            const dir = Math.random() > 0.5 ? 1 : -1;
            die.style.setProperty('--roll-delay', delay + 's');
            die.style.setProperty('--land-x', landX + 'vw');
            die.style.setProperty('--spin-x', (spinsX * 360 * dir) + 'deg');
            die.style.setProperty('--spin-y', (spinsY * 360 * dir) + 'deg');
            die.style.setProperty('--from-x', (landX < 50 ? -40 : 40) + 'vw');
            die.classList.add('rolling');
            overlay.appendChild(die);
            return die;
        });

        // Total animation: delay + 1.4s roll + 0.6s show result
        const maxDelay = (total - 1) * 0.15;
        setTimeout(() => {
            overlay.classList.add('hidden');
            overlay.innerHTML = '';
            if (onDone) onDone();
        }, (maxDelay + 2.2) * 1000);
    }

    return { roll };
})();

// === Particle System (canvas overlay on the board) ===
const Particles = (() => {
    let canvas = null;
    let ctx = null;
    let particles = [];
    let rafId = null;

    function init() {
        canvas = document.getElementById('particle-canvas');
        if (!canvas) return;
        ctx = canvas.getContext('2d');
        resize();
        window.addEventListener('resize', resize);
    }

    function resize() {
        if (!canvas) return;
        const board = document.getElementById('board');
        if (!board) return;
        const rect = board.getBoundingClientRect();
        canvas.width = rect.width;
        canvas.height = rect.height;
        canvas.style.width = rect.width + 'px';
        canvas.style.height = rect.height + 'px';
    }

    function spawn(x, y, count, colors, opts) {
        if (!ctx) return;
        opts = opts || {};
        for (let i = 0; i < count; i++) {
            const angle = Math.random() * Math.PI * 2;
            const speed = (opts.speed || 3) * (0.5 + Math.random() * 0.5);
            particles.push({
                x, y,
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed - (opts.upward || 0),
                life: 1.0,
                decay: 0.01 + Math.random() * 0.02,
                size: (opts.size || 4) * (0.5 + Math.random() * 0.5),
                color: colors[Math.floor(Math.random() * colors.length)],
                gravity: opts.gravity !== undefined ? opts.gravity : 0.05,
                shape: opts.shape || 'circle',
            });
        }
        if (!rafId) tick();
    }

    function tick() {
        if (!ctx || !canvas) { rafId = null; return; }
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        particles = particles.filter(p => p.life > 0);
        for (const p of particles) {
            p.x += p.vx;
            p.y += p.vy;
            p.vy += p.gravity;
            p.life -= p.decay;
            ctx.globalAlpha = Math.max(0, p.life);
            ctx.fillStyle = p.color;
            if (p.shape === 'rect') {
                ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size * 0.6);
            } else {
                ctx.beginPath();
                ctx.arc(p.x, p.y, Math.max(0, p.size * p.life), 0, Math.PI * 2);
                ctx.fill();
            }
        }
        ctx.globalAlpha = 1.0;
        if (particles.length > 0) {
            rafId = requestAnimationFrame(tick);
        } else {
            rafId = null;
            ctx.clearRect(0, 0, canvas.width, canvas.height);
        }
    }

    // Convert SVG board coords to canvas coords
    function boardToCanvas(svgX, svgY) {
        const board = document.getElementById('board');
        if (!board || !canvas) return { x: 0, y: 0 };
        const rect = board.getBoundingClientRect();
        const vb = board.viewBox.baseVal;
        return {
            x: (svgX - vb.x) / vb.width * rect.width,
            y: (svgY - vb.y) / vb.height * rect.height,
        };
    }

    return {
        init,
        resize,
        // Explosion at territory (conquest)
        conquest(territoryId, color) {
            const t = TERRITORIES.find(tt => tt.id === territoryId);
            if (!t) return;
            const pos = boardToCanvas(t.cx, t.cy);
            spawn(pos.x, pos.y, 40, [color, '#fff', '#ffd700'], { speed: 5, size: 5, upward: 2 });
        },
        // Sparks at territory (dice impact)
        impact(territoryId, color) {
            const t = TERRITORIES.find(tt => tt.id === territoryId);
            if (!t) return;
            const pos = boardToCanvas(t.cx, t.cy);
            spawn(pos.x, pos.y, 15, [color || '#fff', '#ff6b6b'], { speed: 3, size: 3, gravity: 0.1 });
        },
        // Small puff (army placement)
        puff(territoryId, color) {
            const t = TERRITORIES.find(tt => tt.id === territoryId);
            if (!t) return;
            const pos = boardToCanvas(t.cx, t.cy);
            spawn(pos.x, pos.y, 8, [color || '#aaa'], { speed: 1.5, size: 3, gravity: -0.02, upward: 1 });
        },
        // Confetti rain (victory)
        confetti() {
            if (!canvas) return;
            const colors = ['#e74c3c', '#3498db', '#27ae60', '#f39c12', '#9b59b6', '#1abc9c', '#fff'];
            for (let i = 0; i < 200; i++) {
                particles.push({
                    x: Math.random() * canvas.width,
                    y: -20 - Math.random() * 100,
                    vx: (Math.random() - 0.5) * 2,
                    vy: 2 + Math.random() * 3,
                    life: 1.0,
                    decay: 0.003 + Math.random() * 0.005,
                    size: 6 + Math.random() * 6,
                    color: colors[Math.floor(Math.random() * colors.length)],
                    gravity: 0.02,
                    shape: 'rect',
                });
            }
            if (!rafId) tick();
        },
    };
})();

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
    initMuteButton();
    Particles.init();
    Sound.loadAll();
    // Unlock AudioContext on first user gesture (browser autoplay policy)
    const unlockAudio = () => { Sound.unlock(); document.removeEventListener('click', unlockAudio); document.removeEventListener('keydown', unlockAudio); };
    document.addEventListener('click', unlockAudio);
    document.addEventListener('keydown', unlockAudio);
    document.getElementById('new-game').addEventListener('click', () => location.reload());
    document.getElementById('dice-submit').addEventListener('click', submitDice);
    document.getElementById('dice-cancel').addEventListener('click', () => {
        Sound.modalClose();
        document.getElementById('dice-modal').classList.add('hidden');
    });
    document.getElementById('dice-count-next').addEventListener('click', diceCountNext);
    document.getElementById('dice-back').addEventListener('click', () => {
        document.getElementById('dice-value-step').classList.add('hidden');
        document.getElementById('dice-count-step').classList.remove('hidden');
    });
    document.getElementById('fortify-submit').addEventListener('click', submitFortify);
    document.getElementById('fortify-cancel').addEventListener('click', () => {
        Sound.modalClose();
        document.getElementById('fortify-modal').classList.add('hidden');
        sendAction({ EndFortify: null });
    });
    document.getElementById('cards-reveal').addEventListener('click', revealCards);
    document.getElementById('cards-hide').addEventListener('click', hideCards);
    document.getElementById('cards-close-cover').addEventListener('click', closeCardsModal);
    document.getElementById('trade-submit').addEventListener('click', submitTrade);
    document.getElementById('missions-info').addEventListener('click', openMissionsModal);
    document.getElementById('missions-close').addEventListener('click', () => {
        Sound.modalClose();
        document.getElementById('missions-modal').classList.add('hidden');
    });
    document.getElementById('occupy-submit').addEventListener('click', submitOccupy);
    document.getElementById('dice-confirm-submit').addEventListener('click', submitDiceConfirm);
    document.getElementById('dice-confirm-cancel').addEventListener('click', cancelDiceConfirm);
    document.getElementById('mission-reveal-confirm').addEventListener('click', confirmMissionReveal);
    document.getElementById('mission-reveal-cancel').addEventListener('click', closeMissionView);
    document.getElementById('mission-hide').addEventListener('click', closeMissionView);
    document.getElementById('notif-modal').addEventListener('click', closeNotif);
    document.getElementById('claim-cancel').addEventListener('click', () => {
        Sound.modalClose();
        document.getElementById('claim-modal').classList.add('hidden');
    });
    document.getElementById('claim-confirm').addEventListener('click', () => {
        document.getElementById('claim-modal').classList.add('hidden');
        sendAction("ClaimMission");
    });
    document.getElementById('load-file').addEventListener('change', loadGame);
    document.getElementById('log-close').addEventListener('click', () => {
        Sound.modalClose();
        document.getElementById('log-modal').classList.add('hidden');
    });
    buildMissionsList();
});

// === Save / Load ===

function openLogModal() {
    if (!gameState) return;
    Sound.modalOpen();
    const container = document.getElementById('log-entries');
    container.innerHTML = '';
    for (let i = gameState.log.length - 1; i >= 0; i--) {
        const entry = document.createElement('div');
        entry.style.padding = '4px 0';
        entry.style.borderBottom = '1px solid var(--border)';
        entry.textContent = gameState.log[i];
        container.appendChild(entry);
    }
    document.getElementById('log-modal').classList.remove('hidden');
}

function saveGame() {
    if (!gameState) return;
    Sound.confirm();
    const json = JSON.stringify(gameState, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'risiko-save-' + Date.now() + '.json';
    a.click();
    URL.revokeObjectURL(url);
    showMessage('Spielstand gespeichert.');
}

function loadGame(event) {
    const file = event.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
        try {
            const state = JSON.parse(e.target.result);
            // Basic validation: must have players and territories
            if (!state.players || !state.territories || !state.phase) {
                alert('Ungültiger Spielstand: Pflichtfelder fehlen.');
                return;
            }
            gameState = state;
            previousState = null;
            Sound.confirm();
            document.getElementById('setup-screen').classList.add('hidden');
            document.getElementById('game-screen').classList.remove('hidden');
            render();
        } catch (err) {
            alert('Fehler beim Laden: ' + err.message);
        }
    };
    reader.readAsText(file);
    event.target.value = '';
}

// === Setup ===

function initMuteButton() {
    const btn = document.getElementById('mute-toggle');
    if (!btn) return;
    btn.textContent = Sound.muted ? '🔇' : '🔊';
    btn.addEventListener('click', () => {
        const muted = Sound.toggle();
        btn.textContent = muted ? '🔇' : '🔊';
    });
}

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
    const serverDice = document.getElementById('server-dice').checked;
    const debug = parseInt(document.getElementById('debug-scenario').value);
    try {
        const response = await fetch('/api/new', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ player_names: names, player_colors: colors, mission_mode: missionMode, server_dice: serverDice, debug: debug })
        });
        const data = await response.json();
        if (data.success) {
            gameState = data.state;
            previousState = null;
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
    maybeShowDiceConfirmModal();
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
        chip.className = 'player-chip' + (p.id === gameState.current_player ? ' active' : '') + (p.eliminated ? ' eliminated' : '') + (p.is_neutral ? ' neutral' : '');
        const dot = document.createElement('span');
        dot.className = 'player-color-dot';
        dot.style.background = p.color;
        chip.appendChild(dot);
        const label = document.createElement('span');
        label.textContent = p.name + ' ';
        chip.appendChild(label);
        if (!p.is_neutral) {
            const cards = document.createElement('span');
            cards.className = 'card-count';
            cards.textContent = '' + p.cards.length + ' Karten';
            chip.appendChild(cards);
        }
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
    drawOceanBase(svg);
    for (const t of TERRITORIES) {
        drawTerritory(svg, t);
    }
    // On top of the fills so the short border segments stay visible;
    // pointer-events none keeps territory clicks working.
    drawConnections(svg);
    // Caustics over everything for a unified water-surface look.
    drawCausticsOverlay(svg);
    // Labels last so they stay readable above the caustics.
    drawOceanLabels(svg);
}

// Attack connections are short segments between the borders of adjacent
// territories instead of center-to-center lines. For each pair the code
// evaluates candidate border spots and picks one that (a) does not cross any
// third country, (b) reaches deep enough into both countries and
// (c) sits close to the line between the two centers. The geometry is
// static, so it is computed once and cached. Pairs whose borders are far
// apart (Alaska <-> Kamchatka) wrap around the map and get a dashed stub to
// the nearest vertical map edge.
const CONN_EXT = 8;          // wrap-stub reach into the country
const CONN_WRAP_DIST = 100;  // border distance above which a pair wraps
const CONN_TARGET_PEN = 6;   // desired penetration into each country
const CONN_HARD_STOP = 14;   // stop evaluating past the first clean candidate
const CONN_D_WINDOW = 8;     // placement window on border distance
const CONN_MAX_CANDS = 24;   // cap evaluated candidates per pair
const CONN_TIERS = [5, 3, 1.5, 0]; // penetration tiers, best first
const MAP_W = 820;
let connCache = null;
let connPending = false;
let connGeo = null;

function polyPoints(path) {
    const pts = [];
    const re = /[ML](-?[\d.]+),(-?[\d.]+)/g;
    let m;
    while ((m = re.exec(path)) !== null) pts.push([parseFloat(m[1]), parseFloat(m[2])]);
    return pts;
}

function closestOnSeg(p, a, b) {
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const l2 = dx * dx + dy * dy;
    if (l2 === 0) return a;
    let t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2;
    t = Math.max(0, Math.min(1, t));
    return [a[0] + t * dx, a[1] + t * dy];
}

// Closest point on the polygon boundary to p. Edge bounding boxes prune
// edges that cannot beat the best distance found so far (exact, just fast).
function closestOnPoly(p, poly, ebs) {
    let best = null, bd2 = Infinity;
    for (let i = 0; i < poly.length; i++) {
        const bb = ebs[i];
        const dx = Math.max(bb[0] - p[0], 0, p[0] - bb[2]);
        const dy = Math.max(bb[1] - p[1], 0, p[1] - bb[3]);
        if (dx * dx + dy * dy >= bd2) continue;
        const q = closestOnSeg(p, poly[i], poly[(i + 1) % poly.length]);
        const d2 = (p[0] - q[0]) * (p[0] - q[0]) + (p[1] - q[1]) * (p[1] - q[1]);
        if (d2 < bd2) { bd2 = d2; best = q; }
    }
    return { q: best, d: Math.sqrt(bd2) };
}

// Distance from p to the polygon boundary (same pruning as closestOnPoly).
function distToBoundary(p, poly, ebs) {
    let bd2 = Infinity;
    for (let i = 0; i < poly.length; i++) {
        const bb = ebs[i];
        const dx = Math.max(bb[0] - p[0], 0, p[0] - bb[2]);
        const dy = Math.max(bb[1] - p[1], 0, p[1] - bb[3]);
        if (dx * dx + dy * dy >= bd2) continue;
        const q = closestOnSeg(p, poly[i], poly[(i + 1) % poly.length]);
        const d2 = (p[0] - q[0]) * (p[0] - q[0]) + (p[1] - q[1]) * (p[1] - q[1]);
        if (d2 < bd2) bd2 = d2;
    }
    return Math.sqrt(bd2);
}

// Parsed polygons, per-edge bounding boxes and per-territory bounding boxes.
function connGeometry() {
    if (connGeo) return connGeo;
    const polys = {}, edgeBbs = {}, bboxes = {};
    for (const t of TERRITORIES) {
        const poly = polyPoints(t.path);
        polys[t.id] = poly;
        const ebs = [];
        let minx = Infinity, miny = Infinity, maxx = -Infinity, maxy = -Infinity;
        for (let i = 0; i < poly.length; i++) {
            const a = poly[i], b = poly[(i + 1) % poly.length];
            ebs.push([Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])]);
            minx = Math.min(minx, a[0]); maxx = Math.max(maxx, a[0]);
            miny = Math.min(miny, a[1]); maxy = Math.max(maxy, a[1]);
        }
        edgeBbs[t.id] = ebs;
        bboxes[t.id] = [minx, miny, maxx, maxy];
    }
    connGeo = { polys: polys, edgeBbs: edgeBbs, bboxes: bboxes };
    return connGeo;
}

// One connection = array of [x1, y1, x2, y2, dashed] segments.
function buildConnection(t, n, geo) {
    const A = geo.polys[t.id], B = geo.polys[n.id];
    const eA = geo.edgeBbs[t.id], eB = geo.edgeBbs[n.id];
    const raw = [];
    for (const p of A) { const r = closestOnPoly(p, B, eB); raw.push({ p: p, q: r.q, d: r.d }); }
    for (const q of B) { const r = closestOnPoly(q, A, eA); raw.push({ p: r.q, q: q, d: r.d }); }
    raw.sort((a, b) => a.d - b.d);
    if (raw[0].d > CONN_WRAP_DIST) return [edgeStub(t, A), edgeStub(n, B)];
    // Dedupe near-identical candidates (2-unit grid on the midpoint).
    const seen = new Set(), cands = [];
    for (const c of raw) {
        const key = Math.round((c.p[0] + c.q[0]) / 4) + ',' + Math.round((c.p[1] + c.q[1]) / 4);
        if (seen.has(key)) continue;
        seen.add(key);
        cands.push(c);
    }
    const cA = [t.cx, t.cy], cB = [n.cx, n.cy];
    const evaled = [];
    let firstCleanD = null, evaluated = 0;
    for (const c of cands) {
        if (evaluated >= CONN_MAX_CANDS) break;
        if (firstCleanD !== null && c.d > firstCleanD + CONN_HARD_STOP) break;
        evaluated++;
        const ia = inlandPoint(c.p, t, A, eA);
        const ib = inlandPoint(c.q, n, B, eB);
        if (!ia || !ib) continue;
        c.s = ia.q; c.e = ib.q;
        c.minPen = Math.min(ia.pen, ib.pen);
        // Placement axis: distance of the spot to the center-center line.
        const mid = [(c.p[0] + c.q[0]) / 2, (c.p[1] + c.q[1]) / 2];
        const aq = closestOnSeg(mid, cA, cB);
        c.axis = Math.sqrt((mid[0] - aq[0]) * (mid[0] - aq[0]) + (mid[1] - aq[1]) * (mid[1] - aq[1]));
        const seg = [c.s[0], c.s[1], c.e[0], c.e[1]];
        let cross = 0;
        for (const c2 of TERRITORIES) {
            if (c2.id === t.id || c2.id === n.id) continue;
            cross += segCrossCount(seg, c2.id, geo);
        }
        c.cross = cross;
        evaled.push(c);
        if (cross === 0 && firstCleanD === null) firstCleanD = c.d;
    }
    if (!evaled.length) {
        // Fallback: closest border points with a fixed nudge towards centers.
        const c = cands[0];
        const s = extendTowards(c.p, t), e = extendTowards(c.q, n);
        return [[s[0], s[1], e[0], e[1], false]];
    }
    let pool = evaled.filter(c => c.cross === 0);
    if (!pool.length) {
        // No crossing-free route exists: take the least intrusive one.
        pool = evaled.slice().sort((a, b) => a.cross - b.cross || b.minPen - a.minPen).slice(0, 1);
    } else {
        // Deepest penetration tier first, then shortest connections, then
        // the spot closest to the center axis.
        let tiered = null;
        for (const tier of CONN_TIERS) {
            const p2 = pool.filter(c => c.minPen >= tier);
            if (p2.length) { tiered = p2; break; }
        }
        pool = tiered || pool;
        const minD = Math.min(...pool.map(c => c.d));
        pool = pool.filter(c => c.d <= minD + CONN_D_WINDOW);
    }
    pool.sort((a, b) => a.axis - b.axis);
    const pick = pool[0];
    return [[pick.s[0], pick.s[1], pick.e[0], pick.e[1], false]];
}

// Walk from border point p towards the territory center until the point lies
// at least CONN_TARGET_PEN inside; returns the deepest point found. Null if
// the ray never enters the polygon (concave coast).
function inlandPoint(p, t, poly, ebs) {
    const dx = t.cx - p[0], dy = t.cy - p[1];
    const l = Math.sqrt(dx * dx + dy * dy) || 1;
    const maxTravel = Math.min(l * 0.55, 18);
    let best = null, bestPen = -1;
    for (let travel = 5; travel <= maxTravel; travel += 3) {
        const q = [p[0] + dx / l * travel, p[1] + dy / l * travel];
        if (!inPoly(q, poly)) continue;
        const pen = distToBoundary(q, poly, ebs);
        if (pen > bestPen) { bestPen = pen; best = q; }
        if (pen >= CONN_TARGET_PEN) return { q: q, pen: pen };
    }
    return best ? { q: best, pen: bestPen } : null;
}

// How strongly the segment intrudes into territory cId: exact count of
// proper edge intersections plus fine sampling for vertex grazes and thin
// slivers. Used to keep connectors from crossing third countries.
function segCrossCount(s, cId, geo) {
    const bb = geo.bboxes[cId];
    if (Math.max(s[0], s[2]) < bb[0] || Math.min(s[0], s[2]) > bb[2] ||
        Math.max(s[1], s[3]) < bb[1] || Math.min(s[1], s[3]) > bb[3]) return 0;
    const poly = geo.polys[cId];
    const p1 = [s[0], s[1]], p2 = [s[2], s[3]];
    let cnt = 0;
    for (let i = 0; i < poly.length; i++) {
        if (properIntersect(p1, p2, poly[i], poly[(i + 1) % poly.length])) cnt++;
    }
    if (cnt >= 2) return cnt;
    const len = Math.sqrt((s[2] - s[0]) * (s[2] - s[0]) + (s[3] - s[1]) * (s[3] - s[1]));
    const steps = Math.max(2, Math.ceil(len / 0.6));
    for (let i = 1; i < steps; i++) {
        const t = i / steps;
        if (inPoly([s[0] + (s[2] - s[0]) * t, s[1] + (s[3] - s[1]) * t], poly)) cnt++;
    }
    return cnt;
}

function orient(ax, ay, bx, by, cx, cy) {
    return (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
}

// Strict segment-segment intersection (endpoint touches don't count).
function properIntersect(p1, p2, p3, p4) {
    const d1 = orient(p3[0], p3[1], p4[0], p4[1], p1[0], p1[1]);
    const d2 = orient(p3[0], p3[1], p4[0], p4[1], p2[0], p2[1]);
    const d3 = orient(p1[0], p1[1], p2[0], p2[1], p3[0], p3[1]);
    const d4 = orient(p1[0], p1[1], p2[0], p2[1], p4[0], p4[1]);
    return d1 !== 0 && d2 !== 0 && d3 !== 0 && d4 !== 0 &&
        ((d1 > 0) !== (d2 > 0)) && ((d3 > 0) !== (d4 > 0));
}

// Fixed nudge from a border point towards the center (fallback only).
function extendTowards(p, t) {
    const dx = t.cx - p[0], dy = t.cy - p[1];
    const l = Math.sqrt(dx * dx + dy * dy) || 1;
    const e = Math.min(CONN_EXT, l);
    return [p[0] + dx / l * e, p[1] + dy / l * e];
}

// Ray-casting point-in-polygon test.
function inPoly(p, poly) {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const a = poly[i], b = poly[j];
        if ((a[1] > p[1]) !== (b[1] > p[1]) &&
            p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) inside = !inside;
    }
    return inside;
}

// Dashed horizontal stub from the nearer vertical map edge to just inside
// the territory border at label height (wrap-around connections).
function edgeStub(t, poly) {
    const left = t.cx < MAP_W / 2;
    const edgeX = left ? 0 : MAP_W;
    let crossX = t.cx;
    for (let i = 0; i < poly.length; i++) {
        const a = poly[i], b = poly[(i + 1) % poly.length];
        if (a[1] === b[1] || (a[1] - t.cy) * (b[1] - t.cy) > 0) continue;
        const x = a[0] + (t.cy - a[1]) / (b[1] - a[1]) * (b[0] - a[0]);
        if (left ? (x > edgeX && x < crossX) : (x < edgeX && x > crossX)) crossX = x;
    }
    const dir = left ? 1 : -1;
    return [edgeX, t.cy, crossX + dir * CONN_EXT, t.cy, true];
}

function getConnections() {
    if (connCache) return connCache;
    const geo = connGeometry();
    const segs = [];
    const drawn = new Set();
    for (const t of TERRITORIES) {
        for (const nId of getNeighbors(t.id)) {
            const key = [t.id, nId].sort().join('-');
            if (drawn.has(key)) continue;
            drawn.add(key);
            const n = TERRITORIES.find(x => x.id === nId);
            if (!n) continue;
            segs.push(...buildConnection(t, n, geo));
        }
    }
    connCache = segs;
    return segs;
}

function drawConnections(svg) {
    if (!connCache) {
        // The geometry costs a few hundred ms; compute it off the first
        // render so the board appears immediately and connectors pop in.
        if (!connPending) {
            connPending = true;
            setTimeout(() => {
                connPending = false;
                getConnections();
                if (gameState) render();
            }, 30);
        }
        return;
    }
    const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    g.setAttribute('pointer-events', 'none');
    // Fade together with the board so connectors don't stay bright while
    // everything else is dimmed.
    const dimmed = gameState && TERRITORIES.some(t => isDimmed(t.id));
    g.setAttribute('opacity', dimmed ? '0.15' : '0.5');
    for (const s of getConnections()) {
        const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
        line.setAttribute('x1', s[0].toFixed(1));
        line.setAttribute('y1', s[1].toFixed(1));
        line.setAttribute('x2', s[2].toFixed(1));
        line.setAttribute('y2', s[3].toFixed(1));
        line.setAttribute('stroke', '#fff');
        line.setAttribute('stroke-width', '1.4');
        line.setAttribute('stroke-linecap', 'round');
        if (s[4]) line.setAttribute('stroke-dasharray', '4 3');
        g.appendChild(line);
    }
    svg.appendChild(g);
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
            return !(state.owner === cp && state.armies >= 2);
        }
        // Source chosen: only the source and valid enemy targets stay bright,
        // everything else (including own other territories) is dimmed.
        return territoryId !== attackFrom &&
            !(state.owner !== cp && areAdjacent(attackFrom, territoryId));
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

const MAP_H = 560;
const SVG_NS = 'http://www.w3.org/2000/svg';

function drawOceanBase(svg) {
    const defs = document.createElementNS(SVG_NS, 'defs');

    // Deep ocean vertical gradient
    const bgGrad = document.createElementNS(SVG_NS, 'linearGradient');
    bgGrad.setAttribute('id', 'ocean-deep');
    bgGrad.setAttribute('x1', '0'); bgGrad.setAttribute('y1', '0');
    bgGrad.setAttribute('x2', '0'); bgGrad.setAttribute('y2', '1');
    const s1 = document.createElementNS(SVG_NS, 'stop');
    s1.setAttribute('offset', '0%'); s1.setAttribute('stop-color', '#0e2240');
    const s2 = document.createElementNS(SVG_NS, 'stop');
    s2.setAttribute('offset', '100%'); s2.setAttribute('stop-color', '#060d1f');
    bgGrad.appendChild(s1); bgGrad.appendChild(s2);
    defs.appendChild(bgGrad);

    // Animated caustics filter: feTurbulence generates organic noise,
    // slowly drifting via baseFrequency animation. feColorMatrix tints
    // it to water-blue with low-contrast alpha for a uniform water tone.
    const filter = document.createElementNS(SVG_NS, 'filter');
    filter.setAttribute('id', 'water-caustics');
    filter.setAttribute('x', '-10%'); filter.setAttribute('y', '-10%');
    filter.setAttribute('width', '120%'); filter.setAttribute('height', '120%');

    const turb = document.createElementNS(SVG_NS, 'feTurbulence');
    turb.setAttribute('type', 'fractalNoise');
    turb.setAttribute('baseFrequency', '0.012 0.016');
    turb.setAttribute('numOctaves', '4');
    turb.setAttribute('seed', '7');
    const anim = document.createElementNS(SVG_NS, 'animate');
    anim.setAttribute('attributeName', 'baseFrequency');
    anim.setAttribute('dur', '40s');
    anim.setAttribute('values', '0.012 0.016;0.018 0.010;0.012 0.016');
    anim.setAttribute('repeatCount', 'indefinite');
    turb.appendChild(anim);

    const cm = document.createElementNS(SVG_NS, 'feColorMatrix');
    cm.setAttribute('type', 'matrix');
    cm.setAttribute('values',
        '0 0 0 0 0.15 ' +
        '0 0 0 0 0.40 ' +
        '0 0 0 0 0.75 ' +
        '0.15 0.15 0.15 0 0.05');

    filter.appendChild(turb);
    filter.appendChild(cm);
    defs.appendChild(filter);

    svg.appendChild(defs);

    const bg = document.createElementNS(SVG_NS, 'rect');
    bg.setAttribute('x', '0'); bg.setAttribute('y', '0');
    bg.setAttribute('width', String(MAP_W)); bg.setAttribute('height', String(MAP_H));
    bg.setAttribute('fill', 'url(#ocean-deep)');
    svg.appendChild(bg);
}

function drawCausticsOverlay(svg) {
    const caustics = document.createElementNS(SVG_NS, 'rect');
    caustics.setAttribute('x', '0'); caustics.setAttribute('y', '0');
    caustics.setAttribute('width', String(MAP_W)); caustics.setAttribute('height', String(MAP_H));
    caustics.setAttribute('filter', 'url(#water-caustics)');
    caustics.setAttribute('opacity', '0.4');
    caustics.setAttribute('pointer-events', 'none');
    svg.appendChild(caustics);
}

function drawOceanLabels(svg) {
    for (const o of OCEANS) {
        const label = document.createElementNS(SVG_NS, 'text');
        label.setAttribute('x', o.x);
        label.setAttribute('y', o.y);
        label.setAttribute('class', 'ocean-label');
        label.setAttribute('font-size', o.fontSize);
        if (o.rotation) {
            label.setAttribute('transform', 'rotate(' + o.rotation + ' ' + o.x + ' ' + o.y + ')');
        }
        label.textContent = o.name;
        svg.appendChild(label);
    }
}

// Returns a highlight class for valid targets during selection.
// 'attack-source': own territory that can attack (subtle)
// 'attack-target': enemy territory adjacent to selected source (strong)
// 'fortify-source': own territory that can fortify from (subtle)
// 'fortify-target': own territory adjacent to selected fortify source (strong)
function getTargetHighlight(territoryId) {
    if (!gameState) return null;
    const state = gameState.territories[territoryId];
    const cp = gameState.current_player;
    const phase = gameState.phase;

    if (phase === 'Reinforce' && !playerHasArmies() && !gameState.must_trade && !gameState.must_trade_now) {
        // Attack selection from Reinforce phase
        if (attackFrom === null) {
            if (state.owner === cp && state.armies >= 2) return 'highlight-source';
        } else {
            if (state.owner !== cp && areAdjacent(attackFrom, territoryId)) return 'highlight-attack-target';
        }
    }
    if (phase === 'Attack' && gameState.attack_from == null) {
        if (attackFrom === null) {
            if (state.owner === cp && state.armies >= 2) return 'highlight-source';
        } else {
            if (state.owner !== cp && areAdjacent(attackFrom, territoryId)) return 'highlight-attack-target';
        }
    }
    if (phase === 'Fortify' && !gameState.fortify_used && gameState.fortify_from == null) {
        if (fortifyFrom === null) {
            if (state.owner === cp && state.armies >= 2) return 'highlight-source';
        } else {
            if (state.owner === cp && territoryId !== fortifyFrom && areAdjacent(fortifyFrom, territoryId)) {
                return 'highlight-fortify-target';
            }
        }
    }
    return null;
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
    const highlight = getTargetHighlight(t.id);
    if (gameState && gameState.phase === 'Attack' && gameState.attack_from != null &&
        (t.id === gameState.attack_from || t.id === gameState.attack_to)) {
        path.setAttribute('stroke', '#e74c3c');
        path.setAttribute('stroke-width', '3');
    } else if (selectedTerritory === t.id || attackFrom === t.id || fortifyFrom === t.id) {
        path.setAttribute('stroke', '#fff');
        path.setAttribute('stroke-width', '2.5');
    } else if (highlight === 'highlight-attack-target') {
        path.setAttribute('stroke', '#ff6b6b');
        path.setAttribute('stroke-width', '3');
        path.setAttribute('class', 'territory-border highlight-attack-target');
    } else if (highlight === 'highlight-fortify-target') {
        path.setAttribute('stroke', '#51cf66');
        path.setAttribute('stroke-width', '3');
        path.setAttribute('class', 'territory-border highlight-fortify-target');
    } else if (highlight === 'highlight-source') {
        path.setAttribute('stroke', 'rgba(255,255,255,0.5)');
        path.setAttribute('stroke-width', '2');
        path.setAttribute('class', 'territory-border highlight-source');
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
    g.addEventListener('mouseenter', () => {
        if (getTargetHighlight(t.id)) Sound.uiTick();
    });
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
    addButton(buttonsEl, 'Speichern', () => saveGame(), 'btn-action btn-secondary');
    addButton(buttonsEl, 'Log', () => openLogModal(), 'btn-action btn-secondary');
    if (previousState && phase !== 'GameOver') {
        addButton(buttonsEl, 'Rückgängig', () => undoLastAction(), 'btn-action btn-secondary');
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
            Sound.warning();
            addButton(buttonsEl, 'Karten eintauschen', () => openCardsModal(), 'btn-action btn-danger');
        } else if (gameState.must_trade) {
            msgEl.textContent = 'Du hast 5+ Karten: Du musst mindestens ein Set eintauschen!';
            msgEl.className = 'warning';
            Sound.warning();
            addButton(buttonsEl, 'Karten (' + player.cards.length + ')', () => openCardsModal(), 'btn-action btn-danger');
        } else if (player.armies_available > 0) {
            msgEl.textContent = 'Platziere ' + player.armies_available + ' Armeen auf deinen Gebieten';
            addButton(buttonsEl, 'Karten (' + player.cards.length + ')', () => openCardsModal(), 'btn-action');
        } else {
            msgEl.textContent = 'Klicke dein Gebiet (min. 2 Armeen), dann ein Feindgebiet zum Angriff';
            addButton(buttonsEl, 'Karten (' + player.cards.length + ')', () => openCardsModal(), 'btn-action');
            addButton(buttonsEl, 'Zur Bewegung', () => sendAction("EndAttack"), 'btn-action');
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
    if (gameState.pending_dice) return;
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
            Sound.uiSelect();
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
            Sound.uiSelect();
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
            Sound.uiSelect();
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
    Sound.modalOpen();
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
    // Server-side dice: button rolls immediately, no value entry step.
    const nextBtn = document.getElementById('dice-count-next');
    if (gameState.server_dice) {
        nextBtn.textContent = 'Würfeln';
    } else {
        nextBtn.textContent = 'Weiter';
    }
    // Both sides can only roll one die: no count choice needed.
    if (maxAttackerDice === 1 && maxDefenderDice === 1) {
        attackerDiceCount = 1;
        defenderDiceCount = 1;
        diceCountNext();
    }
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
    if (gameState.server_dice) {
        // Server rolls the dice — send only the counts.
        // Result is shown in the confirm modal (maybeShowDiceConfirmModal).
        document.getElementById('dice-modal').classList.add('hidden');
        sendAction(
            { RollDice: { attacker_count: attackerDiceCount, defender_count: defenderDiceCount } }
        );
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

// One counter row per die value 1-6: − [count] +. Duplicate values
// (e.g. 6,6,5) are fully representable. The sum of all counters must
// equal the dice count chosen in step 1.
function renderDicePicker(containerId, dice, count) {
    const container = document.getElementById(containerId);
    container.innerHTML = '';
    for (let v = 1; v <= 6; v++) {
        const row = document.createElement('div');
        row.className = 'dice-counter-row';

        const label = document.createElement('span');
        label.className = 'dice-value-label';
        label.textContent = v;
        row.appendChild(label);

        const minus = document.createElement('button');
        minus.className = 'dice-btn dice-counter-btn';
        minus.textContent = '−';
        minus.addEventListener('click', () => {
            const idx = dice.indexOf(v);
            if (idx >= 0) {
                dice.splice(idx, 1);
                renderDicePicker(containerId, dice, count);
            }
        });
        row.appendChild(minus);

        const cnt = document.createElement('span');
        cnt.className = 'dice-count';
        cnt.textContent = dice.filter(d => d === v).length;
        row.appendChild(cnt);

        const plus = document.createElement('button');
        plus.className = 'dice-btn dice-counter-btn';
        plus.textContent = '+';
        plus.addEventListener('click', () => {
            if (dice.length < count) {
                dice.push(v);
                renderDicePicker(containerId, dice, count);
            }
        });
        row.appendChild(plus);

        container.appendChild(row);
    }
    const remaining = count - dice.length;
    const rem = document.createElement('div');
    rem.className = 'dice-remaining';
    rem.textContent = remaining > 0
        ? 'Noch ' + remaining + ' Würfel zu vergeben'
        : 'Alle Würfel vergeben';
    container.appendChild(rem);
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
    Sound.modalOpen();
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
    Sound.modalClose();
    document.getElementById('fortify-modal').classList.add('hidden');
    sendAction({ ResolveFortify: { armies: armies } });
}

// === Card Modal (privacy screen + trading) ===

function openCardsModal() {
    Sound.modalOpen();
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
    Sound.modalClose();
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
    Sound.modalClose();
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
    Sound.modalOpen();
    document.getElementById('missions-modal').classList.remove('hidden');
}

function openClaimModal() {
    Sound.modalOpen();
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
    Sound.modalClose();
    document.getElementById('occupy-modal').classList.add('hidden');
    sendAction({ OccupyTerritory: { armies: armies } });
}

// === Dice Confirm (server-side dice: show result, then confirm) ===

function maybeShowDiceConfirmModal() {
    if (!gameState || !gameState.pending_dice) {
        document.getElementById('dice-confirm-modal').classList.add('hidden');
        return;
    }
    const pd = gameState.pending_dice;
    const modal = document.getElementById('dice-confirm-modal');
    if (!modal.classList.contains('hidden')) return;
    renderDiceResult('dice-confirm-attacker', pd.attacker, 'attacker');
    renderDiceResult('dice-confirm-defender', pd.defender, 'defender');
    modal.classList.remove('hidden');
}

// Render dice values as visual badges matching the input picker style.
function renderDiceResult(containerId, dice, side) {
    const container = document.getElementById(containerId);
    container.innerHTML = '';
    // Sort descending, matching how resolve_attack compares them
    const sorted = [...dice].sort((a, b) => b - a);
    for (const v of sorted) {
        const badge = document.createElement('div');
        badge.className = 'dice-btn dice-result dice-result-' + side;
        badge.textContent = v;
        container.appendChild(badge);
    }
}

function submitDiceConfirm() {
    Sound.modalClose();
    document.getElementById('dice-confirm-modal').classList.add('hidden');
    sendAction('ConfirmDice');
}

function cancelDiceConfirm() {
    Sound.modalClose();
    document.getElementById('dice-confirm-modal').classList.add('hidden');
    sendAction('CancelDice');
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
    Sound.modalOpen();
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
    Sound.modalClose();
    document.getElementById('mission-view-modal').classList.add('hidden');
    document.getElementById('mission-confirm').classList.remove('hidden');
    document.getElementById('mission-revealed').classList.add('hidden');
}

// === Turn notification popups ===
// Transition-based: compared on every state change in sendAction/startGame.
// At most one popup per transition - a player change absorbs the placement/
// attack info into its own text, so popups never stack.

function notifCanPlace(s) {
    if (!s || s.pending_move || s.pending_dice || s.must_trade_now) return false;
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
    Sound.modalOpen();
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
    Sound.modalClose();
    document.getElementById('notif-modal').classList.add('hidden');
}

function maybeShowNotif(prev, curr, action) {
    if (!curr || curr.phase === 'GameOver') return;
    if (curr.pending_move || curr.pending_dice || curr.must_trade_now) return; // occupy/dice/cards modal has priority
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

// Map a completed action + state transition to sounds and visual effects.
function playActionEffects(action, prev, curr, success) {
    if (!success) { Sound.error(); return; }

    // --- Action-triggered sounds + effects ---
    if (action) {
        if (action.PlaceArmy !== undefined) {
            const t = action.PlaceArmy.territory;
            const owner = curr.territories[t].owner;
            const color = curr.players[owner] ? curr.players[owner].color : '#aaa';
            if (prev && prev.territories[t].owner === 255) {
                Sound.placeClaim();
                Particles.puff(t, color);
            } else {
                Sound.placeArmy();
                Particles.puff(t, color);
            }
        }
        if (action.Reinforce !== undefined) {
            Sound.placeArmy();
            const t = action.Reinforce.territory;
            const owner = curr.territories[t].owner;
            const color = curr.players[owner] ? curr.players[owner].color : '#aaa';
            Particles.puff(t, color);
        }
        if (action.TradeCards !== undefined) Sound.tradeCards();
        if (action.StartAttack !== undefined) {
            Sound.startAttack();
            // Spark at target territory
            if (action.StartAttack.to !== undefined) {
                Particles.impact(action.StartAttack.to, '#e74c3c');
            }
        }
        if (action.RollDice !== undefined || action.ResolveAttack !== undefined) {
            Sound.diceRoll();
            // Extract dice values for 3D animation
            let attDice = [], defDice = [];
            if (action.ResolveAttack) {
                attDice = action.ResolveAttack.attacker_dice || [];
                defDice = action.ResolveAttack.defender_dice || [];
            } else if (action.RollDice && curr.pending_dice) {
                // Server-side dice: PendingDice has fields 'attacker'/'defender'
                attDice = curr.pending_dice.attacker || [];
                defDice = curr.pending_dice.defender || [];
            }
            // Show 3D dice animation
            if (attDice.length > 0 || defDice.length > 0) {
                // Server dice: hide confirm modal during animation, show after
                const isServerRoll = action.RollDice !== undefined;
                if (isServerRoll) {
                    document.getElementById('dice-confirm-modal').classList.add('hidden');
                }
                Dice3D.roll(attDice, defDice, () => {
                    // Impact particles + sound after dice land
                    if (prev && prev.attack_from != null && prev.attack_to != null) {
                        const attLoss = prev.territories[prev.attack_from].armies - curr.territories[prev.attack_from].armies;
                        const defLoss = prev.territories[prev.attack_to].armies - curr.territories[prev.attack_to].armies;
                        if (defLoss > 0) {
                            Particles.impact(prev.attack_to, '#e74c3c');
                            Sound.attackWin();
                        }
                        if (attLoss > 0) {
                            Particles.impact(prev.attack_from, '#3498db');
                            if (defLoss === 0) Sound.attackLose();
                        }
                    }
                    if (isServerRoll) maybeShowDiceConfirmModal();
                });
            }
        }
        if (action.OccupyTerritory !== undefined) {
            Sound.conquer();
            // Big particle explosion at conquered territory
            if (prev && prev.pending_move) {
                const t = prev.pending_move.to;
                const owner = curr.territories[t].owner;
                const color = curr.players[owner] ? curr.players[owner].color : '#fff';
                Particles.conquest(t, color);
            }
        }
        if (action.ResolveFortify !== undefined) Sound.fortify();
        if (action.EndTurn !== undefined) Sound.endTurn();
        if (action.ClaimMission !== undefined) {
            Sound.victory();
            Particles.confetti();
        }
    }

    // --- State-transition effects (independent of action type) ---
    if (!prev) return;

    // Player change (hot-seat handoff)
    if (prev.current_player !== curr.current_player && curr.phase !== 'GameOver') {
        Sound.playerChange();
    }

    // Player eliminated
    for (let i = 0; i < curr.players.length; i++) {
        if (!prev.players[i].eliminated && curr.players[i].eliminated) {
            Sound.eliminated();
        }
    }

    // Territory conquered (owner changed, not during setup)
    if (curr.phase !== 'Setup' && curr.phase !== 'SetupPlace') {
        for (let i = 0; i < curr.territories.length; i++) {
            if (prev.territories[i].owner !== curr.territories[i].owner &&
                prev.territories[i].owner !== 255) {
                flashTerritory(i);
                const color = curr.players[curr.territories[i].owner]
                    ? curr.players[curr.territories[i].owner].color : '#fff';
                Particles.conquest(i, color);
            }
        }
    }

    // Game over
    if (curr.phase === 'GameOver' && prev.phase !== 'GameOver') {
        Sound.victory();
        Sound.fanfare();
        Particles.confetti();
    }
}

// Brief glow flash on a territory (conquest feedback)
function flashTerritory(territoryId) {
    const t = TERRITORIES.find(tt => tt.id === territoryId);
    if (!t) return;
    const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    circle.setAttribute('cx', t.cx);
    circle.setAttribute('cy', t.cy);
    circle.setAttribute('r', '30');
    circle.setAttribute('class', 'conquest-flash');
    document.getElementById('board').appendChild(circle);
    setTimeout(() => {
        if (circle.parentNode) circle.parentNode.removeChild(circle);
    }, 800);
}

async function sendAction(action, onSuccess, showResult) {
    try {
        // Buffer current state for undo (only overwritten on success)
        const stateBackup = JSON.parse(JSON.stringify(gameState));
        const response = await fetch('/api/action', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ state: gameState, action: action })
        });
        const data = await response.json();
        if (data.success) {
            const prev = gameState;
            previousState = stateBackup;
            gameState = data.state;
            selectedTerritory = null;
            attackFrom = null;
            fortifyFrom = null;
            render();
            if (action && (action.ResolveAttack || action.RollDice)) {
                showAttackLosses(prev, gameState);
            }
            if (showResult && data.message) {
                showNotif('Würfelergebnis', data.message, null);
            }
            maybeShowNotif(prev, gameState, action);
            playActionEffects(action, prev, gameState, true);
            if (onSuccess) onSuccess();
        } else {
            showMessage(data.message);
            playActionEffects(action, gameState, gameState, false);
        }
    } catch (e) {
        showMessage('Fehler: ' + e.message);
    }
}

function undoLastAction() {
    if (!previousState) return;
    Sound.undo();
    gameState = previousState;
    previousState = null;
    selectedTerritory = null;
    attackFrom = null;
    fortifyFrom = null;
    render();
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