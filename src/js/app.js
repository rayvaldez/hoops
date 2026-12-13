
import { ArduinoSensor } from "./arduino-sensor.js";
import { Connect3Hoops } from "./games/connect3hoops.js";
import { Connect4Hoops } from "./games/connect4hoops.js";
import { ThirtySecondShootout } from "./games/thirty-second-shootout.js";
import { HoopsOfWar } from "./games/hoops-of-war.js";
import { HeadToHeadShootout } from "./games/head-to-head-shootout.js";

const gameMenu = document.querySelector(".game-menu");
const gameArea = document.querySelector("#game-area");
const gameContainer = document.querySelector("#game-container");
// const backToMenu = document.querySelector("#back-to-menu");

const games = {
    "thirty-second-shootout": ThirtySecondShootout,
    "hoops-of-war": HoopsOfWar,
    "connect3hoops": Connect3Hoops,
    "connect4hoops": Connect4Hoops,
    "head-to-head-shootout": HeadToHeadShootout
};

let currentGame = null;
let arduinoSensor;

// Sports-arena header
document.body.classList.add("sports-arena-app");

const arenaHeader = document.createElement("header");
arenaHeader.className = "arena-header";
arenaHeader.innerHTML = `
    <div class="arena-brand"
     role="button"
     tabindex="0"
     aria-label="Return to game menu"
     title="Return to game menu">
        <div class="arena-brand-mark" aria-hidden="true">🏀</div>
        <div class="arena-brand-copy">
            <p>GO ARCADE</p>
            <h1>HOOPS ARENA</h1>
        </div>
    </div>
    <div class="arena-high-score-ticker" data-arena-high-score hidden
         aria-label="Head to Head Shootout high score">
        <span class="arena-high-score-track" data-arena-high-score-track></span>
    </div>
    <div class="arena-header-tag">3 GAMES · 1 COURT</div>
`;

document.body.prepend(arenaHeader);

// Discreet high-score ticker. It stays hidden until a valid record exists.
const arenaHighScoreStyle = document.createElement("style");
arenaHighScoreStyle.textContent = `
    .arena-high-score-ticker {
        flex: 0 1 340px;
        min-width: 0;
        max-width: 340px;
        overflow: hidden;
        margin: 0 18px;
        padding: 7px 12px;
        border-left: 1px solid rgba(255,255,255,.16);
        border-right: 1px solid rgba(255,255,255,.16);
        color: rgba(255,255,255,.82);
        font-size: 11px;
        font-weight: 700;
        letter-spacing: .09em;
        line-height: 1.3;
        text-transform: uppercase;
        white-space: nowrap;
    }
    .arena-high-score-track {
        display: inline-block;
        min-width: 100%;
        animation: arena-high-score-scroll 19s linear infinite;
    }
    @keyframes arena-high-score-scroll {
        0% { transform: translateX(100%); }
        100% { transform: translateX(-100%); }
    }
    @media (prefers-reduced-motion: reduce) {
        .arena-high-score-track { animation: none; }
    }
    @media (max-width: 700px) {
        .arena-high-score-ticker {
            flex-basis: 100%;
            max-width: none;
            margin: 6px 0 0;
            order: 3;
        }
    }
`;
document.head.appendChild(arenaHighScoreStyle);

const HEAD_TO_HEAD_HIGH_SCORE_KEY = "hoopsArena.headToHeadHighScore";
const arenaHighScoreTicker = arenaHeader.querySelector("[data-arena-high-score]");
const arenaHighScoreTrack = arenaHeader.querySelector("[data-arena-high-score-track]");

// Hidden settings. Game availability is stored independently from game state.
const GAME_SETTINGS_KEY = "hoopsArena.gameAvailability";
const GAME_LABELS = {
    "thirty-second-shootout": "30 Second Shootout",
    "hoops-of-war": "Hoops of War",
    "connect3hoops": "Connect 3 Hoops",
    "connect4hoops": "Connect 4 Hoops",
    "head-to-head-shootout": "Head to Head Shootout"
};
const DEFAULT_GAME_AVAILABILITY = Object.fromEntries(
    Object.keys(games).map((id) => [id, true])
);

