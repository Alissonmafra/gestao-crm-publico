// Som único de notificação compartilhado por leads, tarefas e atividades.
const STORAGE_KEY = 'crm_sound_muted';
const EVENT_NAME = 'crm-sound-muted-changed';

let audio: HTMLAudioElement | null = null;

function getAudio() {
  if (typeof window === 'undefined') return null;
  if (!audio) {
    audio = new Audio('/notification.mp3');
    audio.volume = 0.5;
  }
  return audio;
}

export function isSoundMuted(): boolean {
  if (typeof window === 'undefined') return false;
  return localStorage.getItem(STORAGE_KEY) === 'true';
}

export function setSoundMuted(muted: boolean) {
  if (typeof window === 'undefined') return;
  localStorage.setItem(STORAGE_KEY, muted ? 'true' : 'false');
  window.dispatchEvent(new CustomEvent(EVENT_NAME, { detail: muted }));
}

export function playNotificationSound() {
  if (isSoundMuted()) return;
  const a = getAudio();
  if (!a) return;
  try {
    a.currentTime = 0;
    a.play().catch(() => {});
  } catch {
    /* ignore */
  }
}

export const SOUND_MUTED_EVENT = EVENT_NAME;
