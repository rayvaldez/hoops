
export class HeadToHeadShootout {
  constructor(container, arduinoSensor = null) {
    this.container = container;
    this.arduinoSensor = arduinoSensor;

    this.scores = { 1: 0, 2: 0 };
    this.timeRemaining = 30;
    this.timerInterval = null;
    this.gameStarted = false;
    this.gameOver = false;
    this.hoopTimeouts = [];
    this.countdownInterval = null;
    this.nameEntry = null;
    this.highScoreStorageKey = "hoopsArena.headToHeadHighScore";
    this.nameCharacters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789".split("");

    this.render();
    this.cacheElements();
    this.bindControls();
    this.updateDisplay();

    this.handleKeyboardShot = this.handleKeyboardShot.bind(this);
    document.addEventListener('keydown', this.handleKeyboardShot);
  }

  render() {
    this.container.innerHTML = `
      <section class="head-to-head-game tug-game"
               aria-label="Head to Head Shootout">

        <header class="tug-header">
          <div>
            <h3>Head to Head Shootout</h3>
            <p class="tug-subtitle">
              Shoot as many baskets as you can in 30 seconds!
            </p>
          </div>

          <div class="tug-round-badge">
            <span class="tug-status-dot"></span>
            <span data-game-status>READY TO PLAY</span>
          </div>
        </header>

        <div class="tug-arena head-to-head-arena"
             data-shootout-arena>

          <div class="tug-player tug-player--one">
            <span class="tug-player-number">PLAYER 1</span>
            <h2>Blue Team</h2>
            <div class="tug-score" data-score="1">0</div>
            <span class="tug-player-hint">Shoot at your hoop!</span>
          </div>

          <div class="tug-player tug-player--two">
            <span class="tug-player-number">PLAYER 2</span>
            <h2>Orange Team</h2>
            <div class="tug-score" data-score="2">0</div>
            <span class="tug-player-hint">Shoot at your hoop!</span>
          </div>

          <!-- Central shot clock replaces the rope -->
          <div class="head-to-head-clock-area">
            <span class="head-to-head-clock-label">TIME REMAINING</span>

            <div class="head-to-head-clock"
                 data-shot-clock
                 aria-live="off">
              30
            </div>

            <span class="head-to-head-clock-caption"
                  data-clock-caption>
              SECONDS
            </span>
          </div>

          <!-- The same two basketball hoops as Hoops of War -->
          <div class="tug-hoops">
            <div class="tug-hoop-zone tug-hoop-zone--one"
                 data-hoop="1">
              <div class="tug-hoop-glow"></div>
              <div class="tug-backboard"></div>
              <div class="tug-hoop">
                <div class="tug-net"></div>
              </div>
              <div class="tug-hoop-base"></div>
              <span class="tug-hoop-label">PLAYER 1 HOOP</span>
              <span class="tug-score-feedback"
                    data-feedback="1"
                    aria-live="polite">BASKET!</span>
            </div>

            <div class="tug-hoop-zone tug-hoop-zone--two"
                 data-hoop="2">
              <div class="tug-hoop-glow"></div>
              <div class="tug-backboard"></div>
              <div class="tug-hoop">
                <div class="tug-net"></div>
              </div>
              <div class="tug-hoop-base"></div>
              <span class="tug-hoop-label">PLAYER 2 HOOP</span>
              <span class="tug-score-feedback"
                    data-feedback="2"
                    aria-live="polite">BASKET!</span>
            </div>
          </div>

          <!-- Start and result overlay -->
          <div class="tug-overlay" data-game-overlay>
            <div class="tug-overlay-card">
              <span class="tug-overlay-icon"
                    data-overlay-icon>🏀</span>

              <p class="tug-eyebrow"
                 data-overlay-eyebrow>READY?</p>

              <h2 data-overlay-title>
                Head to Head Shootout
              </h2>

              <p data-overlay-message>
                You have 30 seconds to score as many baskets
                as possible. The player with the highest score wins!
              </p>

              <button class="tug-button"
                      type="button"
                      data-start-game>
                START GAME
              </button>
            </div>
          </div>
        </div>

        <footer class="tug-footer">
          <div class="tug-footer-tip">
            <span class="tug-tip-icon">🏀</span>
            <span>
              Both players shoot simultaneously. Every basket counts!
            </span>
          </div>
        </footer>
      </section>
    `;
  }