function readGameAvailability() {
    try {
        const saved = JSON.parse(localStorage.getItem(GAME_SETTINGS_KEY) || "null");
        return Object.fromEntries(
            Object.keys(games).map((id) => [
                id,
                typeof saved?.[id] === "boolean" ? saved[id] : true
            ])
        );
    } catch (error) {
        console.warn("Could not read game availability settings:", error);
        return { ...DEFAULT_GAME_AVAILABILITY };
    }
}

let gameAvailability = readGameAvailability();
let settingsOpen = false;
let settingsSelection = 0;
let settingsConfirmClear = false;
let settingsHoldTimer = null;
let settingsHoldSource = null;

const settingsPanel = document.createElement("section");
settingsPanel.className = "arena-settings";
settingsPanel.hidden = true;
settingsPanel.setAttribute("role", "dialog");
settingsPanel.setAttribute("aria-modal", "true");
settingsPanel.setAttribute("aria-labelledby", "arena-settings-title");
settingsPanel.innerHTML = `
    <div class="arena-settings-card">
        <p class="arena-settings-eyebrow">HOOPS ARENA</p>
        <h2 id="arena-settings-title">SETTINGS</h2>
        <p class="arena-settings-help">LEFT / RIGHT: choose · START / ENTER: select</p>
        <div class="arena-settings-items" data-settings-items></div>
        <p class="arena-settings-footer">Hold EXIT or M for 3 seconds to close</p>
    </div>
`;
document.body.appendChild(settingsPanel);
const settingsItems = settingsPanel.querySelector("[data-settings-items]");

function settingsRows() {
    return [
        ...Object.keys(games).map((id) => ({
            id,
            label: GAME_LABELS[id] || id,
            type: "game"
        })),
        { id: "clear-high-score", label: "Clear Head to Head high score", type: "clear" }
    ];
}

function renderSettings() {
    const rows = settingsRows();
    settingsSelection = Math.max(0, Math.min(settingsSelection, rows.length - 1));

    if (settingsConfirmClear) {
        settingsItems.innerHTML = `
            <div class="arena-settings-confirm">
                <p>Clear the Head to Head high score?</p>
                <div class="arena-settings-choice" data-clear-choice>NO</div>
                <p class="arena-settings-hint">LEFT / RIGHT: choose · START: confirm</p>
            </div>
        `;
        return;
    }

    settingsItems.innerHTML = rows.map((row, index) => {
        const selected = index === settingsSelection;
        const value = row.type === "game"
            ? (gameAvailability[row.id] ? "ON" : "OFF")
            : "SELECT";
        return `
            <div class="arena-settings-row${selected ? " is-selected" : ""}"
                 data-settings-index="${index}" aria-current="${selected}">
                <span>${row.label}</span>
                <strong>${value}</strong>
            </div>
        `;
    }).join("");
}

function applyGameAvailability() {
    getAllGameCards().forEach((card) => {
        const enabled = gameAvailability[card.dataset.game] !== false;
        card.hidden = !enabled;
        card.disabled = !enabled;
        card.setAttribute("aria-hidden", String(!enabled));
    });
}

function openSettings() {
    if (currentGame || !gameArea.hidden) return;
    settingsOpen = true;
    settingsConfirmClear = false;
    settingsSelection = 0;
    renderSettings();
    settingsPanel.hidden = false;
    document.body.classList.add("arena-settings-open");
}

function closeSettings() {
    settingsOpen = false;
    settingsConfirmClear = false;
    settingsPanel.hidden = true;
    document.body.classList.remove("arena-settings-open");
    const cards = getGameCards().filter((card) => !card.hidden);
    if (cards.length) cards[0].focus();
}

function moveSettingsSelection(direction) {
    if (settingsConfirmClear) {
        const choice = settingsPanel.querySelector("[data-clear-choice]");
        const yes = choice?.textContent === "YES";
        if (direction === "LEFT" || direction === "RIGHT") {
            choice.textContent = yes ? "NO" : "YES";
        }
        return;
    }

    const count = settingsRows().length;
    settingsSelection = (settingsSelection + (direction === "RIGHT" ? 1 : -1) + count) % count;
    renderSettings();
}

