import {useEffect, useLayoutEffect, useRef, useState} from 'react';
import {Icon} from '../icons.jsx';
import {countDone, deleteChecked, indentItem, insertAfter, makeItem, moveItem, splitCompleted, toggleItem, uncheckAll} from '../lib/checklist.js';

export function AutoText({value, onChange, className, ...rest}) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [value]);
  return <textarea ref={ref} rows={1} className={className} value={value} onChange={(e) => onChange(e.target.value)} {...rest} />;
}

/** Editable checklist: Enter adds, Tab indents, drag handle reorders, checked items collapse into a section. */
export function ChecklistEditor({items, onChange, moveCompleted = true, autoFocus = false}) {
  const [focusKey, setFocusKey] = useState(null);
  const [showDone, setShowDone] = useState(true);
  const [draggingKey, setDraggingKey] = useState(null);
  const root = useRef(null);
  const {open, done} = splitCompleted(items, moveCompleted);

  useEffect(() => {
    if (!focusKey) return;
    const el = root.current?.querySelector(`[data-key="${focusKey}"] textarea`);
    if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); }
    setFocusKey(null);
  }, [focusKey, items]);

  useEffect(() => {
    if (autoFocus && items.length) setFocusKey(items[items.length - 1].key);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const update = (key, patch) => onChange(items.map((i) => (i.key === key ? {...i, ...patch} : i)));
  const addAt = (key) => { const [next, fresh] = insertAfter(items, key); onChange(next); setFocusKey(fresh); };
  const remove = (key) => {
    const at = items.findIndex((i) => i.key === key);
    onChange(items.filter((i) => i.key !== key));
    const prev = items[at - 1] || items[at + 1];
    if (prev) setFocusKey(prev.key);
  };
  const addEnd = () => {
    const last = open[open.length - 1];
    const item = makeItem('', {indent: last ? last.indent : 0});
    // New items go after the last open item so they never hide among completed ones.
    const at = last ? items.findIndex((i) => i.key === last.key) + 1 : 0;
    onChange([...items.slice(0, at), item, ...items.slice(at)]);
    setFocusKey(item.key);
  };

  const onKey = (e, item) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.ctrlKey && !e.metaKey) { e.preventDefault(); addAt(item.key); }
    else if (e.key === 'Backspace' && item.text === '') { e.preventDefault(); remove(item.key); }
    else if (e.key === 'Tab') { e.preventDefault(); onChange(indentItem(items, item.key, e.shiftKey ? -1 : 1)); }
    else if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && !e.altKey) {
      const rows = [...root.current.querySelectorAll('[data-key] textarea')];
      const at = rows.indexOf(e.target);
      const next = rows[at + (e.key === 'ArrowUp' ? -1 : 1)];
      const el = e.target;
      const edge = e.key === 'ArrowUp' ? el.selectionStart === 0 : el.selectionEnd === el.value.length;
      if (next && edge) { e.preventDefault(); next.focus(); }
    }
  };

  const startDrag = (e, key, section) => {
    e.preventDefault();
    const handle = e.currentTarget;
    handle.setPointerCapture(e.pointerId);
    setDraggingKey(key);
    let current = items;
    const move = (ev) => {
      const el = document.elementFromPoint(ev.clientX, ev.clientY)?.closest('[data-key]');
      if (!el || el.dataset.section !== section || el.dataset.key === key) return;
      const r = el.getBoundingClientRect();
      const next = moveItem(current, key, el.dataset.key, ev.clientY > r.top + r.height / 2);
      if (next !== current) { current = next; onChange(next); }
    };
    const end = () => {
      handle.removeEventListener('pointermove', move);
      handle.removeEventListener('pointerup', end);
      handle.removeEventListener('pointercancel', end);
      setDraggingKey(null);
    };
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', end);
    handle.addEventListener('pointercancel', end);
  };

  const row = (item, section) => (
    <li key={item.key} data-key={item.key} data-section={section}
      className={`check-item indent-${item.indent}${item.checked ? ' checked' : ''}${draggingKey === item.key ? ' dragging' : ''}`}>
      <button type="button" className="drag-handle" aria-label="Drag to reorder" title="Drag to reorder"
        onPointerDown={(e) => startDrag(e, item.key, section)}
        onKeyDown={(e) => {
          if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
            e.preventDefault();
            const list = section === 'open' ? open : done;
            const at = list.findIndex((i) => i.key === item.key);
            const target = list[at + (e.key === 'ArrowUp' ? -1 : 1)];
            if (target) onChange(moveItem(items, item.key, target.key, e.key === 'ArrowDown'));
          }
        }}>
        <Icon name="drag" size={18} />
      </button>
      <input type="checkbox" className="check-box" checked={item.checked} aria-label={`Mark "${item.text || 'item'}" ${item.checked ? 'not done' : 'done'}`}
        onChange={() => onChange(toggleItem(items, item.key))} />
      <AutoText className="item-text" value={item.text} aria-label="List item" placeholder="List item" maxLength={2000}
        onChange={(text) => update(item.key, {text})} onKeyDown={(e) => onKey(e, item)} />
      <button type="button" className="icon-btn small item-remove" aria-label="Delete item" title="Delete item" onClick={() => remove(item.key)}><Icon name="close" size={16} /></button>
    </li>
  );

  return (
    <div className="checklist-editor" ref={root}>
      <ul className="check-list">{open.map((i) => row(i, 'open'))}</ul>
      <button type="button" className="add-item" onClick={addEnd}><Icon name="plus" size={18} /> List item</button>
      {done.length > 0 && (
        <div className="completed">
          <button type="button" className="completed-toggle" aria-expanded={showDone} onClick={() => setShowDone((s) => !s)}>
            <Icon name={showDone ? 'chevronDown' : 'chevronRight'} size={18} /> {done.length} completed {done.length === 1 ? 'item' : 'items'}
          </button>
          {showDone && <ul className="check-list">{done.map((i) => row(i, 'done'))}</ul>}
        </div>
      )}
    </div>
  );
}

export function ChecklistMenuItems(items, onChange) {
  const any = countDone(items) > 0;
  return [
    {label: 'Delete checked items', icon: 'trash', disabled: !any, onClick: () => onChange(deleteChecked(items))},
    {label: 'Uncheck all items', icon: 'restore', disabled: !any, onClick: () => onChange(uncheckAll(items))},
  ];
}
