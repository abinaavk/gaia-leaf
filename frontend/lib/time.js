// Date helpers for "Edited ...", reminders and quick options.
const pad = (n) => String(n).padStart(2, '0');

export function formatEdited(iso, now = new Date()) {
  const d = new Date(iso);
  const sameDay = d.toDateString() === now.toDateString();
  const time = d.toLocaleTimeString([], {hour: 'numeric', minute: '2-digit'});
  if (sameDay) return `Edited ${time}`;
  const opts = d.getFullYear() === now.getFullYear() ? {month: 'short', day: 'numeric'} : {month: 'short', day: 'numeric', year: 'numeric'};
  return `Edited ${d.toLocaleDateString([], opts)}`;
}

export function formatReminder(iso, now = new Date()) {
  const d = new Date(iso);
  const time = d.toLocaleTimeString([], {hour: 'numeric', minute: '2-digit'});
  const tomorrow = new Date(now); tomorrow.setDate(now.getDate() + 1);
  if (d.toDateString() === now.toDateString()) return `Today, ${time}`;
  if (d.toDateString() === tomorrow.toDateString()) return `Tomorrow, ${time}`;
  const opts = d.getFullYear() === now.getFullYear() ? {month: 'short', day: 'numeric'} : {month: 'short', day: 'numeric', year: 'numeric'};
  return `${d.toLocaleDateString([], opts)}, ${time}`;
}

export function quickReminders(now = new Date()) {
  const at = (date, h) => { const d = new Date(date); d.setHours(h, 0, 0, 0); return d; };
  const options = [];
  const later = at(now, 18);
  if (now.getHours() < 17) options.push({id: 'later', label: 'Later today', date: later});
  const tomorrow = new Date(now); tomorrow.setDate(now.getDate() + 1);
  options.push({id: 'tomorrow', label: 'Tomorrow morning', date: at(tomorrow, 8)});
  const next = new Date(now); next.setDate(now.getDate() + ((8 - now.getDay()) % 7 || 7));
  options.push({id: 'week', label: 'Next week', date: at(next, 8)});
  return options;
}

/** <input type="datetime-local"> value for a Date, in local time. */
export const toLocalInput = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
export const fromLocalInput = (value) => (value ? new Date(value).toISOString() : null);

export const isOverdue = (note, now = Date.now()) => !!note.reminder_at && !note.reminder_done && new Date(note.reminder_at).getTime() <= now;

/** Split reminder notes into upcoming and done lists, soonest first. */
export function groupReminders(notes) {
  const sorted = [...notes].sort((a, b) => a.reminder_at.localeCompare(b.reminder_at));
  return {upcoming: sorted.filter((n) => !n.reminder_done), done: sorted.filter((n) => n.reminder_done)};
}

/** Short relative time for the note list: "just now", "5 min ago", "3 h ago", "Yesterday", "4 d ago", then a date. */
export function ago(iso, now = new Date()) {
  const d = new Date(iso);
  const mins = Math.round((now - d) / 6e4);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  if (mins < 60 * 24 && d.toDateString() === now.toDateString()) return `${Math.round(mins / 60)} h ago`;
  const yesterday = new Date(now); yesterday.setDate(now.getDate() - 1);
  if (d.toDateString() === yesterday.toDateString()) return 'Yesterday';
  if (mins < 60 * 24 * 7) return `${Math.max(2, Math.round(mins / 1440))} d ago`;
  const opts = d.getFullYear() === now.getFullYear() ? {month: 'short', day: 'numeric'} : {month: 'short', day: 'numeric', year: 'numeric'};
  return d.toLocaleDateString([], opts);
}

/** Words in a piece of text (for the editor footer). */
export const wordCount = (text) => (text.trim() ? text.trim().split(/\s+/).length : 0);