function activateSettingsSelection() {
    if (settingsConfirmClear) {
        const choice = settingsPanel.querySelector("[data-clear-choice]")?.textContent;
        if (choice === "YES") {
            localStorage.removeItem(HEAD_TO_HEAD_HIGH_SCORE_KEY);
            updateArenaHighScoreTicker(null);
            window.dispatchEvent(new StorageEvent("storage", {
                key: HEAD_TO_HEAD_HIGH_SCORE_KEY,
                oldValue: null,
                newValue: null
            }));
        }
        settingsConfirmClear = false;
        renderSettings();
        return;
    }

    const row = settingsRows()[settingsSelection];
    if (!row) return;

    if (row.type === "game") {
        gameAvailability[row.id] = !gameAvailability[row.id];
        try {
            localStorage.setItem(GAME_SETTINGS_KEY, JSON.stringify(gameAvailability));
        } catch (error) {
            console.warn("Could not save game availability settings:", error);
        }
        applyGameAvailability();
        renderSettings();
    } else {
        settingsConfirmClear = true;
        renderSettings();
    }
}

function beginSettingsHold(source) {
    // Start timing immediately, including when EXIT is pressed during a game.
    // The normal EXIT event returns to the menu while the hold continues.
    if (settingsHoldTimer) return;
    settingsHoldSource = source;
    const holdStartedAt = performance.now();
    settingsHoldTimer = window.setTimeout(() => {
        settingsHoldTimer = null;
        settingsHoldSource = null;

        // If the hold began in a game, EXIT has normally already returned
        // to the menu. Keep this guard for serial/event ordering differences.
        if (currentGame || !gameArea.hidden) showMenu();

        // Use the elapsed time as a guard against an early timer callback.
        if (performance.now() - holdStartedAt < 3000) {
            beginSettingsHold(source);
            return;
        }

        if (settingsOpen) closeSettings();
        else openSettings();
    }, 3000);
}

function endSettingsHold(source) {
    if (settingsHoldSource !== source) return;
    clearTimeout(settingsHoldTimer);
    settingsHoldTimer = null;
    settingsHoldSource = null;
}


function readArenaHighScore() {
    try {
        const raw = localStorage.getItem(HEAD_TO_HEAD_HIGH_SCORE_KEY);
        if (!raw) return null;

        const record = JSON.parse(raw);
        const name = typeof record?.name === "string" ? record.name.trim() : "";
        const score = Number(record?.score);

        if (!name || !Number.isFinite(score) || score <= 0) return null;
        return { name: name.slice(0, 4), score };
    } catch (error) {
        console.warn("Could not read the Arena high score:", error);
        return null;
    }
}

function updateArenaHighScoreTicker(record = readArenaHighScore()) {
    if (!record) {
        arenaHighScoreTicker.hidden = true;
        arenaHighScoreTrack.textContent = "";
        return;
    }

    arenaHighScoreTrack.textContent =
        `🏆 HEAD TO HEAD HIGH SCORE  ·  ${record.name}  ·  ${record.score} POINTS 🏆`;
    arenaHighScoreTicker.hidden = false;
}

updateArenaHighScoreTicker();

// Refresh immediately when Head to Head Shootout saves a new record.
window.addEventListener("hoopsArena:highscore-updated", (event) => {
    updateArenaHighScoreTicker(event.detail);
});

// Also refresh if the record changes in another browser tab.
window.addEventListener("storage", (event) => {
    if (event.key === HEAD_TO_HEAD_HIGH_SCORE_KEY) {
        updateArenaHighScoreTicker();
    }
});

// Allow the logo and title to return to the game menu.
const arenaBrand = arenaHeader.querySelector(".arena-brand");

arenaBrand.addEventListener("click", () => {
    showMenu();
});

// Also support keyboard activation.
arenaBrand.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        showMenu();
    }
});

// Persistent Arduino status bar
const arduinoFooter = document.createElement("footer");
arduinoFooter.className = "app-arduino-footer";
arduinoFooter.dataset.state = "disconnected";
arduinoFooter.innerHTML = `
    <div class="arduino-status-copy">
        <span class="arduino-status-dot" data-arduino-dot
              aria-hidden="true"></span>
        <div class="arduino-status-text">
            <strong>HARDWARE SENSOR</strong>
            <span data-arduino-status role="status" aria-live="polite">
                ARDUINO not connected
            </span>
        </div>
    </div>

    <button
        class="shootout-button arduino-connect-button"
        data-action="connect-arduino"
        type="button">
        CONNECT ARDUINO
    </button>
`;

