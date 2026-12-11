import {useEffect, useLayoutEffect, useRef, useState} from 'react';
import {createPortal} from 'react-dom';

/** Anchored popup rendered in a portal so cards and modals never clip it. Closes on outside click or Esc. */
export function Popover({anchor, onClose, label, className = '', children}) {
  const ref = useRef(null);
  const [pos, setPos] = useState({left: -9999, top: -9999});

  useLayoutEffect(() => {
    const a = anchor.current?.getBoundingClientRect();
    const p = ref.current?.getBoundingClientRect();
    if (!a || !p) return;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    let left = Math.min(Math.max(8, a.left), vw - p.width - 8);
    let top = a.bottom + 4;
    if (top + p.height > vh - 8 && a.top - p.height - 4 > 8) top = a.top - p.height - 4;
    top = Math.max(8, Math.min(top, vh - p.height - 8));
    setPos({left, top});
  }, [anchor]);

  useEffect(() => {
    const first = ref.current?.querySelector('input, button:not([disabled]), [tabindex="0"]');
    first?.focus({preventScroll: true});
    const onDown = (e) => {
      if (ref.current?.contains(e.target) || anchor.current?.contains(e.target)) return;
      onClose();
    };
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        e.preventDefault();
        onClose();
        anchor.current?.focus?.();
      }
    };
    document.addEventListener('pointerdown', onDown, true);
    window.addEventListener('keydown', onKey, true);
    // Only a width change closes it: on phones the on-screen keyboard changes the height while typing a label.
    let width = window.innerWidth;
    const onResize = () => { if (window.innerWidth !== width) { width = window.innerWidth; onClose(); } };
    window.addEventListener('resize', onResize);
    return () => {
      document.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('resize', onResize);
    };
  }, [anchor, onClose]);

  const onMenuKey = (e) => {
    if (!['ArrowDown', 'ArrowUp'].includes(e.key) || e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
    const items = [...ref.current.querySelectorAll('[role="menuitem"]:not([disabled])')];
    if (!items.length) return;
    const at = items.indexOf(document.activeElement);
    items[(at + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus();
    e.preventDefault();
  };

  return createPortal(
    <div ref={ref} data-popover className={`popover ${className}`} role="dialog" aria-label={label} style={{left: pos.left, top: pos.top}} onKeyDown={onMenuKey}>
      {children}
    </div>,
    document.body,
  );
}

/** Button + popover pair. `children` receives a close function. */
export function PopButton({icon, label, className = '', buttonClass = 'icon-btn', popClass = '', children, content, onOpen}) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  return (
    <>
      <button ref={ref} type="button" className={buttonClass} aria-label={label} title={label} aria-haspopup="dialog" aria-expanded={open}
        onClick={() => { setOpen((o) => !o); if (!open) onOpen?.(); }}>
        {content || icon}
      </button>
      {open && <Popover anchor={ref} label={label} className={popClass} onClose={() => setOpen(false)}>{children(() => setOpen(false))}</Popover>}
    </>
  );
}
