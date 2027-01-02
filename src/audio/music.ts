import type { KeyValueStore } from "../save/store";

export const MUTE_KEY = "miasteczko.muted";

// One music loop. Tests use an in-memory fake.
export interface LoopPlayer {
  // Starts the loop. The player must never run two loops at the same time.
  play(): void;
  stop(): void;
}

export interface Music {
  muted(): boolean;
  // The first input of the player. It starts the music when it is not muted.
  unlock(): void;
  setMuted(muted: boolean): void;
}

function readMuted(storage: KeyValueStore | undefined): boolean {
  try {
    return storage?.getItem(MUTE_KEY) === "1";
  } catch {
    return false;
  }
}

function writeMuted(storage: KeyValueStore | undefined, muted: boolean): void {
  try {
    storage?.setItem(MUTE_KEY, muted ? "1" : "0");
  } catch {
    // The setting stays in memory. The game must not stop.
  }
}

// The setting has its own key. It works before the first save exists.
export function createMusic(
  player: LoopPlayer,
  storage: KeyValueStore | undefined,
): Music {
  let muted = readMuted(storage);
  let unlocked = false;
  let playing = false;
  // A screen change never calls this. Only the input and the button do.
  const sync = (): void => {
    const wanted = unlocked && !muted;
    if (wanted === playing) {
      return;
    }
    playing = wanted;
    if (wanted) {
      player.play();
    } else {
      player.stop();
    }
  };
  return {
    muted: () => muted,
    unlock() {
      unlocked = true;
      sync();
    },
    setMuted(value) {
      muted = value;
      writeMuted(storage, value);
      sync();
    },
  };
}

// The part of the browser audio context that the game uses.
export interface AudioSource {
  buffer: unknown;
  loop: boolean;
  connect(destination: unknown): void;
  start(): void;
  stop(): void;
}

export interface AudioContextLike {
  destination: unknown;
  createBuffer(
    channels: number,
    length: number,
    rate: number,
  ): { getChannelData(channel: number): Float32Array };
  createBufferSource(): AudioSource;
  resume(): Promise<void>;
}

export type AudioContextFactory = new () => AudioContextLike;

// A player for the browser. It makes no sound when there is no audio context.
export function createWebPlayer(
  Context: AudioContextFactory | undefined,
  render: () => Float32Array,
  rate: number,
): LoopPlayer {
  let context: AudioContextLike | undefined;
  let buffer: unknown;
  let source: AudioSource | undefined;
  return {
    play() {
      if (!Context || source) {
        return;
      }
      context ??= new Context();
      if (!buffer) {
        const samples = render();
        const made = context.createBuffer(1, samples.length, rate);
        made.getChannelData(0).set(samples);
        buffer = made;
      }
      source = context.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      source.connect(context.destination);
      source.start();
      void context.resume().catch(() => undefined);
    },
    stop() {
      source?.stop();
      source = undefined;
    },
  };
}
