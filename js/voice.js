// Voice coach: browser speech synthesis (works offline on iPhone).
let settings = { on: true, rate: 1, voiceName: '' };
let unlocked = false;

export function configureVoice(s) { settings = { ...settings, ...s }; }

export function voices() {
  if (!('speechSynthesis' in window)) return [];
  return speechSynthesis.getVoices().filter(v => /^en/i.test(v.lang));
}

function pickVoice() {
  const vs = voices();
  return vs.find(v => v.name === settings.voiceName)
    || vs.find(v => /Daniel|Samantha|Karen|Moira|Google UK English Male|Google US English/i.test(v.name))
    || vs.find(v => v.localService) || vs[0] || null;
}

// iOS only allows speech after a user tap: call this from a click handler.
export function unlockVoice() {
  if (unlocked || !('speechSynthesis' in window)) return;
  const u = new SpeechSynthesisUtterance(' ');
  u.volume = 0; speechSynthesis.speak(u); unlocked = true;
}

export function speak(text, { force = false, interrupt = false } = {}) {
  return new Promise(res => {
    if ((!settings.on && !force) || !('speechSynthesis' in window) || !text) return res();
    if (interrupt) speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    const v = pickVoice();
    if (v) { u.voice = v; u.lang = v.lang; } else u.lang = 'en-GB';
    u.rate = settings.rate; u.pitch = 1;
    u.onend = u.onerror = () => res();
    speechSynthesis.speak(u);
  });
}
export function stopSpeaking() { if ('speechSynthesis' in window) speechSynthesis.cancel(); }
