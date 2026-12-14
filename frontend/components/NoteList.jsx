import {memo, useLayoutEffect, useMemo, useRef, useState} from 'react';
import {Icon} from '../icons.jsx';
import {imageUrl} from '../api.js';
import {useApp} from '../context.js';
import {highlightText} from '../lib/highlight.js';
import {rowText} from '../lib/list.js';
import {dropTarget, moveId, neighbours} from '../lib/reorder.js';
import {swipeOutcome} from '../lib/mobile.js';
import {ago, formatReminder, isOverdue} from '../lib/time.js';

const reduced = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const MINI_ITEMS = 3;

export function Hl({text, query}) {
  if (!query) return text;
  return highlightText(text, query).map((s, i) => (s.mark ? <mark key={i}>{s.text}</mark> : s.text));
}

/** One note in the list: title, a short preview, open checklist items you can tick, labels, reminder and age. */
export const NoteRow = memo(function NoteRow({note, query, view, section, selected, dragging, onPointerDown, onKeyNav}) {
  const app = useApp();
  const trashed = view === 'trash';
  const local = !!note.local; // written offline, not on the server yet
  const {title, preview} = rowText(note);
  const open = (focus = false) => {
    if (app.consumeDrag()) return;
    if (trashed) { app.toast('Restore this note to edit it.'); return; }
    if (local) app.toast("This note syncs when you're back online. You can edit it after that.");
    else app.openNote(note.id, {focus});
  };
  const fromItems = !note.title.trim() && note.type === 'checklist';
  const openItems = note.items.filter((i) => !i.checked).slice(fromItems ? 1 : 0);
  const doneCount = note.items.filter((i) => i.checked).length;
  const thumb = note.images?.[0];
  const overdue = isOverdue(note);

  return (
    <article className={`note note-${note.color}${selected ? ' on' : ''}${dragging ? ' dragging' : ''}${note.pinned ? ' pinned' : ''}${local ? ' local' : ''}`}
      data-id={note.id} data-section={section} tabIndex={0} aria-label={title} aria-current={selected ? 'true' : undefined}
      onPointerDown={onPointerDown} onClick={(e) => { if (!e.target.closest('button, input, a, label')) open(); }}
      onKeyDown={(e) => { if (e.target === e.currentTarget) { if (e.key === 'Enter') { e.preventDefault(); open(true); } else onKeyNav?.(e); } }}>
      <div className="note-main">
        <h3><Hl text={title} query={query} /></h3>
        {preview && <p className="preview"><Hl text={preview} query={query} /></p>}
        {note.type === 'checklist' && note.items.length > 0 && (
          <ul className="mini-list">
            {openItems.slice(0, MINI_ITEMS).map((i) => (
              <li key={i.id}>
                <input type="checkbox" className="check-box small" checked={false} disabled={trashed || local}
                  aria-label={`Mark "${i.text || 'item'}" done`} onChange={() => app.toggleItem(note.id, i.id)} />
                <span><Hl text={i.text} query={query} /></span>
              </li>
            ))}
            {(openItems.length > MINI_ITEMS || doneCount > 0) && (
              <li className="mini-more">
                {openItems.length > MINI_ITEMS && `+${openItems.length - MINI_ITEMS} more`}
                {openItems.length > MINI_ITEMS && doneCount > 0 && ' · '}
                {doneCount > 0 && `${doneCount} of ${note.items.length} done`}
              </li>
            )}
          </ul>
        )}
        <div className="row">
          <span className="row-tags">
            {local && <span className="pill pending"><Icon name="offline" size={13} />Waiting to sync</span>}
            {note.reminder_at && (
              <span className={`pill reminder${note.reminder_done ? ' done' : ''}${overdue ? ' overdue' : ''}`}>
                <Icon name={note.reminder_repeat ? 'repeat' : 'clock'} size={13} />{formatReminder(note.reminder_at)}
              </span>
            )}
            {note.labels.map((l) => <span key={l.id} className="pill">{l.name}</span>)}
          </span>
          <span className="age">{ago(note.updated_at)}</span>
        </div>
      </div>
      {thumb && (
        <button type="button" className="thumb" aria-label={`Open image${note.images.length > 1 ? 's' : ''}`}
          onClick={() => app.openLightbox(note.images.map((i) => i.id), thumb.id)}>
          <img src={imageUrl(thumb.id, true)} alt="" loading="lazy" />
          {note.images.length > 1 && <span className="thumb-count">{note.images.length}</span>}
        </button>
      )}
      {note.pinned && !trashed && <span className="pin-dot" aria-hidden="true" />}
      {!local && (
        <div className="row-actions">
          {trashed ? (
            <>
              <button type="button" className="mini-btn" onClick={() => app.restore(note.id)}><Icon name="restore" size={16} />Restore</button>
              <button type="button" className="mini-btn danger" onClick={() => app.deleteForever(note.id)}><Icon name="trash" size={16} />Delete forever</button>
            </>
          ) : (
            <>
              <button type="button" className="icon-btn" aria-label={note.pinned ? 'Unpin note' : 'Pin note'} title={note.pinned ? 'Unpin (p)' : 'Pin (p)'}
                aria-pressed={note.pinned} onClick={() => app.togglePin(note.id)}><Icon name="pin" size={18} filled={note.pinned} /></button>
              <button type="button" className="icon-btn" aria-label={note.archived ? 'Unarchive' : 'Archive'} title={note.archived ? 'Unarchive (e)' : 'Archive (e)'}
                onClick={() => app.setArchived(note.id, !note.archived)}><Icon name={note.archived ? 'unarchive' : 'archive'} size={18} /></button>
              <button type="button" className="icon-btn" aria-label="Delete note" title="Delete (#)" onClick={() => app.trash(note.id)}><Icon name="trash" size={18} /></button>
            </>
          )}
        </div>
      )}
    </article>
  );
});

