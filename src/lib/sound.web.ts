// A short two-note sound at the end of a rest. Browsers only let a page make sound after a tap, so
// the tap that logs a set arms it. Between two sounds the audio is suspended: left running, it costs
// battery for the whole workout, and an iPhone may keep the music that is on turned down.

/** A sound that could only start this late says nothing about the rest any more. */
const TOO_LATE_MS = 2000;

let context: AudioContext | undefined;
let playing = false;

function sleep(): void {
  if (!playing) void context?.suspend().catch(() => {});
}

/** Call from a tap. Started once this way, the browser lets the sound start again later without one. */
export function armSound(): void {
  try {
    if (!context) {
      // Safari's audio session: play over the music that is on instead of stopping it.
      const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
      if (session) session.type = 'transient';
      context = new AudioContext();
    }
    void context.resume().then(sleep).catch(() => {});
  } catch {
    // No sound in this browser: the timer still flashes.
  }
}

async function play(audio: AudioContext): Promise<void> {
  const asked = Date.now();
  playing = true;
  try {
    await audio.resume();
    if (Date.now() - asked > TOO_LATE_MS) return;
    const at = audio.currentTime + 0.05;
    const ended = [880, 1175].map((frequency, i) => {
      const start = at + i * 0.18;
      const tone = audio.createOscillator();
      const volume = audio.createGain();
      tone.frequency.value = frequency;
      volume.gain.setValueAtTime(0, start);
      volume.gain.linearRampToValueAtTime(0.4, start + 0.01);
      volume.gain.exponentialRampToValueAtTime(0.001, start + 0.35);
      tone.connect(volume).connect(audio.destination);
      tone.start(start);
      tone.stop(start + 0.4);
      return new Promise<void>((done) => { tone.onended = () => done(); });
    });
    await Promise.all(ended);
  } catch {
    // As above.
  } finally {
    playing = false;
    sleep();
  }
}

export function playRestDone(): void {
  if (context && !playing) void play(context);
}
