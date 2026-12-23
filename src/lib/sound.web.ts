// A short two-note sound at the end of a rest. Browsers only let a page make sound after a tap, so
// the tap that logs a set arms it.

let context: AudioContext | undefined;

/** Call from a tap. */
export function armSound(): void {
  try {
    if (!context) {
      // Safari's audio session: play over the music that is on instead of stopping it.
      const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
      if (session) session.type = 'transient';
      context = new AudioContext();
    }
    // iPhone suspends the sound when the app was in the background.
    if (context.state !== 'running') void context.resume().catch(() => {});
  } catch {
    // No sound in this browser: the timer still flashes.
  }
}

export function playRestDone(): void {
  if (!context) return;
  try {
    const at = context.currentTime;
    [880, 1175].forEach((frequency, i) => {
      const start = at + i * 0.18;
      const tone = context!.createOscillator();
      const volume = context!.createGain();
      tone.frequency.value = frequency;
      volume.gain.setValueAtTime(0, start);
      volume.gain.linearRampToValueAtTime(0.4, start + 0.01);
      volume.gain.exponentialRampToValueAtTime(0.001, start + 0.35);
      tone.connect(volume).connect(context!.destination);
      tone.start(start);
      tone.stop(start + 0.4);
    });
  } catch {
    // As above.
  }
}
