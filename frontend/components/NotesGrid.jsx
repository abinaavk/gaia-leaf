import {useEffect, useLayoutEffect, useMemo, useRef, useState} from 'react';
import {useApp} from '../context.js';
import {columnCount, distribute, estimateHeight} from '../lib/masonry.js';
import {dropTarget, moveId, neighbours} from '../lib/reorder.js';
import {swipeOutcome} from '../lib/mobile.js';
import {NoteCard} from './NoteCard.jsx';

const reduced = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** Masonry sections of cards with pointer-based drag-and-drop (mouse: drag; touch: press and hold) and, on touch
 *  screens, swipe sideways to archive or unarchive. */
export function NotesGrid({sections, view, query, reorderable}) {
  const app = useApp();
  const root = useRef(null);
  const prev = useRef(new Map());
  const [width, setWidth] = useState(1000);
  const [preview, setPreview] = useState(null); // {section, ids}
  const [dragId, setDragId] = useState(null);
  const gridView = app.settings.view;

  useEffect(() => {
    const el = root.current;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    setWidth(el.clientWidth);
    return () => ro.disconnect();
  }, []);

  // FLIP animation so cards glide to their new place after a reorder or resize.
  useLayoutEffect(() => {
    const box = root.current.getBoundingClientRect();
    const next = new Map();
    root.current.querySelectorAll('[data-id]').forEach((el) => {
      const r = el.getBoundingClientRect();
      const pos = {left: r.left - box.left, top: r.top - box.top};
      next.set(el.dataset.id, pos);
      const p = prev.current.get(el.dataset.id);
      if (p && !reduced() && (Math.abs(p.left - pos.left) > 1 || Math.abs(p.top - pos.top) > 1)) {
        el.animate([{transform: `translate(${p.left - pos.left}px, ${p.top - pos.top}px)`}, {transform: 'none'}], {duration: 180, easing: 'ease'});
      }
    });
    prev.current = next;
  });

  const idsOf = (section) => (preview && preview.section === section.key ? preview.ids : section.notes.map((n) => n.id));
  const columns = columnCount(width, gridView);

  const startDrag = (e, note, section) => {
    const touch = e.pointerType !== 'mouse';
    const canSwipe = touch && view !== 'trash' && !note.local;
    if ((!reorderable && !canSwipe) || e.button > 0 || e.target.closest('button, input, textarea, a, select, label, mark')) return;
    const card = e.currentTarget;
    const origin = {x: e.clientX, y: e.clientY};
    let ghost = null;
    let timer = null;
    let latest = section.notes.map((n) => n.id);
    let offset = {x: 0, y: 0};
    let active = false;
    let swiping = false;
    let swipe = {dx: 0, x: e.clientX, t: e.timeStamp, v: 0, armed: false};

    const block = (ev) => { if (active) ev.preventDefault(); };
    const begin = () => {
      active = true;
      const r = card.getBoundingClientRect();
      offset = {x: origin.x - r.left, y: origin.y - r.top};
      ghost = card.cloneNode(true);
      ghost.classList.add('ghost');
      ghost.removeAttribute('data-id');
      Object.assign(ghost.style, {position: 'fixed', left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, pointerEvents: 'none', zIndex: 60});
      document.body.appendChild(ghost);
      setDragId(note.id);
      setPreview({section: section.key, ids: latest});
      navigator.vibrate?.(8);
    };
    const move = (ev) => {
      const dx = ev.clientX - origin.x;
      const dy = ev.clientY - origin.y;
      if (swiping) {
        ev.preventDefault();
        const dt = Math.max(1, ev.timeStamp - swipe.t);
        swipe = {...swipe, dx, v: (ev.clientX - swipe.x) / dt, x: ev.clientX, t: ev.timeStamp};
        const width = card.offsetWidth || 300;
        card.style.transform = `translateX(${dx}px) rotate(${dx / width * 3}deg)`;
        card.style.opacity = String(1 - Math.min(Math.abs(dx) / width, 1) * 0.6);
        const armed = !!swipeOutcome(dx, width);
        if (armed !== swipe.armed) { swipe.armed = armed; if (armed) navigator.vibrate?.(6); }
        return;
      }
      const dist = Math.hypot(dx, dy);
      if (!active) {
        if (touch ? dist > 8 : dist > 5) {
          if (touch && canSwipe && Math.abs(dx) > Math.abs(dy) * 1.5) {
            // A quick sideways move (before the long-press that starts reordering) is a swipe.
            clearTimeout(timer);
            swiping = true;
            card.classList.add('swiping');
            return;
          }
          if (touch) cleanup(); else begin();
        }
        if (!active) return;
      }
      ev.preventDefault();
      ghost.style.transform = `translate(${ev.clientX - origin.x}px, ${ev.clientY - origin.y}px) scale(1.03) rotate(1deg)`;
      const own = card.getBoundingClientRect();
      if (ev.clientX >= own.left && ev.clientX <= own.right && ev.clientY >= own.top && ev.clientY <= own.bottom) return;
      const rects = [...root.current.querySelectorAll(`[data-section="${section.key}"][data-id]`)]
        .filter((el) => el.dataset.id !== note.id)
        .map((el) => { const r = el.getBoundingClientRect(); return {id: el.dataset.id, left: r.left, top: r.top, width: r.width, height: r.height}; });
      const t = dropTarget(rects, ev.clientX, ev.clientY);
      if (!t) return;
      const next = moveId(latest, note.id, t.targetId, t.after);
      if (next !== latest && next.join() !== latest.join()) { latest = next; setPreview({section: section.key, ids: next}); }
    };
    function cleanup() {
      clearTimeout(timer);
      document.removeEventListener('pointermove', move);
      document.removeEventListener('pointerup', up);
      document.removeEventListener('pointercancel', cancel);
      document.removeEventListener('touchmove', block);
      document.removeEventListener('keydown', key, true);
      ghost?.remove();
      setDragId(null);
      setPreview(null);
      active = false;
    }
    function endSwipe(commit) {
      swiping = false;
      const width = card.offsetWidth || 300;
      const way = commit ? swipeOutcome(swipe.dx, width, swipe.v) : null;
      const reset = () => { card.classList.remove('swiping'); card.style.transform = ''; card.style.opacity = ''; };
      app.suppressClick();
      if (!way) {
        if (reduced() || !swipe.dx) { reset(); return; }
        card.animate([{transform: card.style.transform, opacity: card.style.opacity}, {transform: 'none', opacity: 1}], {duration: 160, easing: 'ease-out'}).finished.finally(reset);
        card.style.transform = ''; card.style.opacity = '';
        return;
      }
      const off = (way === 'right' ? 1 : -1) * (window.innerWidth || width * 2);
      const done = () => { reset(); app.setArchived(note.id, !note.archived); };
      if (reduced()) { done(); return; }
      card.animate([{transform: card.style.transform, opacity: card.style.opacity}, {transform: `translateX(${off}px)`, opacity: 0}], {duration: 160, easing: 'ease-in', fill: 'forwards'})
        .finished.then(done, done);
    }
    function up() {
      if (swiping) { cleanup(); endSwipe(true); return; }
      const moved = active;
      const changed = latest.join() !== section.notes.map((n) => n.id).join();
      cleanup();
      if (moved) {
        app.suppressClick();
        if (changed) app.reorderNotes(note.id, latest, neighbours(latest, note.id));
      }
    }
    function cancel() { const was = swiping; cleanup(); if (was) endSwipe(false); }
    function key(ev) { if (ev.key === 'Escape') { ev.stopPropagation(); cleanup(); } }
    document.addEventListener('pointermove', move, {passive: false});
    document.addEventListener('pointerup', up);
    document.addEventListener('pointercancel', cancel);
    document.addEventListener('touchmove', block, {passive: false});
    document.addEventListener('keydown', key, true);
    if (touch && reorderable) timer = setTimeout(begin, 300);
  };

  const keyNav = (e, note, section) => {
    if (!reorderable || !e.altKey) return;
    const ids = section.notes.map((n) => n.id);
    const at = ids.indexOf(note.id);
    const back = ['ArrowUp', 'ArrowLeft'].includes(e.key);
    const fwd = ['ArrowDown', 'ArrowRight'].includes(e.key);
    if (!back && !fwd) return;
    e.preventDefault();
    const target = ids[at + (back ? -1 : 1)];
    if (!target) return;
    const next = moveId(ids, note.id, target, fwd);
    app.reorderNotes(note.id, next, neighbours(next, note.id));
    setTimeout(() => root.current.querySelector(`[data-id="${note.id}"]`)?.focus(), 50);
  };

  const rendered = useMemo(() => sections.map((section) => {
    const byId = new Map(section.notes.map((n) => [n.id, n]));
    const ordered = idsOf(section).map((id) => byId.get(id)).filter(Boolean);
    return {section, columns: distribute(ordered, columns, estimateHeight)};
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [sections, preview, columns]);

  return (
    <div ref={root} className={`grid ${gridView} view-${view}${dragId ? ' is-dragging' : ''}`}>
      {rendered.map(({section, columns: cols}) => (
        <section key={section.key} className="grid-section" aria-label={section.title || 'Notes'}>
          {section.title && <h2 className="section-title">{section.title}</h2>}
          <div className="masonry">
            {cols.map((col, c) => (
              <div className="column" key={c}>
                {col.map((note) => (
                  <NoteCard key={note.id} note={note} query={query} view={view} section={section.key} dragging={dragId === note.id}
                    onPointerDown={(e) => startDrag(e, note, section)} onKeyNav={(e) => keyNav(e, note, section)} />
                ))}
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
