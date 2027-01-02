// The music loop. The game makes the sound in code. It has no audio files.

export const SAMPLE_RATE = 22_050;
const BEAT_SECONDS = 0.5;
const BEATS = 32;

// C major pentatonic notes in Hz. Each bar has one calm phrase.
const C4 = 261.63;
const D4 = 293.66;
const E4 = 329.63;
const G4 = 392.0;
const A4 = 440.0;
const C5 = 523.25;

const BARS: readonly (readonly number[])[] = [
  [E4, G4, A4, G4],
  [G4, A4, C5, A4],
  [E4, D4, C4, D4],
  [E4, G4, E4, D4],
  [A4, C5, A4, G4],
  [G4, E4, G4, A4],
  [C5, A4, G4, E4],
  [D4, E4, D4, C4],
];

// One soft note. The end of the envelope is silent, so a loop has no click.
function addNote(
  samples: Float32Array,
  start: number,
  hz: number,
  seconds: number,
  volume: number,
): void {
  const first = Math.round(start * SAMPLE_RATE);
  const count = Math.round(seconds * SAMPLE_RATE);
  for (let i = 0; i < count; i += 1) {
    const t = i / SAMPLE_RATE;
    const fade = Math.min(1, t / 0.03) * (1 - i / count) ** 2;
    const tone =
      Math.sin(2 * Math.PI * hz * t) + 0.3 * Math.sin(4 * Math.PI * hz * t);
    const index = (first + i) % samples.length;
    samples[index] = (samples[index] ?? 0) + volume * fade * tone;
  }
}

// Returns the samples of one full loop, as mono values from -1 to 1.
export function renderLoop(): Float32Array {
  const samples = new Float32Array(SAMPLE_RATE * BEAT_SECONDS * BEATS);
  BARS.forEach((bar, barIndex) => {
    bar.forEach((hz, beat) => {
      const start = (barIndex * 4 + beat) * BEAT_SECONDS;
      addNote(samples, start, hz, BEAT_SECONDS * 1.8, 0.16);
    });
    // A low note under each bar.
    addNote(samples, barIndex * 4 * BEAT_SECONDS, (bar[0] ?? C4) / 2, 2, 0.12);
  });
  return samples;
}
