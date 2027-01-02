const PID_KEY = 'caa_participant_id';
const NAME_KEY = 'caa_display_name';

export function getParticipantId() {
  if (typeof window === 'undefined') return 'guest_ssr';
  let id = window.localStorage.getItem(PID_KEY);
  if (!id) {
    const rand =
      typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID().replace(/-/g, '').slice(0, 12)
        : Math.random().toString(36).slice(2, 14);
    id = `p_${rand}`;
    window.localStorage.setItem(PID_KEY, id);
  }
  return id;
}

export function saveParticipantId(id) {
  if (typeof window === 'undefined') return '';
  const clean = String(id || '').trim().slice(0, 64);
  if (clean && /^p_[A-Za-z0-9_-]+$/.test(clean)) {
    window.localStorage.setItem(PID_KEY, clean);
    return clean;
  }
  return '';
}

export function getSavedDisplayName() {
  if (typeof window === 'undefined') return '';
  return window.localStorage.getItem(NAME_KEY) || '';
}

export function saveDisplayName(name) {
  if (typeof window === 'undefined') return;
  const clean = String(name || '').trim().slice(0, 30);
  if (clean) {
    window.localStorage.setItem(NAME_KEY, clean);
  }
}
