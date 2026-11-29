// Spoken narration via the browser's built-in speech synthesis (no assets). Needs a user gesture first (see the start gate).
import { isMuted } from './audio.js';
const ok = typeof speechSynthesis !== 'undefined' && typeof SpeechSynthesisUtterance !== 'undefined';
let voice;
function pick() {
  const v = speechSynthesis.getVoices(), en = v.filter(x => /^en/i.test(x.lang));
  voice = en.find(x => /daniel|google uk english male|david|alex|fred|george|mark/i.test(x.name)) || en[0] || v[0];
}
if (ok) { pick(); speechSynthesis.onvoiceschanged = pick; }
export function speak(text, interrupt = false) {
  if (!ok || isMuted()) return false;
  if (!voice) pick();
  if (interrupt) speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  if (voice) u.voice = voice;
  u.rate = 0.78; u.pitch = 0.55; u.volume = 1;
  speechSynthesis.resume();
  speechSynthesis.speak(u);
  return true;
}
export const stopSpeech = () => { if (ok) speechSynthesis.cancel(); };
