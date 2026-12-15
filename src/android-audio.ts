import {
  Capacitor,
  registerPlugin,
  type PluginListenerHandle,
} from "@capacitor/core";

/** A chunk of mono 16-bit PCM from the Android playback-capture bridge. */
export interface NativeAudioChunk {
  /** Base64-encoded little-endian signed 16-bit samples. */
  pcm: string;
  sampleRate: number;
}

export interface NativeCaptureStopped {
  reason?: string;
}

interface SodoAudioPlugin {
  isSupported(): Promise<{ supported: boolean; reason?: string }>;
  start(): Promise<{ started: boolean; sampleRate: number }>;
  stop(): Promise<void>;
  addListener(
    eventName: "audio",
    listener: (chunk: NativeAudioChunk) => void,
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: "stopped",
    listener: (info: NativeCaptureStopped) => void,
  ): Promise<PluginListenerHandle>;
}

export const SodoAudio = registerPlugin<SodoAudioPlugin>("SodoAudio");

export const isAndroidApp =
  Capacitor.isNativePlatform() && Capacitor.getPlatform() === "android";
