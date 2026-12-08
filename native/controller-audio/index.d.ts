import type {PluginListenerHandle} from "@capacitor/core";
export type VenuePreferences = { gain: number; music: number; announcement: number; duck: number };
type Scope = {scope: string};
type Hold = {hold: string};
type VenueState = { version: number; external: boolean; output: string; active: boolean; hold: string; message?: string };
export interface PBNControllerAudioPlugin {
  prepare(): Promise<void>;
  speak(options: { text: string; rate?: number; volume?: number }): Promise<void>;
  play(options: { asset: string; volume?: number; channel?: "voice" | "cue" | "anthem" | "music" }): Promise<void>;
  stopSpeech(): Promise<void>;
  stop(): Promise<void>;
  openVenue(options: Scope): Promise<VenueState>;
  closeVenue(options: Scope): Promise<void>;
  venueStatus(): Promise<VenueState>;
  venueSettings(options: VenuePreferences & Scope): Promise<void>;
  beginMic(options: Scope & Hold): Promise<VenueState>;
  renewMic(options: Hold): Promise<VenueState>;
  releaseMic(options: Hold): Promise<void>;
  chooseOutput(options: Scope): Promise<void>;
  testBuzzer(options: Scope): Promise<void>;
  addListener(name: "venueState", listener: (state: VenueState) => void): Promise<PluginListenerHandle>;
  addListener(name: "venueLevel", listener: (event: {level: number}) => void): Promise<PluginListenerHandle>;
}
export declare const PBNControllerAudio: PBNControllerAudioPlugin;
export declare function venuePreferences(): VenuePreferences;
export declare function mountVenueAudio(host: HTMLElement, options: {
  native?: PBNControllerAudioPlugin | null;
  authorized: () => boolean;
  testBuzzer: () => void | Promise<void>;
  settingsOnly?: boolean;
  onMusic?: (volume: number) => void;
}): () => void;
