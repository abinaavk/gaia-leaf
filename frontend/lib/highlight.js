// The search API wraps matches in ⟦ ⟧. Turn that into safe segments for rendering (never innerHTML).
export function segments(snippet) {
  if (!snippet) return [];
  const out = [];
  const re = /⟦(.*?)⟧/gs;
  let last = 0;
  let m;
  while ((m = re.exec(snippet))) {
    if (m.index > last) out.push({text: snippet.slice(last, m.index), mark: false});
    out.push({text: m[1], mark: true});
    last = m.index + m[0].length;
  }
  if (last < snippet.length) out.push({text: snippet.slice(last), mark: false});
  return out;
}

/** Highlight query words in plain text (used for titles/bodies on cards). */
export function highlightText(text, query) {
  const words = (query || '').split(/[^\p{L}\p{N}]+/u).filter(Boolean).slice(0, 10);
  if (!words.length || !text) return [{text, mark: false}];
  const escaped = words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const re = new RegExp(`(${escaped.join('|')})`, 'giu');
  // Split with a capture group puts matches at odd indexes; drop empty pieces only after marking them.
  return text.split(re).map((s, i) => ({text: s, mark: i % 2 === 1})).filter((s) => s.text !== '');
}
