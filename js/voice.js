// Voice coach: the phone's own speech engine (works offline).
// iPhone rules this file works around:
//  - speech only starts after a tap (unlockVoice must run inside a tap handler, before any await)
//  - the voice list loads late (wait for it; speech with no voice can stay silent)
//  - the ring/silent switch mutes web audio unless the page asks for "playback" audio
//  - long utterances can be cut off -> speak sentence by sentence (also sounds more natural)
let settings = { on: true, rate: 0.95, voiceName: '', lang: 'en' };
let unlocked = false;
let voicesReady = null;
const last = { ok: null, voice: '', error: '' };

export function configureVoice(s) { settings = { ...settings, ...s }; }
const hasSynth = () => typeof window !== 'undefined' && 'speechSynthesis' in window;
export const voiceStatus = () => ({ ...last, unlocked, count: hasSynth() ? speechSynthesis.getVoices().length : 0 });

function waitVoices() {
  if (!hasSynth()) return Promise.resolve([]);
  if (speechSynthesis.getVoices().length) return Promise.resolve(speechSynthesis.getVoices());
  voicesReady ||= new Promise(res => {
    const done = () => res(speechSynthesis.getVoices());
    try { speechSynthesis.addEventListener('voiceschanged', done, { once: true }); } catch {}
    setTimeout(done, 1500);
  });
  return voicesReady;
}

export function voices(lang = settings.lang) {
  if (!hasSynth()) return [];
  const re = new RegExp('^' + (lang || 'en'), 'i');
  return speechSynthesis.getVoices().filter(v => re.test(v.lang));
}
export const hasVoice = (lang = settings.lang) => voices(lang).length > 0;

// Most natural first: Premium / Enhanced / Siri voices, then well-known good voices.
const GOOD_EN = /Ava|Zoe|Evan|Nathan|Samantha|Daniel|Karen|Moira|Tessa|Serena|Arthur|Martha|Allison|Susan|Google UK English|Google US English/i;
const NOVELTY = /eloquence|novelty|bad news|bells|boing|bubbles|cellos|whisper|zarvox|trinoids|albert|jester|organ|superstar|wobble|grandma|grandpa|rocko|shelley|flo\b|reed|sandy|eddy|good news|hysterical|junior|kathy|ralph|fred/i;
export function rankedVoices(lang = settings.lang) {
  const score = v => {
    const id = v.name + ' ' + (v.voiceURI || '');
    return (/premium/i.test(id) ? 50 : 0) + (/enhanced|neural|natural/i.test(id) ? 40 : 0) + (/siri/i.test(id) ? 30 : 0)
      + (lang === 'en' && GOOD_EN.test(v.name) ? 20 : 0) + (NOVELTY.test(id) ? -80 : 0) + (/compact/i.test(id) ? -5 : 0)
      + (v.localService ? 5 : 0) + (/en[-_](GB|US)/i.test(v.lang) ? 3 : 0);
  };
  return voices(lang).sort((a, b) => score(b) - score(a));
}
function pickVoice() {
  const vs = rankedVoices();
  return vs.find(v => v.name === settings.voiceName) || vs[0] || null;
}

// Call from a tap handler, BEFORE any await.
export function unlockVoice() {
  if (!hasSynth()) return;
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch {}
  if (unlocked) return;
  try { // a short silent sound puts the page into "playback" audio (plays with the silent switch on)
    const a = new Audio('data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=');
    a.setAttribute('playsinline', ''); a.play().catch(() => {});
  } catch {}
  try {
    const u = new SpeechSynthesisUtterance(' ');
    u.volume = 0; u.lang = settings.lang === 'bg' ? 'bg-BG' : 'en-GB';
    speechSynthesis.speak(u);
  } catch {}
  unlocked = true;
  waitVoices();
}

const splitSentences = text => (text.replace(/\s+/g, ' ').match(/[^.!?…]+[.!?…]*["“”»']?\s*/g) || [text]).map(s => s.trim()).filter(Boolean);

let queueToken = 0;
export async function speak(text, { force = false, interrupt = false } = {}) {
  if ((!settings.on && !force) || !hasSynth() || !text) return;
  const my = interrupt ? ++queueToken : queueToken;
  if (interrupt) { speechSynthesis.cancel(); await new Promise(r => setTimeout(r, 60)); } // Safari drops speak() right after cancel()
  await waitVoices();
  const v = pickVoice();
  last.voice = v ? `${v.name} (${v.lang})` : '(system default)';
  for (const part of splitSentences(text)) {
    if (my !== queueToken) return; // a newer speak() interrupted this one
    const cont = await speakOne(part, v);
    if (!cont) return;
    await new Promise(r => setTimeout(r, 110)); // short, natural pause between sentences
  }
}
function speakOne(text, v) {
  return new Promise(res => {
    const u = new SpeechSynthesisUtterance(text);
    if (v) { u.voice = v; u.lang = v.lang; } else u.lang = settings.lang === 'bg' ? 'bg-BG' : 'en-GB';
    u.rate = settings.rate || 0.95; u.pitch = 1; u.volume = 1;
    const words = text.split(/\s+/).length;
    const t0 = performance.now();
    // never hang if the speech engine fails silently: move on after the expected time
    const guard = setTimeout(() => { last.ok = false; last.error = 'no end event'; res(true); }, (words / 2.3 / u.rate) * 1000 + 2500);
    u.onend = () => { clearTimeout(guard); last.ok = performance.now() - t0 > 150 || words < 3; if (last.ok) last.error = ''; res(true); };
    u.onerror = e => { clearTimeout(guard); last.ok = false; last.error = e.error || 'error'; res(e.error !== 'interrupted' && e.error !== 'canceled'); };
    try { speechSynthesis.speak(u); if (speechSynthesis.paused) speechSynthesis.resume(); }
    catch (e) { clearTimeout(guard); last.ok = false; last.error = String(e); res(false); }
  });
}
export function stopSpeaking() { queueToken++; if (hasSynth()) speechSynthesis.cancel(); }
