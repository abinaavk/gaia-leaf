import {useEffect, useRef} from 'react';

// ---- Back button closes the top overlay -------------------------------------------------------
// On phones (and in the installed app) Back should close the open note, sheet, drawer or viewer rather than
// leave Gaia Leaf. Each open overlay adds one history entry with the same URL; Back pops the newest overlay.
const stack = [];
let ignore = 0;
let tokens = 0;

if (typeof window !== 'undefined') {
  window.addEventListener('popstate', () => {
    if (ignore > 0) { ignore -= 1; return; }
    stack.pop()?.close();
  });
}

/** While `active`, the browser's Back button calls `onClose` instead of navigating. */
export function useBackClose(active, onClose) {
  const latest = useRef(onClose);
  latest.current = onClose;
  useEffect(() => {
    if (!active || typeof history === 'undefined') return undefined;
    const token = ++tokens;
    const entry = {popped: false, close: () => { entry.popped = true; latest.current?.(); }};
    stack.push(entry);
    history.pushState({...(history.state || {}), gleafOverlay: token}, '');
    return () => {
      const at = stack.indexOf(entry);
      if (at >= 0) stack.splice(at, 1);
      // Closed from the UI: drop our history entry, unless the user has since navigated elsewhere. Checked a
      // moment later because a tapped link changes the URL only after this cleanup has run.
      if (!entry.popped) {
        setTimeout(() => { if (history.state?.gleafOverlay === token) { ignore += 1; history.back(); } }, 0);
      }
    };
  }, [active]);
}

// ---- On-screen keyboard -----------------------------------------------------------------------
/** Keeps --kb (the height the on-screen keyboard covers) up to date so bottom sheets stay above it. */
export function trackKeyboard() {
  const vv = typeof window !== 'undefined' && window.visualViewport;
  if (!vv) return () => {};
  const root = document.documentElement;
  let frame = 0;
  const update = () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      const covered = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop));
      // Small differences are browser chrome, not a keyboard.
      root.style.setProperty('--kb', `${covered > 80 ? covered : 0}px`);
      root.classList.toggle('keyboard-open', covered > 80);
    });
  };
  vv.addEventListener('resize', update);
  vv.addEventListener('scroll', update);
  update();
  return () => { vv.removeEventListener('resize', update); vv.removeEventListener('scroll', update); };
}

/** True on phones and tablets without a mouse. */
export const coarsePointer = () => typeof window !== 'undefined' && !!window.matchMedia?.('(hover: none) and (pointer: coarse)').matches;
export const narrowScreen = () => typeof window !== 'undefined' && !!window.matchMedia?.('(max-width: 899px)').matches;

// ---- Layout -------------------------------------------------------------------------------------
/** How navigation is shown at a window width (styles.css uses the same breakpoints). Pure, for tests.
 *  'drawer': phones, a slide-out menu. 'rail': tablets, a narrow rail that the menu button widens over the notes.
 *  'sidebar': computers, a sidebar beside the notes that the menu button collapses to a rail. */
export function navMode(width) {
  if (width >= 900) return 'sidebar';
  if (width >= 600) return 'rail';
  return 'drawer';
}

/** Whether the computer sidebar shows as a rail: the saved choice, otherwise only when the window is too narrow
 *  for a full sidebar and a comfortable board of notes. Pure, for tests. */
export function railCollapsed(saved, width) {
  if (saved === 'collapsed') return true;
  if (saved === 'expanded') return false;
  return width < 1200;
}

// ---- Swipe -------------------------------------------------------------------------------------
/** Decides what a horizontal gesture means. Pure, for tests. */
export function swipeOutcome(dx, width, velocity = 0) {
  const far = Math.abs(dx) > Math.max(80, width * 0.35);
  const flick = Math.abs(velocity) > 0.6 && Math.abs(dx) > 40 && Math.sign(velocity) === Math.sign(dx);
  return far || flick ? (dx > 0 ? 'right' : 'left') : null;
}
