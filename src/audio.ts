export interface AudioSignals {
  playing: boolean;
  level: number;
  bass: number;
  mid: number;
  treble: number;
  onset: number;
  progress: number;
  time: number;
  duration: number;
}

import { isAndroidApp, SodoAudio } from "./android-audio";

export type SourceMode = "element" | "device";

const clamp = (v: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));

function smoothstep(v: number) {
  const t = clamp(v);
  return t * t * (3 - 2 * t);
}

/**
 * Two ways to listen:
 *  - element: a song chosen in the app, played through the pond.
 *  - device: the browser's screen/tab share picker, so the fish can ride
 *    whatever the device is playing. Supported in desktop browsers; mobile
 *    browsers do not hand other apps' audio to the web, so the Android build
 *    will use a native AudioPlaybackCapture instead.
 */
export class AudioEngine {
  readonly signals: AudioSignals = {
    playing: false,
    level: 0,
    bass: 0,
    mid: 0,
    treble: 0,
    onset: 0,
    progress: 0,
    time: 0,
    duration: 0,
  };

  sensitivity = 1;
  loop = true;
  onStateChange: (() => void) | null = null;
  onError: ((message: string) => void) | null = null;

  private readonly audio: HTMLAudioElement;
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private master: GainNode | null = null;
  private freq = new Float32Array(0);
  private wave = new Float32Array(0);

  private mode: SourceMode = "element";
  private deviceStream: MediaStream | null = null;
  private deviceSource: MediaStreamAudioSourceNode | null = null;
  private deviceActive = false;
  private startingDevice = false;
  private deviceQuietFor = 0;
  private deviceQuietNotified = false;

  // Android playback capture arrives as PCM chunks over the native bridge.
  // They feed a silent ScriptProcessor so the normal AnalyserNode path does
  // all of the shaping, exactly like the demo and file sources.
  private nativeProcessor: ScriptProcessorNode | null = null;
  private nativeRing = new Float32Array(48000);
  private nativeWrite = 0;
  private nativeRead = 0;
  private nativeCount = 0;
  private nativeListenersBound = false;
  private lastNativeChunkAt = 0;

  private title = "";
  private hasTrack = false;
  private objectUrl: string | null = null;
  private demoUrl = "";

  private levelSmooth = 0;
  private bassSmooth = 0;
  private midSmooth = 0;
  private trebleSmooth = 0;
  private onsetEnv = 0;
  private bassHistory: number[] = [];
  private lastOnsetAt = -1;
  private lastPlayState = false;

  constructor() {
    this.audio = new Audio();
    this.audio.preload = "auto";
    this.audio.loop = true;
    this.audio.hidden = true;
    this.audio.crossOrigin = "anonymous";
    document.body.appendChild(this.audio);
    this.demoUrl = `${import.meta.env.BASE_URL}audio/demo.wav`;
    this.audio.src = this.demoUrl;
    this.title = "pond loop";
    this.hasTrack = true;

    this.audio.addEventListener("play", () => this.markState());
    this.audio.addEventListener("pause", () => this.markState());
    this.audio.addEventListener("ended", () => this.markState());
    this.audio.addEventListener("error", () => {
      if (this.audio.error) this.reportError("That song could not be played.");
    });
    this.audio.loop = this.loop;
    if (isAndroidApp) void this.bindNativeCapture();
  }

  private reportError(message: string) {
    this.onError?.(message);
  }

  private markState() {
    this.signals.playing = this.isPlaying;
    this.lastPlayState = this.signals.playing;
    this.onStateChange?.();
  }

  /** Build the graph synchronously, so screen capture keeps the click gesture. */
  private prepareGraph(): boolean {
    if (this.ctx && this.analyser && this.master) return true;
    const Ctx = window.AudioContext;
    if (!Ctx) {
      this.reportError("This browser has no audio engine.");
      return false;
    }
    const ctx = isAndroidApp ? new Ctx({ sampleRate: 48000 }) : new Ctx();
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 2048;
    analyser.smoothingTimeConstant = 0.78;
    const master = ctx.createGain();
    master.gain.value = 0.92;
    const source = ctx.createMediaElementSource(this.audio);
    source.connect(analyser);
    analyser.connect(master);
    master.connect(ctx.destination);
    this.ctx = ctx;
    this.analyser = analyser;
    this.master = master;
    this.freq = new Float32Array(analyser.frequencyBinCount);
    this.wave = new Float32Array(analyser.fftSize);
    return true;
  }

