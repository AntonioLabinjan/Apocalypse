
import { isMuted } from './audio.js';

let voice = null;

function pickVoice() {
  if (!('speechSynthesis' in window)) return;

  const voices = window.speechSynthesis.getVoices();

  voice =
    voices.find(v =>
      /^en(-|_)/i.test(v.lang) &&
      /natural|premium|google|microsoft/i.test(v.name)
    ) ||
    voices.find(v => /^en(-|_)/i.test(v.lang)) ||
    voices[0] ||
    null;
}

if ('speechSynthesis' in window) {
  pickVoice();
  window.speechSynthesis.onvoiceschanged = pickVoice;
}

export function speak(text, interrupt = false) {
  if (
    !('speechSynthesis' in window) ||
    isMuted() ||
    !text
  ) {
    return;
  }

  if (interrupt) {
    window.speechSynthesis.cancel();
  }

  const utterance = new SpeechSynthesisUtterance(text);

  if (voice) {
    utterance.voice = voice;
  }

  utterance.lang = voice?.lang || 'en-US';
  utterance.rate = 0.88;
  utterance.pitch = 0.82;
  utterance.volume = 1;

  window.speechSynthesis.speak(utterance);
}

export function stopSpeech() {
  if ('speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}