  cacheElements() {
    this.arena = this.container.querySelector(
      "[data-shootout-arena]"
    );

    this.status = this.container.querySelector(
      "[data-game-status]"
    );

    this.overlay = this.container.querySelector(
      "[data-game-overlay]"
    );

    this.startButton = this.container.querySelector(
      "[data-start-game]"
    );

    this.clock = this.container.querySelector(
      "[data-shot-clock]"
    );

    this.clockCaption = this.container.querySelector(
      "[data-clock-caption]"
    );
  }

  bindControls() {
    this.startButton.addEventListener("click", () => {
      this.startGame();
    });
  }

  handleKeyboardShot(event) {
    if (event.repeat) return;
    if (this.isNameEntryActive()) {
      if (event.key === "ArrowLeft") { event.preventDefault(); this.moveNameCharacter(-1); }
      else if (event.key === "ArrowRight") { event.preventDefault(); this.moveNameCharacter(1); }
      else if (event.key === "Enter") { event.preventDefault(); this.confirmNameCharacter(); }
      return;
    }
    if (!this.gameStarted) return;

    // Don't trigger shots while typing in form fields
    const target = event.target;
    if (
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement ||
        target.isContentEditable
    ) {
        return;
    }

    const key = event.key.toLowerCase();

    if (key === 'a') {
        event.preventDefault();
        this.registerShot(1);
    } else if (key === 'l') {
        event.preventDefault();
        this.registerShot(2);
    }
}

  start() {
    this.resetGame();
  }

  startGame() {
    if (this.gameStarted) return;

    this.clearTimer();

    this.scores = { 1: 0, 2: 0 };
    this.timeRemaining = 30;
    this.gameOver = false;

    this.updateDisplay();

    const overlay = this.overlay;
    const overlayTitle = overlay.querySelector("[data-overlay-title]");
    const overlayMessage = overlay.querySelector("[data-overlay-message]");
    const overlayIcon = overlay.querySelector("[data-overlay-icon]");

    overlay.classList.remove("is-hidden");

    overlayTitle.textContent = "Get Ready!";
    overlayMessage.textContent = "The shootout begins in...";
    overlayIcon.textContent = "🏀";

    this.startButton.style.display = "none";

    // Create the countdown without replacing the overlay's HTML.
    let countdown = 3;

    let countdownDisplay = overlay.querySelector(
        ".head-to-head-countdown"
    );

    if (!countdownDisplay) {
        countdownDisplay = document.createElement("div");
        countdownDisplay.className = "head-to-head-countdown";
        overlay.querySelector(".tug-overlay-card").appendChild(
            countdownDisplay
        );
    }

    countdownDisplay.textContent = countdown;

    this.countdownInterval = setInterval(() => {
        countdown--;

        if (countdown > 0) {
            countdownDisplay.textContent = countdown;
        } else {
            clearInterval(this.countdownInterval);
            this.countdownInterval = null;

            countdownDisplay.remove();

            overlay.classList.add("is-hidden");

            this.beginShootout();
        }
    }, 1000);
}

beginShootout() {
    this.gameStarted = true;
    this.gameOver = false;

    this.status.textContent = "GAME IN PROGRESS";

    this.startTimer();
}

startTimer() {
    // Make sure an existing timer is not running.
    if (this.timerInterval) {
        clearInterval(this.timerInterval);
    }

    this.timerInterval = setInterval(() => {
        if (this.timeRemaining > 0) {
            this.timeRemaining--;
            this.updateDisplay();
        }

        if (this.timeRemaining <= 0) {
            this.endGame();
        }
    }, 1000);
}

  /**
   * Call this when a player-specific Arduino shot event arrives.
   *
   * Player 1: registerShot(1) from SHOT_A
   * Player 2: registerShot(2) from SHOT_B
   */
  registerShot(player) {
    if (!this.gameStarted || this.gameOver) return;
    if (player !== 1 && player !== 2) return;

    this.scores[player]++;

    this.flashHoop(player);
    this.updateDisplay();
  }

