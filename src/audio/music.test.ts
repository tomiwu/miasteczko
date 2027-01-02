import { describe, expect, it } from "vitest";
import type { KeyValueStore } from "../save/store";
import { SAMPLE_RATE, renderLoop } from "./loop";
import {
  MUTE_KEY,
  createMusic,
  createWebPlayer,
  type AudioContextLike,
  type AudioSource,
  type LoopPlayer,
} from "./music";

// An in-memory player. It counts the loops that run at the same time.
function fakePlayer() {
  const state = { active: 0, peak: 0, starts: 0 };
  const player: LoopPlayer = {
    play() {
      state.active += 1;
      state.starts += 1;
      state.peak = Math.max(state.peak, state.active);
    },
    stop() {
      state.active -= 1;
    },
  };
  return { player, state };
}

function memory(initial?: string): KeyValueStore & { text?: string } {
  const store: KeyValueStore & { text?: string } = {
    getItem: () => store.text ?? null,
    setItem(_key, value) {
      store.text = value;
    },
    removeItem() {
      store.text = undefined;
    },
  };
  store.text = initial;
  return store;
}

describe("music state", () => {
  it("stays silent until the first input", () => {
    const { player, state } = fakePlayer();
    const music = createMusic(player, memory());
    expect(music.muted()).toBe(false);
    expect(state.starts).toBe(0);
    music.unlock();
    music.unlock();
    expect(state).toEqual({ active: 1, peak: 1, starts: 1 });
  });

  it("mutes, remembers the setting after a reload and unmutes", () => {
    const storage = memory();
    const first = fakePlayer();
    const music = createMusic(first.player, storage);
    music.unlock();
    music.setMuted(true);
    expect(first.state.active).toBe(0);
    expect(storage.text).toBe("1");
    // A reload makes new objects. The storage stays.
    const second = fakePlayer();
    const reloaded = createMusic(second.player, storage);
    expect(reloaded.muted()).toBe(true);
    reloaded.unlock();
    reloaded.unlock();
    expect(second.state.starts).toBe(0);
    reloaded.setMuted(false);
    reloaded.setMuted(false);
    expect(second.state).toEqual({ active: 1, peak: 1, starts: 1 });
    expect(storage.text).toBe("0");
  });

  it("does not start when the player unmutes before the first input", () => {
    const { player, state } = fakePlayer();
    const music = createMusic(player, memory("1"));
    music.setMuted(false);
    expect(state.starts).toBe(0);
    music.unlock();
    expect(state.active).toBe(1);
  });

  it("keeps one loop after many mute and unmute changes", () => {
    const { player, state } = fakePlayer();
    const music = createMusic(player, memory());
    music.unlock();
    for (let i = 0; i < 5; i += 1) {
      music.setMuted(true);
      music.setMuted(false);
    }
    expect(state.active).toBe(1);
    expect(state.peak).toBe(1);
  });

  it("works when the storage is missing or fails", () => {
    const { player, state } = fakePlayer();
    const music = createMusic(player, undefined);
    music.setMuted(true);
    expect(music.muted()).toBe(true);
    const broken: KeyValueStore = {
      getItem() {
        throw new Error("blocked");
      },
      setItem() {
        throw new Error("blocked");
      },
      removeItem() {},
    };
    const second = createMusic(player, broken);
    expect(second.muted()).toBe(false);
    second.setMuted(true);
    second.setMuted(false);
    second.unlock();
    expect(state.active).toBe(1);
    expect(MUTE_KEY).toBe("miasteczko.muted");
  });
});

describe("web player", () => {
  function fakeContext() {
    const log = { contexts: 0, buffers: 0, active: 0, peak: 0, resumes: 0 };
    const sources: AudioSource[] = [];
    class Context implements AudioContextLike {
      destination = {};
      constructor() {
        log.contexts += 1;
      }
      createBuffer(_channels: number, length: number) {
        log.buffers += 1;
        const data = new Float32Array(length);
        return { getChannelData: () => data };
      }
      createBufferSource(): AudioSource {
        const source: AudioSource = {
          buffer: undefined,
          loop: false,
          connect() {},
          start() {
            log.active += 1;
            log.peak = Math.max(log.peak, log.active);
          },
          stop() {
            log.active -= 1;
          },
        };
        sources.push(source);
        return source;
      }
      resume() {
        log.resumes += 1;
        return Promise.reject(new Error("blocked"));
      }
    }
    return { Context, log, sources };
  }

  it("plays one looping source, and a second play call changes nothing", () => {
    const { Context, log, sources } = fakeContext();
    const player = createWebPlayer(Context, () => new Float32Array(4), 8000);
    player.play();
    player.play();
    expect(sources).toHaveLength(1);
    expect(sources[0]?.loop).toBe(true);
    expect(log).toMatchObject({
      contexts: 1,
      buffers: 1,
      active: 1,
      resumes: 1,
    });
    player.stop();
    player.stop();
    expect(log.active).toBe(0);
    player.play();
    expect(log).toMatchObject({ contexts: 1, buffers: 1, active: 1, peak: 1 });
  });

  it("makes no sound when the browser has no audio", () => {
    const player = createWebPlayer(undefined, renderLoop, SAMPLE_RATE);
    player.play();
    player.stop();
  });
});

describe("music loop", () => {
  it("is a quiet, finite and seamless loop of about 16 seconds", () => {
    const samples = renderLoop();
    expect(samples.length / SAMPLE_RATE).toBe(16);
    let peak = 0;
    for (const value of samples) {
      expect(Number.isFinite(value)).toBe(true);
      peak = Math.max(peak, Math.abs(value));
    }
    expect(peak).toBeGreaterThan(0.05);
    expect(peak).toBeLessThan(0.8);
    // The step at the restart is not larger than a step inside the loop.
    let largest = 0;
    for (let i = 1; i < samples.length; i += 1) {
      largest = Math.max(largest, Math.abs(samples[i]! - samples[i - 1]!));
    }
    expect(Math.abs(samples[0]! - samples.at(-1)!)).toBeLessThanOrEqual(
      largest,
    );
  });
});
