import type { AnnouncementLanguage } from './queueLogic';

export function isSpeechSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
}

export function hasVoiceForLanguage(lang: AnnouncementLanguage): boolean {
  if (!isSpeechSupported()) return false;
  const voices = window.speechSynthesis.getVoices();
  if (voices.length === 0) return true; // Voices may still be loading
  const prefix = lang === 'ta' ? 'ta' : 'en';
  return voices.some((v) => v.lang.toLowerCase().startsWith(prefix));
}

function playSoftChime(): Promise<void> {
  return new Promise((resolve) => {
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) {
        resolve();
        return;
      }
      const ctx = new AudioCtx();
      const now = ctx.currentTime;
      const notes = [587.33, 880]; // D5 -> A5 gentle announcement ding
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.14);
        gain.gain.setValueAtTime(0.0001, now + idx * 0.14);
        gain.gain.exponentialRampToValueAtTime(0.12, now + idx * 0.14 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.14 + 0.28);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.14);
        osc.stop(now + idx * 0.14 + 0.3);
      });
      window.setTimeout(() => {
        void ctx.close().catch(() => {});
        resolve();
      }, 420);
    } catch {
      resolve();
    }
  });
}

function selectVoice(lang: AnnouncementLanguage): SpeechSynthesisVoice | null {
  if (!isSpeechSupported()) return null;
  const voices = window.speechSynthesis.getVoices();
  const target = lang === 'ta' ? 'ta' : 'en';
  const exactIn = voices.find((v) => v.lang.toLowerCase() === `${target}-in`);
  if (exactIn) return exactIn;
  return voices.find((v) => v.lang.toLowerCase().startsWith(target)) ?? null;
}

export async function speakAnnouncement(
  text: string,
  lang: AnnouncementLanguage,
  options?: { withChime?: boolean; interrupt?: boolean }
): Promise<boolean> {
  if (!isSpeechSupported()) return false;

  if (options?.withChime) {
    await playSoftChime();
  }

  try {
    if (options?.interrupt) {
      window.speechSynthesis.cancel();
    }
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = lang === 'ta' ? 'ta-IN' : 'en-IN';
    utterance.rate = 0.94;
    utterance.pitch = 1;
    const voice = selectVoice(lang);
    if (voice) {
      utterance.voice = voice;
    }
    window.speechSynthesis.speak(utterance);
    return true;
  } catch {
    return false;
  }
}

export function stopAnnouncements(): void {
  if (!isSpeechSupported()) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // Ignore cancellation errors
  }
}