  flashHoop(player) {
    const hoop = this.container.querySelector(
      `[data-hoop="${player}"]`
    );

    if (!hoop) return;

    hoop.classList.remove("is-scoring");

    // Restart the animation if another basket arrives quickly.
    void hoop.offsetWidth;
    hoop.classList.add("is-scoring");

    const timeout = window.setTimeout(() => {
      hoop.classList.remove("is-scoring");
    }, 1400);

    this.hoopTimeouts.push(timeout);
  }

  updateDisplay() {
    this.container.querySelector('[data-score="1"]').textContent =
      this.scores[1];

    this.container.querySelector('[data-score="2"]').textContent =
      this.scores[2];

    this.clock.textContent = this.timeRemaining;

    this.clock.classList.remove(
      "is-warning",
      "is-danger",
      "is-last-second"
    );

    if (this.timeRemaining <= 10 && this.timeRemaining > 5) {
      this.clock.classList.add("is-warning");
    } else if (this.timeRemaining <= 5 && this.timeRemaining > 0) {
      this.clock.classList.add("is-danger");
      this.clock.style.setProperty(
        "--clock-urgency",
        `${6 - this.timeRemaining}`
      );
    } else if (this.timeRemaining === 0) {
      this.clock.classList.add("is-last-second");
    }

    this.clockCaption.textContent =
      this.timeRemaining === 1 ? "SECOND" : "SECONDS";
  }

  endGame() {
    // this.sensor?.endGame();
    if (this.gameOver) return;
    this.arduinoSensor?.endGame();

    this.clearTimer();

    this.gameStarted = false;
    this.gameOver = true;
    this.timeRemaining = 0;

    this.status.textContent = "GAME OVER";

    this.updateDisplay();

    let title;
    let message;
    let icon;

    if (this.scores[1] > this.scores[2]) {
        title = "Blue Team Wins!";
        message = "Congratulations, Blue Team!";
        icon = "🏆";
    } else if (this.scores[2] > this.scores[1]) {
        title = "Orange Team Wins!";
        message = "Congratulations, Orange Team!";
        icon = "🏆";
    } else {
        title = "It's a Tie!";
        message = "Both teams scored the same number of baskets!";
        icon = "🤝";
    }

    this.container.querySelector("[data-overlay-icon]").textContent = icon;

    this.container.querySelector("[data-overlay-eyebrow]").textContent =
        "TIME'S UP!";

    this.container.querySelector("[data-overlay-title]").textContent =
        title;

    this.container.querySelector("[data-overlay-message]").textContent =
        `Final score: ${this.scores[1]} – ${this.scores[2]}`;

    this.startButton.textContent = "PLAY AGAIN";
    this.startButton.style.display = "block";

    this.overlay.classList.remove("is-hidden");

    let winningPlayer = null;
    if (this.scores[1] > this.scores[2]) winningPlayer = 1;
    if (this.scores[2] > this.scores[1]) winningPlayer = 2;
    if (winningPlayer !== null) {
      const previousRecord = this.readHighScore();
      const winningScore = this.scores[winningPlayer];
      if (!previousRecord || winningScore > Number(previousRecord.score || 0)) {
        this.beginNameEntry(winningPlayer, winningScore);
      }
    }
}


  readHighScore() {
    try {
      const saved = localStorage.getItem(this.highScoreStorageKey);
      return saved ? JSON.parse(saved) : null;
    } catch (error) {
      console.warn("Could not read the Head to Head high score:", error);
      return null;
    }
  }

  isNameEntryActive() { return Boolean(this.nameEntry?.active); }

  beginNameEntry(player, score) {
    this.nameEntry = { active: true, player, score, characters: ["", "", "", ""], position: 0, characterIndex: 0 };
    this.startButton.style.display = "none";
    this.renderNameEntry();
  }

  moveNameCharacter(direction) {
    if (!this.isNameEntryActive()) return;
    const length = this.nameCharacters.length;
    this.nameEntry.characterIndex = (this.nameEntry.characterIndex + direction + length) % length;
    this.renderNameEntry();
  }

