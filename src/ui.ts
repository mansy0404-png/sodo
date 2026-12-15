import type { AudioEngine } from "./audio";

export interface Preferences {
  sensitivity: number;
  calm: boolean;
  loop: boolean;
}

const STORE_KEY = "sodo:prefs";

export function loadPreferences(): Preferences {
  const fallback: Preferences = { sensitivity: 1, calm: false, loop: true };
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<Preferences>;
    return {
      sensitivity:
        typeof parsed.sensitivity === "number"
          ? Math.max(0.4, Math.min(2.4, parsed.sensitivity))
          : fallback.sensitivity,
      calm: parsed.calm === true,
      loop: parsed.loop !== false,
    };
  } catch {
    return fallback;
  }
}

export function savePreferences(prefs: Preferences) {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(prefs));
  } catch {
    /* private mode, no harm */
  }
}

const $ = <T extends Element>(id: string) => document.getElementById(id) as T | null;

function must<T extends Element>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing #${id}`);
  return el as unknown as T;
}

export class Ui {
  readonly app = must<HTMLDivElement>("app");
  readonly stage = must<HTMLDivElement>("stage");
  readonly playBtn = must<HTMLButtonElement>("play-btn");
  readonly trackBtn = must<HTMLButtonElement>("track-btn");
  readonly musicBtn = must<HTMLButtonElement>("music-btn");
  readonly settingsBtn = must<HTMLButtonElement>("settings-btn");
  readonly shapeBtn = must<HTMLButtonElement>("shape-btn");
  readonly fullscreenBtn = must<HTMLButtonElement>("fullscreen-btn");
  readonly musicDialog = must<HTMLDialogElement>("music-dialog");
  readonly settingsDialog = must<HTMLDialogElement>("settings-dialog");
  readonly demoBtn = must<HTMLButtonElement>("demo-btn");
  readonly chooseBtn = must<HTMLButtonElement>("choose-btn");
  readonly deviceBtn = must<HTMLButtonElement>("device-btn");
  readonly deviceHint = must<HTMLElement>("device-hint");
  readonly deviceNote = must<HTMLElement>("device-note");
  readonly fileInput = must<HTMLInputElement>("file-input");
  readonly sensitivity = must<HTMLInputElement>("sensitivity");
  readonly sensitivityOut = must<HTMLOutputElement>("sensitivity-out");
  readonly calmToggle = must<HTMLInputElement>("calm-toggle");
  readonly loopToggle = must<HTMLInputElement>("loop-toggle");
  readonly settingsFullscreen = must<HTMLButtonElement>("settings-fullscreen");
  readonly trackTitle = must<HTMLSpanElement>("track-title");
  readonly trackSub = must<HTMLSpanElement>("track-sub");
  readonly progressFill = must<HTMLElement>("progress-fill");
  readonly nowText = must<HTMLSpanElement>("now-text");
  readonly currentTrack = must<HTMLDivElement>("current-track");
  readonly currentName = must<HTMLSpanElement>("current-name");
  readonly boot = must<HTMLDivElement>("boot");
  readonly toastEl = must<HTMLDivElement>("toast");
  readonly iconPlay = must<SVGSVGElement>("icon-play");
  readonly iconPause = must<SVGSVGElement>("icon-pause");

  private toastTimer = 0;
  private lastTitle = "";
  private lastSub = "";
  private lastDeviceHint = "";
  private lastPlaying: boolean | null = null;

  constructor(private readonly audio: AudioEngine) {
    this.bindCloseButtons();
    this.bindDock();
    this.bindDialogs();
    this.bindFullscreen();
    document.addEventListener("fullscreenchange", () => this.syncFullscreen());
    this.setOpenDialog(null);
  }

  private bindCloseButtons() {
    for (const dialog of [this.musicDialog, this.settingsDialog]) {
      for (const btn of dialog.querySelectorAll<HTMLButtonElement>("[data-close]")) {
        btn.addEventListener("click", () => dialog.close());
      }
      dialog.addEventListener("click", (event) => {
        if (event.target === dialog) dialog.close();
      });
      dialog.addEventListener("close", () => this.setOpenDialog(null));
    }
  }

