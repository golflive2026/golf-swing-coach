// Voice coach: browser speech synthesis (works offline on iPhone).
let settings = { on: true, rate: 1, voiceName: '', lang: 'en' };
let unlocked = false;

export function configureVoice(s) { settings = { ...settings, ...s }; }

export function voices(lang = settings.lang) {
  if (!('speechSynthesis' in window)) return [];
  const re = new RegExp('^' + (lang || 'en'), 'i');
  return speechSynthesis.getVoices().filter(v => re.test(v.lang));
}
export const hasVoice = (lang = settings.lang) => voices(lang).length > 0;

function pickVoice() {
  const vs = voices();
  const pref = settings.lang === 'bg' ? /Daria|Kalina|Borislav|Google/i : /Daniel|Samantha|Karen|Moira|Google UK English Male|Google US English/i;
  return vs.find(v => v.name === settings.voiceName)
    || vs.find(v => pref.test(v.name))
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
    // no matching voice listed (iOS often hides downloaded voices): still ask for the language
    if (v) { u.voice = v; u.lang = v.lang; } else u.lang = settings.lang === 'bg' ? 'bg-BG' : 'en-GB';
    u.rate = settings.rate; u.pitch = 1;
    // never hang if the phone's speech engine fails silently: give up after the expected time
    const words = text.split(/\s+/).length;
    const guard = setTimeout(() => res(), (words / 2.3 / (settings.rate || 1)) * 1000 + 2500);
    u.onend = u.onerror = () => { clearTimeout(guard); res(); };
    speechSynthesis.speak(u);
  });
}
export function stopSpeaking() { if ('speechSynthesis' in window) speechSynthesis.cancel(); }