  confirmNameCharacter() {
    if (!this.isNameEntryActive()) return;
    const entry = this.nameEntry;
    entry.characters[entry.position] = this.nameCharacters[entry.characterIndex];
    if (entry.position < 3) {
      entry.position++;
      // Keep the current character selected for the next slot.
      this.renderNameEntry();
      return;
    }

    const name = entry.characters.join("");
    if (this.isProfaneName(name)) {
      entry.characters = ["", "", "", ""];
      entry.position = 0;
      // Preserve the last selected character when the user retries.
      this.renderNameEntry("That name isn't allowed. Please choose another.");
      return;
    }

    const record = { name, score: entry.score, player: entry.player, savedAt: new Date().toISOString() };
    try {
      localStorage.setItem(this.highScoreStorageKey, JSON.stringify(record));
      window.dispatchEvent(new CustomEvent("hoopsArena:highscore-updated", {
        detail: record
      }));
    } catch (error) {
      console.warn("Could not save the Head to Head high score:", error);
      this.renderNameEntry("Unable to save the record in this browser. Please try again.");
      return;
    }

    entry.active = false;
    this.overlay.querySelector("[data-name-entry]")?.remove();
    this.overlay.querySelector("[data-overlay-eyebrow]").textContent = "NEW HIGH SCORE!";
    this.overlay.querySelector("[data-overlay-title]").textContent = `${name} sets the record!`;
    this.overlay.querySelector("[data-overlay-message]").textContent =
      `${name} recorded ${entry.score} points for ${entry.player === 1 ? "Blue Team" : "Orange Team"}.`;
    this.overlay.querySelector("[data-overlay-icon]").textContent = "🏆";
    this.startButton.textContent = "PLAY AGAIN";
    this.startButton.style.display = "block";
  }

  isProfaneName(name) {
    const normalized = name.toLowerCase().replace(/@/g, "a").replace(/0/g, "o")
      .replace(/[1!|]/g, "i").replace(/3/g, "e").replace(/4/g, "a")
      .replace(/[5$]/g, "s").replace(/7/g, "t").replace(/[^a-z]/g, "");
    return /^(?:fuck|shit|cunt|dick|piss|cock|twat|wank|slut|whor)$/i.test(normalized);
  }