document.body.appendChild(arduinoFooter);

const arduinoButton = arduinoFooter.querySelector(
    '[data-action="connect-arduino"]'
);

function updateArduinoUI(message) {
    const status = arduinoFooter.querySelector("[data-arduino-status]");

    const connected = Boolean(arduinoSensor?.connected);
    const connecting =
        !connected && /select.*port|connecting/i.test(message);

    if (status) {
        status.textContent = message;
    }

    arduinoFooter.dataset.state = connected
        ? "connected"
        : connecting
            ? "connecting"
            : /failed|unavailable|error/i.test(message)
                ? "error"
                : "disconnected";

    arduinoButton.textContent = connected
        ? "DISCONNECT ARDUINO"
        : connecting
            ? "CONNECTING…"
            : "Connect";

    arduinoButton.disabled = connecting;
}


// Hold-to-scroll is deliberately limited to Head-to-Head name entry.
let nameScrollDelayTimer = null;
let nameScrollInterval = null;

function stopNameCharacterScroll() {
    if (nameScrollDelayTimer !== null) {
        clearTimeout(nameScrollDelayTimer);
        nameScrollDelayTimer = null;
    }
    if (nameScrollInterval !== null) {
        clearInterval(nameScrollInterval);
        nameScrollInterval = null;
    }
}

function startNameCharacterScroll(direction) {
    stopNameCharacterScroll();

    if (
        !(currentGame instanceof HeadToHeadShootout) ||
        !currentGame.isNameEntryActive()
    ) {
        return;
    }

    // A quick tap moves once. Repeating begins only after the hold delay.
    nameScrollDelayTimer = window.setTimeout(() => {
        nameScrollDelayTimer = null;

        if (
            !(currentGame instanceof HeadToHeadShootout) ||
            !currentGame.isNameEntryActive()
        ) {
            stopNameCharacterScroll();
            return;
        }

        nameScrollInterval = window.setInterval(() => {
            if (
                !(currentGame instanceof HeadToHeadShootout) ||
                !currentGame.isNameEntryActive()
            ) {
                stopNameCharacterScroll();
                return;
            }

            currentGame.moveNameCharacter(direction);
        }, 85);
    }, 325);
}

// One sensor instance for the entire app.
arduinoSensor = new ArduinoSensor({
    onShot: (player = 1) => {
        if (currentGame instanceof ThirtySecondShootout) {
            currentGame.registerShot();
        }

        if (currentGame instanceof HeadToHeadShootout) {
            currentGame.registerShot(player);
        }
        
        if (currentGame instanceof Connect3Hoops) {
            currentGame.handleShot();
        }
    },

    onStart: () => {
        if (settingsOpen) {
            activateSettingsSelection();
            return;
        }
        if (currentGame instanceof HeadToHeadShootout && currentGame.isNameEntryActive()) {
            currentGame.confirmNameCharacter();
            return;
        }
        if (currentGame instanceof Connect3Hoops) {
            currentGame.stopFirstTurnWheel();
            return;
        }

        startSelectedGame();
    },

    onLeft: () => {
        if (settingsOpen) {
            moveSettingsSelection("LEFT");
            return;
        }
        if (currentGame instanceof HeadToHeadShootout && currentGame.isNameEntryActive()) {
            currentGame.moveNameCharacter(-1);
            startNameCharacterScroll(-1);
            return;
        }
        if (currentGame instanceof Connect3Hoops) {
            currentGame.moveSelection(-1);
            return;
        }

        moveMenuSelection("LEFT");
    },

    onRight: () => {
        if (settingsOpen) {
            moveSettingsSelection("RIGHT");
            return;
        }
        if (currentGame instanceof HeadToHeadShootout && currentGame.isNameEntryActive()) {
            currentGame.moveNameCharacter(1);
            startNameCharacterScroll(1);
            return;
        }
        if (currentGame instanceof Connect3Hoops) {
            currentGame.moveSelection(1);
            return;
        }

        moveMenuSelection("RIGHT");
    },

    onLeftRelease: stopNameCharacterScroll,
    onRightRelease: stopNameCharacterScroll,

    onExitPress: () => beginSettingsHold("arduino"),
    onExitRelease: () => endSettingsHold("arduino"),

    onExit: () => {
        if (currentGame) {
            console.log("Exiting current game due to Arduino EXIT command");
            showMenu();
        }
    },

    onStatusChange: updateArduinoUI
});