  private async resumeContext() {
    if (!this.ctx) return;
    if (this.ctx.state === "suspended") {
      try {
        await this.ctx.resume();
      } catch {
        /* the next tap will try again */
      }
    }
  }

  private async ensureAudio() {
    if (!this.prepareGraph()) return false;
    await this.resumeContext();
    return true;
  }

  get titleText() {
    return this.title;
  }

  get hasTrackLoaded() {
    return this.hasTrack;
  }

  get sourceMode(): SourceMode {
    return this.mode;
  }

  get isLiveDevice() {
    return this.mode === "device" && this.deviceActive;
  }

  /** True once a live capture has been silent for a moment. */
  get deviceWaitingForSound() {
    return this.deviceActive && this.deviceQuietFor > 2.4;
  }

  get deviceSupported() {
    return (
      isAndroidApp ||
      typeof navigator.mediaDevices?.getDisplayMedia === "function"
    );
  }

  get deviceKind(): "android" | "display" | null {
    if (isAndroidApp) return "android";
    if (typeof navigator.mediaDevices?.getDisplayMedia === "function") {
      return "display";
    }
    return null;
  }

  get isPlaying() {
    if (this.mode === "device") return this.deviceActive;
    return !this.audio.paused && !this.audio.ended;
  }

  get currentTime() {
    return this.audio.currentTime || 0;
  }

  get duration() {
    return Number.isFinite(this.audio.duration) ? this.audio.duration : 0;
  }

  async play(): Promise<boolean> {
    if (this.mode === "device") return this.startDevice();
    const ready = await this.ensureAudio();
    if (!ready) return false;
    this.audio.loop = this.loop;
    try {
      await this.audio.play();
      return true;
    } catch {
      this.reportError("Tap play once more to let the pond hear the song.");
      return false;
    }
  }

  pause() {
    if (this.mode === "device") {
      this.stopDevice();
      return;
    }
    this.audio.pause();
  }

  async toggle(): Promise<boolean> {
    if (this.isPlaying) {
      this.pause();
      return false;
    }
    return this.play();
  }

  loadDemo(): Promise<boolean> {
    this.setSource(this.demoUrl, "pond loop");
    return this.play();
  }

