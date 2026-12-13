
/** Shared Web Serial reader for Hoops Arena. */
export class ArduinoSensor {
    constructor({
    onShot = () => {},
    onStart = () => {},
    onLeft = () => {},
    onRight = () => {},
    onLeftRelease = () => {},
    onRightRelease = () => {},
    onExit = () => {},
    onExitPress = () => {},
    onExitRelease = () => {},
    onStatusChange = () => {},
    cooldownMs = 700
    } = {}) {
    this.onShot = onShot;
    this.onStart = onStart;
    this.onLeft = onLeft;
    this.onRight = onRight;
    this.onLeftRelease = onLeftRelease;
    this.onRightRelease = onRightRelease;
    this.onExit = onExit;
    this.onExitPress = onExitPress;
    this.onExitRelease = onExitRelease;
    this.onStatusChange = onStatusChange;
    this.cooldownMs = cooldownMs;

    this.port = null;
    this.reader = null;
    this.readTask = null;
    this.writer = null;
    this.connected = false;
    this.buffer = "";
    this.lastShotTime = 0; // Legacy single-hoop SHOT message
    this.lastShotTimeByHoop = { 1: 0, 2: 0 };
    this.ignoreUntil = 0;
    }

    setStatus(message) {
        this.onStatusChange(message);
    }

    async connect() {
        if (!("serial" in navigator)) {
            this.setStatus("Web Serial unavailable. Use desktop Chrome on localhost.");
            return;
        }

        if (this.connected) return;

        try {
            this.setStatus("Select your Arduino port…");

            const port = await navigator.serial.requestPort();
            await port.open({ baudRate: 115200 });

            this.port = port;
            this.connected = true;
            this.buffer = "";

            this.setStatus("Arduino connected — ready");
            this.readTask = this.readArduinoSerial();

        } catch (error) {
            console.error("Arduino connection error:", error);
            this.connected = false;
            this.port = null;
            this.setStatus(`Connection failed: ${error.message}`);
        }
    }

    async readArduinoSerial() {
        const decoder = new TextDecoder();

        try {
            while (this.connected && this.port?.readable) {
                this.reader = this.port.readable.getReader();

                try {
                    while (this.connected) {
                        const { value, done } = await this.reader.read();
                        if (done) break;

                        this.buffer += decoder.decode(value, { stream: true });

                        const lines = this.buffer.split(/\r?\n/);
                        this.buffer = lines.pop() ?? "";

                        for (const line of lines) {
                            this.handleMessage(line.trim());
                        }
                    }
                } finally {
                    this.reader.releaseLock();
                    this.reader = null;
                }

                break;
            }
        } catch (error) {
            if (this.connected) {
                console.error("Arduino serial error:", error);
            }
        } finally {
            const wasConnected = this.connected;
            this.connected = false;
            this.reader = null;

            if (wasConnected) {
                this.setStatus("Arduino disconnected");
            }
        }
    }

    handleMessage(message) {
        if (!this.connected) return;

        switch (message) {
            case "SHOT":
            case "SHOT_A":
            case "SHOT_B": {
            const now = Date.now();

            if (now < this.ignoreUntil) return;

            // New dual-hoop events have separate cooldowns. A basket at one
            // hoop must not suppress a nearly simultaneous basket at the other.
            if (message === "SHOT_A" || message === "SHOT_B") {
                const player = message === "SHOT_B" ? 2 : 1;
                if (now - this.lastShotTimeByHoop[player] < this.cooldownMs) return;
                this.lastShotTimeByHoop[player] = now;
                this.onShot(player);
            } else {
                // Keep support for the original single-hoop firmware.
                if (now - this.lastShotTime < this.cooldownMs) return;
                this.lastShotTime = now;
                this.onShot(1);
            }
            break;
            }

            case "START":
            this.onStart();
            break;

            case "LEFT":
            this.onLeft();
            break;

            case "RIGHT":
            this.onRight();
            break;

            case "LEFT_RELEASED":
            this.onLeftRelease();
            break;

            case "RIGHT_RELEASED":
            this.onRightRelease();
            break;
            
            case "EXIT_PRESSED":
            this.onExitPress?.();
            break;

            case "EXIT_RELEASED":
            this.onExitRelease?.();
            break;

            case "EXIT":
            console.log("Arduino EXIT command received");
            this.onExit?.();
            break;

            case "GAME_ENDED":
            console.log("Arduino game state reset");
            break;
        }
    }

    async sendCommand(command) {
        if (!this.connected || !this.port?.writable) return;

        try {
            const writer = this.port.writable.getWriter();

            try {
            await writer.write(
                new TextEncoder().encode(`${command}\n`)
            );
            } finally {
            writer.releaseLock();
            }
        } catch (error) {
            console.error("Arduino command error:", error);
        }
    }

    endGame() {
        return this.sendCommand("END");
    }

    ignoreShotsFor(ms = 700) {
        this.ignoreUntil = Math.max(
            this.ignoreUntil,
            Date.now() + ms
        );
    }

    async sendCommand(command) {
        if (!this.connected || !this.port?.writable) return;

        try {
            const writer = this.port.writable.getWriter();

            try {
                await writer.write(
                    new TextEncoder().encode(`${command}\n`)
                );
            } finally {
                writer.releaseLock();
            }
        } catch (error) {
            console.error("Arduino send error:", error);
        }
    }

    async endGame() {
        await this.sendCommand("END");
    }

    async disconnect() {
        this.connected = false;

        try {
            if (this.reader) await this.reader.cancel();
            if (this.readTask) await this.readTask;
            if (this.port) await this.port.close();

        } catch (error) {
            console.warn("Arduino cleanup:", error);

        } finally {
            this.reader = null;
            this.readTask = null;
            this.port = null;
            this.buffer = "";

            this.setStatus("Arduino disconnected");
        }
    }
}