updateArduinoUI("Hoop not connected");


// The button remains available on the menu and in every game.
arduinoButton.addEventListener("click", async () => {
    if (arduinoSensor.connected) {
        await arduinoSensor.disconnect();
    } else {
        await arduinoSensor.connect();
    }
});

function launchGame(gameId) {
    const Game = games[gameId];

    if (!Game) {
        console.error(`Game not found: ${gameId}`);
        return;
    }

    if (currentGame) {
        currentGame.destroy?.();
    }

    gameMenu.hidden = true;
    gameArea.hidden = false;
    gameContainer.innerHTML = "";

    // Pass the shared sensor into the game.
    currentGame = new Game(gameContainer, arduinoSensor, showMenu);
    arduinoSensor.sendCommand("BEGIN");
    currentGame.start();
}

function showMenu() {
    stopNameCharacterScroll();

    if (currentGame) {
        currentGame.destroy?.();
        currentGame = null;
    }

    gameArea.hidden = true;
    gameMenu.hidden = false;
    gameContainer.innerHTML = "";
    arduinoSensor.endGame();

    // Deliberately keep the shared Arduino connection open.
}

function getAllGameCards() {
    return [...document.querySelectorAll(".game-card")];
}

function getGameCards() {
    return getAllGameCards().filter((card) => !card.hidden && !card.disabled);
}

function moveMenuSelection(direction) {
    // Only navigate when the game menu is visible.
    if (gameMenu.hidden) return;

    const cards = getGameCards();
    if (!cards.length) return;

    const currentIndex = cards.indexOf(document.activeElement);

    let nextIndex;

    if (currentIndex === -1) {
        nextIndex = direction === "RIGHT" ? 0 : cards.length - 1;
    } else {
        nextIndex =
            (currentIndex + (direction === "RIGHT" ? 1 : -1) + cards.length)
            % cards.length;
    }

    cards[nextIndex].focus();
}

function startSelectedGame() {
    if (settingsOpen) {
        activateSettingsSelection();
        return;
    }
    if (!gameMenu.hidden) {
        const cards = getGameCards();

        const selectedCard = cards.includes(document.activeElement)
            ? document.activeElement
            : cards[0];

        selectedCard?.click();
        return;
    }

    // If a game is already open, activate its start/play-again button.
    const gameStartButton = gameContainer.querySelector(
        "[data-start-game]"
    );

    gameStartButton?.click();
}

document.querySelectorAll(".game-card").forEach((button) => {
    button.addEventListener("click", () => {
        if (button.hidden || button.disabled) return;
        launchGame(button.dataset.game);
    });
});

applyGameAvailability();

// Keyboard access: hold M for three seconds to open/close settings.
document.addEventListener("keydown", (event) => {
    if (event.key.toLowerCase() === "m" && !event.repeat) {
        event.preventDefault();
        beginSettingsHold("keyboard");
        return;
    }

    if (!settingsOpen) return;
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        event.preventDefault();
        moveSettingsSelection(event.key === "ArrowRight" ? "RIGHT" : "LEFT");
    } else if (event.key === "Enter") {
        event.preventDefault();
        activateSettingsSelection();
    } else if (event.key === "Escape") {
        event.preventDefault();
        if (settingsConfirmClear) {
            settingsConfirmClear = false;
            renderSettings();
        } else {
            closeSettings();
        }
    }
});

document.addEventListener("keyup", (event) => {
    if (event.key.toLowerCase() === "m") endSettingsHold("keyboard");
});
window.addEventListener("blur", () => {
    if (settingsHoldTimer) {
        clearTimeout(settingsHoldTimer);
        settingsHoldTimer = null;
        settingsHoldSource = null;
    }
});