  private bindDock() {
    this.playBtn.addEventListener("click", () => {
      void this.audio.toggle();
    });
    this.trackBtn.addEventListener("click", () => this.openDialog(this.musicDialog));
    this.musicBtn.addEventListener("click", () => this.openDialog(this.musicDialog));
    this.settingsBtn.addEventListener("click", () =>
      this.openDialog(this.settingsDialog),
    );
  }

  private bindDialogs() {
    this.demoBtn.addEventListener("click", () => {
      this.musicDialog.close();
      void this.audio.loadDemo().then((ok) => {
        if (ok) this.toast("the pond found its song");
      });
    });

    this.chooseBtn.addEventListener("click", () => {
      this.fileInput.click();
    });

    if (!this.audio.deviceSupported) {
      this.deviceHint.textContent = "use the Android app for app sound";
      this.deviceBtn.classList.add("unsupported");
      this.deviceNote.hidden = true;
      this.lastDeviceHint = this.deviceHint.textContent;
    } else if (this.audio.deviceKind === "android") {
      this.deviceHint.textContent = "listen to YouTube, Spotify and more";
      this.deviceNote.textContent =
        "Android asks for microphone access and screen casting because those permissions unlock app audio. sodo never uses the microphone, records sound or shows your screen. Start a video or player, tap this button, then allow both prompts. Some apps block audio capture; if the pond stays silent, try another player or play a song inside sodo.";
      this.lastDeviceHint = this.deviceHint.textContent;
    }

    this.deviceBtn.addEventListener("click", () => {
      if (!this.audio.deviceSupported) {
        this.toast(
          "This browser can't hear other apps. On Android, install the sodo app from GitHub Releases.",
        );
        return;
      }
      if (this.audio.isLiveDevice) {
        this.musicDialog.close();
        this.toast(
          this.audio.deviceKind === "android"
            ? "allow mic + capture · then start a video"
            : "pick another tab · tick “share tab audio”",
        );
        void this.audio.startDevice().then((ok) => {
          if (ok) this.toast("now listening to this device");
        });
        return;
      }
      this.musicDialog.close();
      this.toast(
        this.audio.deviceKind === "android"
          ? "allow mic + capture · then start a video"
          : "pick the video tab · tick “share tab audio”",
      );
      void this.audio.startDevice().then((ok) => {
        if (ok) this.toast("now listening to this device");
      });
    });

    this.fileInput.addEventListener("change", () => {
      const file = this.fileInput.files?.[0];
      this.fileInput.value = "";
      if (!file) return;
      this.musicDialog.close();
      void this.audio.loadFile(file).then((ok) => {
        if (ok) this.toast("now listening to your song");
      });
    });

    this.sensitivity.addEventListener("input", () => {
      const value = Number(this.sensitivity.value) || 1;
      this.audio.setSensitivity(value);
      this.sensitivityOut.textContent = `${value.toFixed(1)}×`;
      this.persist();
    });

    this.calmToggle.addEventListener("change", () => {
      this.app.classList.toggle("calm", this.calmToggle.checked);
      this.persist();
    });

    this.loopToggle.addEventListener("change", () => {
      this.audio.setLoop(this.loopToggle.checked);
      this.persist();
    });
  }

  private bindFullscreen() {
    const toggle = () => this.toggleFullscreen();
    this.fullscreenBtn.addEventListener("click", toggle);
    this.settingsFullscreen.addEventListener("click", toggle);
  }

  private persist() {
    savePreferences({
      sensitivity: Number(this.sensitivity.value) || 1,
      calm: this.calmToggle.checked,
      loop: this.loopToggle.checked,
    });
  }

  applyPreferences(prefs: Preferences) {
    this.sensitivity.value = String(prefs.sensitivity);
    this.sensitivityOut.textContent = `${prefs.sensitivity.toFixed(1)}×`;
    this.calmToggle.checked = prefs.calm;
    this.app.classList.toggle("calm", prefs.calm);
    this.loopToggle.checked = prefs.loop;
    this.audio.setSensitivity(prefs.sensitivity);
    this.audio.setLoop(prefs.loop);
  }