  renderNameEntry(errorMessage = "") {
    let picker = this.overlay.querySelector("[data-name-entry]");
    if (!picker) {
      picker = document.createElement("div");
      picker.dataset.nameEntry = "";
      picker.style.cssText =
        "margin:18px auto 0;max-width:420px;text-align:center;color:inherit;";
      this.overlay.querySelector(".tug-overlay-card").appendChild(picker);
    }

    const entry = this.nameEntry;
    const chars = this.nameCharacters;
    const total = chars.length;
    const selectedIndex = entry.characterIndex;
    const visibleOffsets = [-2, -1, 0, 1, 2];

    const characterWindow = visibleOffsets.map((offset) => {
      const index = (selectedIndex + offset + total) % total;
      const character = chars[index];
      const isSelected = offset === 0;
      const distance = Math.abs(offset);
      const opacity = isSelected ? 1 : distance === 1 ? 0.52 : 0.2;
      const scale = isSelected ? 1 : distance === 1 ? 0.82 : 0.66;

      return `
        <span
          aria-hidden="${isSelected ? "false" : "true"}"
          ${isSelected ? 'aria-current="true"' : ""}
          style="
            display:inline-flex;
            align-items:center;
            justify-content:center;
            width:42px;
            height:58px;
            flex:0 0 42px;
            font-size:${isSelected ? "48px" : "29px"};
            line-height:1;
            font-weight:${isSelected ? "900" : "700"};
            opacity:${opacity};
            transform:scale(${scale});
            transition:opacity 220ms ease, transform 220ms ease, font-size 220ms ease;
            animation:hha-character-fade-in 260ms ease both;
            color:${isSelected ? "inherit" : "currentColor"};
            ${isSelected ? "text-shadow:0 0 18px rgba(255,255,255,.35);" : ""}
          "
        >${character}</span>`;
    }).join("");

    const slots = entry.characters.map((character, index) => {
      const active = index === entry.position;
      return `<span style="
        display:inline-flex;
        align-items:center;
        justify-content:center;
        width:42px;
        height:48px;
        margin:0 4px;
        border-bottom:3px solid ${active ? "currentColor" : "rgba(255,255,255,.35)"};
        font-size:30px;
        font-weight:800;
      ">${character || "_"}</span>`;
    }).join("");

    picker.innerHTML = `
      <style>
        @keyframes hha-character-fade-in {
          from { opacity: 0; transform: translateY(5px) scale(.88); }
          to { transform: translateY(0) scale(var(--hha-scale, 1)); }
        }
        @media (prefers-reduced-motion: reduce) {
          [data-name-character-window] span { animation:none !important; transition:none !important; }
        }
      </style>
      <p style="margin:0 0 10px;font-weight:700;">NEW HIGH SCORE</p>
      <p style="margin:0 0 10px;font-weight:700;">Enter Your Name</p>
      <div aria-label="Name so far" style="white-space:nowrap;">${slots}</div>

      <div
        data-name-character-window
        role="group"
        aria-label="Character selector. The bright centre character is selected."
        style="
          display:flex;
          align-items:center;
          justify-content:center;
          gap:2px;
          max-width:300px;
          height:66px;
          margin:12px auto 0;
          overflow:hidden;
          -webkit-mask-image:linear-gradient(to right, transparent 0%, black 15%, black 85%, transparent 100%);
          mask-image:linear-gradient(to right, transparent 0%, black 15%, black 85%, transparent 100%);
        "
      >${characterWindow}</div>

      <p aria-live="polite" style="margin:2px 0 0;font-size:13px;">
        SELECTED: <strong>${chars[selectedIndex]}</strong>
      </p>
      <p style="margin:10px 0 0;font-size:13px;">LEFT / RIGHT: choose · START: confirm</p>
      <p role="alert" style="min-height:20px;margin:8px 0 0;color:#ffb4a9;font-weight:700;">${errorMessage}</p>`;
  }

  clearTimer() {
    if (this.timerInterval) {
        clearInterval(this.timerInterval);
        this.timerInterval = null;
    }

    if (this.countdownInterval) {
        clearInterval(this.countdownInterval);
        this.countdownInterval = null;
    }
}

  resetGame() {
    this.clearTimer();
    this.nameEntry = null;
    this.overlay?.querySelector("[data-name-entry]")?.remove();

    this.scores = { 1: 0, 2: 0 };
    this.timeRemaining = 30;
    this.gameStarted = false;
    this.gameOver = false;

    this.status.textContent = "READY TO PLAY";
    this.startButton.textContent = "START GAME";
    this.startButton.style.display = "block";

    this.container.querySelector(
      "[data-overlay-icon]"
    ).textContent = "🏀";

    this.container.querySelector(
      "[data-overlay-eyebrow]"
    ).textContent = "READY?";

    this.container.querySelector(
      "[data-overlay-title]"
    ).textContent = "Head to Head Shootout";

    this.container.querySelector(
      "[data-overlay-message]"
    ).textContent =
      "You have 30 seconds to score as many baskets as possible. The player with the highest score wins!";

    this.overlay.classList.remove("is-hidden");

    this.clock.classList.remove(
      "is-warning",
      "is-danger",
      "is-last-second"
    );

    this.clock.style.removeProperty("--clock-urgency");

    this.container.querySelectorAll(".tug-hoop-zone").forEach((hoop) => {
      hoop.classList.remove("is-scoring");
    });

    this.hoopTimeouts.forEach((timeout) => {
      window.clearTimeout(timeout);
    });

    this.hoopTimeouts = [];

    this.updateDisplay();
  }

  destroy() {
    this.clearTimer();
    this.nameEntry = null;

    document.removeEventListener('keydown', this.handleKeyboardShot);

    this.hoopTimeouts.forEach((timeout) => {
      window.clearTimeout(timeout);
    });

    this.hoopTimeouts = [];

    // The Arduino sensor is shared with the rest of the app.
    // Do not disconnect it here.

    this.container.innerHTML = "";
  }
}