  loadFile(file: File): Promise<boolean> {
    if (this.objectUrl) URL.revokeObjectURL(this.objectUrl);
    this.objectUrl = URL.createObjectURL(file);
    const name =
      file.name
        .replace(/\.[^.]+$/, "")
        .replace(/[_-]+/g, " ")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 70) || "untitled song";
    this.setSource(this.objectUrl, name);
    return this.play();
  }

  private setSource(src: string, title: string) {
    this.stopDevice(false);
    this.mode = "element";
    this.audio.pause();
    this.audio.src = src;
    this.audio.loop = this.loop;
    this.title = title;
    this.hasTrack = true;
    if (this.master) this.master.gain.value = 0.92;
    this.resetSignals();
    this.audio.load();
    this.onStateChange?.();
  }

  /**
   * Ask the browser for a tab/screen (with audio) and listen to it. Chrome can
   * end the whole share if its video track is stopped, so the video track stays
   * alive but disabled; only the audio graph is used.
   */
  async startDevice(): Promise<boolean> {
    if (isAndroidApp) return this.startAndroid();
    if (this.startingDevice) return false;
    if (!this.deviceSupported) {
      this.reportError(
        "This browser cannot listen to other apps. Try a desktop browser, or use a song inside sodo.",
      );
      return false;
    }
    // Must run inside the tap: build and resume the graph, then ask for the share.
    if (!this.prepareGraph()) return false;
    if (this.ctx && this.ctx.state === "suspended") {
      void this.ctx.resume();
    }
    this.startingDevice = true;
    let stream: MediaStream | null = null;
    try {
      const constraints = {
        video: true,
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        },
        systemAudio: "include",
        selfBrowserSurface: "exclude",
        surfaceSwitching: "include",
      } as DisplayMediaStreamOptions;
      stream = await navigator.mediaDevices.getDisplayMedia(constraints);
      const audioTracks = stream.getAudioTracks();
      if (audioTracks.length === 0) {
        stream.getTracks().forEach((track) => track.stop());
        this.reportError(
          "No sound came with that share. Pick a tab or screen and switch on “share audio”.",
        );
        return false;
      }
      // Video only exists because Chrome requires it to open the picker.
      // Stopping it can end tab-audio capture in some setups, so keep it live
      // but disabled and ignore its frames.
      stream.getVideoTracks().forEach((track) => {
        track.enabled = false;
      });

      this.stopDevice(false);
      this.mode = "device";
      this.audio.pause();
      this.title = "device sound";
      this.hasTrack = true;
      const source = this.ctx!.createMediaStreamSource(stream);
      source.connect(this.analyser!);
      this.deviceSource = source;
      this.deviceStream = stream;
      this.deviceActive = true;
      this.deviceQuietFor = 0;
      this.deviceQuietNotified = false;
      this.lastNativeChunkAt = performance.now();
      // Never send the captured sound back to the speakers.
      if (this.master) this.master.gain.value = 0;
      this.resetSignals();
      await this.resumeContext();
      const track = audioTracks[0]!;
      const owned = stream;
      track.addEventListener("ended", () => {
        if (this.deviceStream !== owned) return;
        this.stopDevice();
        this.reportError("The shared sound stopped. Pick another tab or screen.");
      });
      this.markState();
      return true;
    } catch (error) {
      if (stream) stream.getTracks().forEach((track) => track.stop());
      const name = error instanceof DOMException ? error.name : "";
      if (name === "NotAllowedError" || name === "AbortError") {
        this.reportError(
          "No tab was shared. Pick the tab playing the video and switch on “share tab audio”.",
        );
      } else {
        this.reportError("That sound could not be shared. Try another tab or screen.");
      }
      return false;
    } finally {
      this.startingDevice = false;
    }
  }

  /**
   * Android has no getDisplayMedia, so the native plugin captures playback
   * with AudioPlaybackCapture and sends 48 kHz PCM here. The chunks run through
   * a silent ScriptProcessor into the same analyser the other sources use.
   */
  private async bindNativeCapture() {
    if (this.nativeListenersBound) return;
    this.nativeListenersBound = true;
    await SodoAudio.addListener("audio", (chunk) => {
      if (this.deviceActive && this.nativeProcessor) {
        this.queueNativeChunk(chunk.pcm);
      }
    });
    await SodoAudio.addListener("stopped", (info) => {
      if (!this.deviceActive) return;
      this.stopDevice(false);
      this.markState();
      this.reportError(
        info?.reason || "Device sound stopped. Tap play to listen again.",
      );
    });
  }

  private async startAndroid(): Promise<boolean> {
    if (this.startingDevice) return false;
    if (!this.prepareGraph()) return false;
    if (this.ctx && this.ctx.state === "suspended") {
      void this.ctx.resume();
    }
    this.startingDevice = true;
    try {
      const result = await SodoAudio.start();
      if (!result.started) {
        this.reportError(
          "Android did not share any sound. Try again and choose “Start now”.",
        );
        return false;
      }
      this.detachNativeProcessor();
      this.mode = "device";
      this.audio.pause();
      this.title = "device sound";
      this.hasTrack = true;
      this.deviceActive = true;
      this.deviceQuietFor = 0;
      this.deviceQuietNotified = false;
      this.lastNativeChunkAt = performance.now();
      if (this.master) this.master.gain.value = 0;
      this.resetSignals();
      this.attachNativeProcessor();
      await this.resumeContext();
      this.markState();
      return true;
    } catch (error) {
      await SodoAudio.stop().catch(() => {});
      if (this.deviceActive) {
        this.stopDevice(false);
        this.markState();
      }
      const message =
        error instanceof Error && error.message
          ? error.message
          : "Android did not allow the pond to hear this device.";
      this.reportError(message);
      return false;
    } finally {
      this.startingDevice = false;
    }
  }

  private attachNativeProcessor() {
    const ctx = this.ctx;
    const analyser = this.analyser;
    if (!ctx || !analyser) return;
    const processor = ctx.createScriptProcessor(2048, 1, 1);
    processor.onaudioprocess = (event) => {
      this.pullNativeSamples(event.outputBuffer.getChannelData(0));
    };
    processor.connect(analyser);
    this.nativeProcessor = processor;
  }

  private detachNativeProcessor() {
    if (this.nativeProcessor) {
      this.nativeProcessor.onaudioprocess = null;
      try {
        this.nativeProcessor.disconnect();
      } catch {
        /* already gone */
      }
      this.nativeProcessor = null;
    }
    this.nativeWrite = 0;
    this.nativeRead = 0;
    this.nativeCount = 0;
  }

  private queueNativeChunk(pcm: string) {
    this.lastNativeChunkAt = performance.now();
    let binary: string;
    try {
      binary = atob(pcm);
    } catch {
      return;
    }
    const ring = this.nativeRing;
    for (let i = 0; i + 1 < binary.length; i += 2) {
      const lo = binary.charCodeAt(i);
      const hi = binary.charCodeAt(i + 1);
      let sample = (hi << 8) | lo;
      if (sample >= 0x8000) sample -= 0x10000;
      ring[this.nativeWrite] = sample / 32768;
      this.nativeWrite = (this.nativeWrite + 1) % ring.length;
      if (this.nativeCount === ring.length) {
        this.nativeRead = (this.nativeRead + 1) % ring.length;
      } else {
        this.nativeCount += 1;
      }
    }
  }

  private pullNativeSamples(out: Float32Array) {
    const ring = this.nativeRing;
    if (this.nativeCount < out.length) {
      // A missed chunk becomes a moment of quiet; the analyser smoothing
      // carries the shape through it.
      out.fill(0);
      this.nativeCount = 0;
      this.nativeRead = this.nativeWrite;
      return;
    }
    for (let i = 0; i < out.length; i++) {
      out[i] = ring[this.nativeRead];
      this.nativeRead = (this.nativeRead + 1) % ring.length;
      this.nativeCount -= 1;
    }
  }

  stopDevice(notify = true) {
    const was = this.deviceActive;
    this.detachNativeProcessor();
    if (isAndroidApp && was) {
      void SodoAudio.stop().catch(() => {});
    }
    if (this.deviceStream) {
      this.deviceStream.getTracks().forEach((track) => track.stop());
      this.deviceStream = null;
    }
    if (this.deviceSource) {
      try {
        this.deviceSource.disconnect();
      } catch {
        /* already gone */
      }
      this.deviceSource = null;
    }
    this.deviceActive = false;
    this.deviceQuietFor = 0;
    this.deviceQuietNotified = false;
    if (this.master) this.master.gain.value = 0.92;
    if (was && notify) {
      this.markState();
    }
  }

  setLoop(value: boolean) {
    this.loop = value;
    this.audio.loop = value;
  }

  setSensitivity(value: number) {
    this.sensitivity = clamp(value, 0.2, 3);
  }

  private resetSignals() {
    this.levelSmooth = 0;
    this.bassSmooth = 0;
    this.midSmooth = 0;
    this.trebleSmooth = 0;
    this.onsetEnv = 0;
    this.bassHistory = [];
  }

  update(dt: number) {
    const s = this.signals;
    s.playing = this.isPlaying;
    if (this.mode === "element") {
      s.time = this.currentTime;
      const duration = this.duration;
      if (duration > 0) {
        s.duration = duration;
        s.progress = clamp(this.currentTime / duration);
      } else {
        s.duration = 0;
        s.progress = 0;
      }
    } else {
      s.time = 0;
      s.duration = 0;
      s.progress = 0;
    }
    if (s.playing !== this.lastPlayState) {
      this.lastPlayState = s.playing;
      this.onStateChange?.();
    }

    const playing = s.playing;
    const analyser = this.analyser;
    if (!playing || !analyser) {
      this.levelSmooth += (0 - this.levelSmooth) * 0.18;
      this.bassSmooth += (0 - this.bassSmooth) * 0.16;
      this.midSmooth += (0 - this.midSmooth) * 0.16;
      this.trebleSmooth += (0 - this.trebleSmooth) * 0.16;
      this.onsetEnv *= Math.exp(-dt * 5);
      this.deviceQuietFor = 0;
      s.level = this.levelSmooth;
      s.bass = this.bassSmooth;
      s.mid = this.midSmooth;
      s.treble = this.trebleSmooth;
      s.onset = this.onsetEnv;
      return;
    }

    analyser.getFloatTimeDomainData(this.wave);
    let sum = 0;
    for (let i = 0; i < this.wave.length; i++) {
      const v = this.wave[i];
      sum += v * v;
    }
    const rms = Math.sqrt(sum / this.wave.length);
    // A dB scale gives quiet passages room to move the school while loud
    // ones don't sit pinned at 1 the whole time. Smooth toward the shaped
    // target; applying smoothstep to the running value would leave it stuck
    // near 0.95 and quiet passages would never register.
    const db = 20 * Math.log10(rms + 1e-7);
    const target = smoothstep(clamp(((db + 54) / 46) * this.sensitivity));
    const follow = 1 - Math.exp(-dt * (target > this.levelSmooth ? 18 : 5));
    this.levelSmooth += (target - this.levelSmooth) * follow;

    analyser.getFloatFrequencyData(this.freq);
    const nyquist = (this.ctx?.sampleRate ?? 48000) / 2;
    const binHz = nyquist / this.freq.length;
    const band = (lo: number, hi: number) => {
      const a = Math.max(0, Math.floor(lo / binHz));
      const b = Math.min(this.freq.length - 1, Math.ceil(hi / binHz));
      let total = 0;
      let count = 0;
      for (let i = a; i <= b; i++) {
        const v = this.freq[i];
        if (Number.isFinite(v)) {
          total += v;
          count += 1;
        }
      }
      const avgDb = count > 0 ? total / count : -100;
      return smoothstep((avgDb + 92) / 66);
    };

    const bassTarget = band(28, 170);
    const midTarget = band(170, 1600);
    const trebleTarget = band(1600, 9000);
    this.bassSmooth += (bassTarget - this.bassSmooth) * 0.22;
    this.midSmooth += (midTarget - this.midSmooth) * 0.18;
    this.trebleSmooth += (trebleTarget - this.trebleSmooth) * 0.18;

    // Onsets: a rising low end against its own recent history.
    this.bassHistory.push(this.bassSmooth);
    if (this.bassHistory.length > 52) this.bassHistory.shift();
    const mean =
      this.bassHistory.reduce((a, b) => a + b, 0) / this.bassHistory.length;
    const now = performance.now() / 1000;
    if (
      this.bassSmooth > 0.1 &&
      this.bassSmooth > mean * 1.25 + 0.015 &&
      now - this.lastOnsetAt > 0.16
    ) {
      this.onsetEnv = 1;
      this.lastOnsetAt = now;
    }
    this.onsetEnv *= Math.exp(-dt * 4.2);

    s.level = this.levelSmooth;
    s.bass = this.bassSmooth;
    s.mid = this.midSmooth;
    s.treble = this.trebleSmooth;
    s.onset = this.onsetEnv;

    if (this.deviceActive) {
      const nativeStalled =
        isAndroidApp && performance.now() - this.lastNativeChunkAt > 2000;
      if (s.level > 0.018 && !nativeStalled) {
        this.deviceQuietFor = 0;
        this.deviceQuietNotified = false;
      } else {
        this.deviceQuietFor += dt;
        if (this.deviceQuietFor > 5.5 && !this.deviceQuietNotified) {
          this.deviceQuietNotified = true;
          this.reportError(
            isAndroidApp
              ? "Still silent. Keep the video playing, and check that the app allows audio capture."
              : "Still silent. Keep the video playing, and tick “Share tab audio” in the share picker.",
          );
        }
      }
    }
  }

  /** Create the audio graph without playing, so the first tap is instant. */
  warm() {
    if (!this.ctx) void this.ensureAudio();
  }

  /** Resume after the tab or app has been in the background. */
  wake() {
    if (this.ctx && this.ctx.state === "suspended") {
      void this.ctx.resume();
    }
  }
}
