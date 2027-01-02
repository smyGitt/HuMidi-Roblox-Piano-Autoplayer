export const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");

const TONE_SECONDS = 0.5;
const TONE_GAIN = 0.15;
const TONE_FLOOR = 0.001;

let audio = null;

export const tone = (freq) => {
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = "triangle";
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(TONE_GAIN, audio.currentTime);
    gain.gain.exponentialRampToValueAtTime(TONE_FLOOR, audio.currentTime + TONE_SECONDS);
    osc.connect(gain).connect(audio.destination);
    osc.start();
    osc.stop(audio.currentTime + TONE_SECONDS);
  } catch (err) {
    return;
  }
};