/** Sections of rows with drag to reorder (mouse: drag; touch: press and hold) and, on touch screens, swipe sideways
 *  to archive or unarchive. */
export function NoteList({sections, view, query, reorderable, selectedId}) {
  const app = useApp();
  const root = useRef(null);
  const prev = useRef(new Map());
  const [preview, setPreview] = useState(null); // {section, ids} while dragging
  const [dragId, setDragId] = useState(null);

  // FLIP: rows glide to their new place after a reorder.
  useLayoutEffect(() => {
    const next = new Map();
    root.current.querySelectorAll('[data-id]').forEach((el) => {
      const top = el.offsetTop;
      next.set(el.dataset.id, top);
      const p = prev.current.get(el.dataset.id);
      if (p !== undefined && dragId && !reduced() && Math.abs(p - top) > 1) {
        el.animate([{transform: `translateY(${p - top}px)`}, {transform: 'none'}], {duration: 160, easing: 'ease'});
      }
    });
    prev.current = next;
  });

  const startDrag = (e, note, section) => {
    const touch = e.pointerType !== 'mouse';
    const canSwipe = touch && view !== 'trash' && !note.local;
    if ((!reorderable && !canSwipe) || e.button > 0 || e.target.closest('button, input, textarea, a, select, label')) return;
    const card = e.currentTarget;
    const origin = {x: e.clientX, y: e.clientY};
    let ghost = null;
    let timer = null;
    let latest = section.notes.map((n) => n.id);
    let active = false;
    let swiping = false;
    let swipe = {dx: 0, x: e.clientX, t: e.timeStamp, v: 0, armed: false};

    const block = (ev) => { if (active) ev.preventDefault(); };
    const begin = () => {
      active = true;
      const r = card.getBoundingClientRect();
      ghost = card.cloneNode(true);
      ghost.classList.add('ghost');
      ghost.removeAttribute('data-id');
      Object.assign(ghost.style, {position: 'fixed', left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, pointerEvents: 'none', zIndex: 60, margin: 0});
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
        card.style.transform = `translateX(${dx}px)`;
        card.style.opacity = String(1 - Math.min(Math.abs(dx) / width, 1) * 0.6);
        const armed = !!swipeOutcome(dx, width);
        if (armed !== swipe.armed) { swipe.armed = armed; card.classList.toggle('armed', armed); if (armed) navigator.vibrate?.(6); }
        return;
      }
      const dist = Math.hypot(dx, dy);
      if (!active) {
        if (touch ? dist > 8 : dist > 5) {
          if (touch && canSwipe && Math.abs(dx) > Math.abs(dy) * 1.5) {
            // A quick sideways move (before the long press that starts reordering) is a swipe.
            clearTimeout(timer);
            swiping = true;
            card.classList.add('swiping');
            return;
          }
          if (touch || !reorderable) cleanup(); else begin();
        }
        if (!active) return;
      }
      ev.preventDefault();
      ghost.style.transform = `translate(${dx}px, ${dy}px) scale(1.02)`;
      const rects = [...root.current.querySelectorAll(`[data-section="${section.key}"][data-id]`)]
        .filter((el) => el.dataset.id !== note.id)
        .map((el) => { const r = el.getBoundingClientRect(); return {id: el.dataset.id, left: r.left, top: r.top, width: r.width, height: r.height}; });
      const own = card.getBoundingClientRect();
      if (ev.clientY >= own.top && ev.clientY <= own.bottom) return;
      const t = dropTarget(rects, ev.clientX, ev.clientY);
      if (!t) return;
      const next = moveId(latest, note.id, t.targetId, t.after);
      if (next.join() !== latest.join()) { latest = next; setPreview({section: section.key, ids: next}); }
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
      const reset = () => { card.classList.remove('swiping', 'armed'); card.style.transform = ''; card.style.opacity = ''; };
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
    if (touch && reorderable) timer = setTimeout(begin, 350);
  };

  // Alt + arrows moves the focused note.
  const keyNav = (e, note, section) => {
    if (!reorderable || !e.altKey || !['ArrowUp', 'ArrowDown'].includes(e.key)) return;
    e.preventDefault();
    const ids = section.notes.map((n) => n.id);
    const target = ids[ids.indexOf(note.id) + (e.key === 'ArrowUp' ? -1 : 1)];
    if (!target) return;
    const next = moveId(ids, note.id, target, e.key === 'ArrowDown');
    app.reorderNotes(note.id, next, neighbours(next, note.id));
    setTimeout(() => root.current.querySelector(`[data-id="${note.id}"]`)?.focus(), 50);
  };

  const rendered = useMemo(() => sections.map((section) => {
    const byId = new Map(section.notes.map((n) => [n.id, n]));
    const ids = preview && preview.section === section.key ? preview.ids : section.notes.map((n) => n.id);
    return {section, notes: ids.map((id) => byId.get(id)).filter(Boolean)};
  }), [sections, preview]);

  return (
    <div ref={root} className={`notes${dragId ? ' is-dragging' : ''}`}>
      {rendered.map(({section, notes}) => (
        <section key={section.key} className="notes-section" aria-label={section.title || 'Notes'}>
          {section.title && <h2 className="section-title">{section.title}<span>{section.notes.length}</span></h2>}
          {notes.map((note) => (
            <NoteRow key={note.id} note={note} query={query} view={view} section={section.key} selected={note.id === selectedId} dragging={dragId === note.id}
              onPointerDown={(e) => startDrag(e, note, section)} onKeyNav={(e) => keyNav(e, note, section)} />
          ))}
        </section>
      ))}
    </div>
  );
}