  private openDialog(dialog: HTMLDialogElement) {
    if (this.musicDialog.open) this.musicDialog.close();
    if (this.settingsDialog.open) this.settingsDialog.close();
    if (!dialog.open) dialog.showModal();
    this.setOpenDialog(dialog);
  }

  private setOpenDialog(dialog: HTMLDialogElement | null) {
    if (dialog === this.settingsDialog) {
      this.syncFullscreen();
    }
  }

  private async toggleFullscreen() {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        const target = document.documentElement;
        if (target.requestFullscreen) await target.requestFullscreen();
      }
    } catch {
      this.toast("fullscreen is not available here");
    }
  }

  private syncFullscreen() {
    const on = Boolean(document.fullscreenElement);
    this.fullscreenBtn.setAttribute("aria-pressed", String(on));
    this.settingsFullscreen.textContent = on ? "leave fullscreen" : "go fullscreen";
  }

  /** Called every frame; only touches the DOM when something actually changed. */
  sync(shape: string | null = null) {
    const playing = this.audio.isPlaying;
    const live = this.audio.isLiveDevice;
    const deviceMode = this.audio.sourceMode === "device";
    const waiting = live && this.audio.deviceWaitingForSound;
    this.app.classList.toggle("waiting", waiting);

    let deviceHint: string;
    if (!this.audio.deviceSupported) {
      deviceHint = "use the Android app for app sound";
    } else if (this.audio.deviceKind === "android") {
      deviceHint = live
        ? waiting
          ? "no sound yet · is something playing?"
          : "hearing this device now"
        : deviceMode
          ? "tap play to listen to other apps"
          : "listen to YouTube, Spotify and more";
    } else if (live) {
      deviceHint = waiting
        ? "no sound yet · tick “share tab audio”"
        : "hearing this device now";
    } else if (deviceMode) {
      deviceHint = "share a video tab to listen again";
    } else {
      deviceHint = "choose the video tab · tick “share tab audio”";
    }
    if (deviceHint !== this.lastDeviceHint) {
      this.lastDeviceHint = deviceHint;
      this.deviceHint.textContent = deviceHint;
    }

    if (playing !== this.lastPlaying || live !== this.app.classList.contains("live")) {
      this.lastPlaying = playing;
      this.iconPlay.toggleAttribute("hidden", playing);
      this.iconPause.toggleAttribute("hidden", !playing);
      this.playBtn.setAttribute(
        "aria-label",
        live
          ? "Stop device sound"
          : playing
            ? "Pause music"
            : deviceMode
              ? "Listen to this device again"
              : "Play music",
      );
      this.app.classList.toggle("playing", playing);
      this.app.classList.toggle("live", live);
    }

    const title = this.audio.titleText || "pick a song";
    if (title !== this.lastTitle) {
      this.lastTitle = title;
      this.trackTitle.textContent = title;
      this.currentName.textContent = title;
      this.currentTrack.hidden = !this.audio.hasTrackLoaded;
    }

    let sub: string;
    if (playing) {
      sub = live
        ? waiting
          ? "live · waiting for sound"
          : "live from this device"
        : shape
          ? `swimming · ${shape}`
          : "swimming with the sound";
    } else if (deviceMode) {
      sub = "tap play to listen to this device";
    } else {
      sub = "tap play to wake the pond";
    }
    if (sub !== this.lastSub) {
      this.lastSub = sub;
      this.trackSub.textContent = sub;
    }

    const now = playing
      ? live
        ? waiting
          ? "device sound · waiting for sound"
          : "device sound · live"
        : shape
          ? `${title} · ${shape}`
          : title
      : "a quiet pond";
    if (this.nowText.textContent !== now) this.nowText.textContent = now;

    const progress = live ? 0 : Math.round(this.audio.signals.progress * 1000) / 10;
    this.progressFill.style.width = `${progress}%`;
  }

  toast(message: string) {
    this.toastEl.textContent = message;
    this.toastEl.classList.add("show");
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      this.toastEl.classList.remove("show");
    }, 2600);
  }

  hideBoot() {
    window.setTimeout(() => this.boot.classList.add("done"), 260);
  }
}

export const byId = $;
