// Original inline SVG icon set (24x24 grid, 1.8 stroke). Drawn for Gaia Leaf; no third-party assets.
const P = {
  menu: 'M4 7h16M4 12h16M4 17h16',
  search: 'M10.5 17a6.5 6.5 0 1 1 0-13 6.5 6.5 0 0 1 0 13ZM15.5 15.5 20 20',
  refresh: 'M19 8a8 8 0 1 0 1.2 5M19 3.5V8h-4.5',
  grid: 'M4 4h6.5v6.5H4zM13.5 4H20v6.5h-6.5zM4 13.5h6.5V20H4zM13.5 13.5H20V20h-6.5z',
  list: 'M4 6h16M4 12h16M4 18h16',
  settings: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM19.4 13.5a7.7 7.7 0 0 0 0-3l1.8-1.4-1.8-3.2-2.1.8a7.6 7.6 0 0 0-2.6-1.5L14.4 3h-3.6l-.3 2.2a7.6 7.6 0 0 0-2.6 1.5l-2.1-.8-1.8 3.2 1.8 1.4a7.7 7.7 0 0 0 0 3l-1.8 1.4 1.8 3.2 2.1-.8a7.6 7.6 0 0 0 2.6 1.5l.3 2.2h3.6l.3-2.2a7.6 7.6 0 0 0 2.6-1.5l2.1.8 1.8-3.2Z',
  note: 'M6 3.5h12v17H6zM9 8.5h6M9 12h6M9 15.5h3',
  checklist: 'M4 6.5l1.5 1.5L8 5.5M4 12.5l1.5 1.5L8 11.5M4 18.5l1.5 1.5L8 17.5M11.5 7h8.5M11.5 13h8.5M11.5 19h8.5',
  bell: 'M6 16.5V11a6 6 0 1 1 12 0v5.5l1.5 2h-15ZM10 20.5a2.2 2.2 0 0 0 4 0',
  palette: 'M12 3.5a8.5 8.5 0 1 0 0 17c1.4 0 2-1 1.5-2.2-.6-1.4.2-2.8 1.8-2.8H17a3.5 3.5 0 0 0 3.5-3.5C20.5 7.1 16.7 3.5 12 3.5ZM7.5 12.5h.01M9.5 8.5h.01M14.5 8h.01',
  image: 'M4 5h16v14H4zM4 16l4.5-4.5 4 4 3-3L20 17M9 9.5h.01',
  archive: 'M3.5 5h17v4h-17zM5 9v10h14V9M10 13h4',
  unarchive: 'M3.5 5h17v4h-17zM5 9v10h14V9M12 17v-5M9.5 14.5 12 12l2.5 2.5',
  more: 'M12 5.5h.01M12 12h.01M12 18.5h.01',
  trash: 'M4.5 6.5h15M9.5 6.5V4h5v2.5M6.5 6.5l1 13.5h9l1-13.5M10 10.5v6M14 10.5v6',
  undo: 'M9 8H15a4.5 4.5 0 0 1 0 9h-4M9 8l3-3M9 8l3 3',
  redo: 'M15 8H9a4.5 4.5 0 0 0 0 9h4M15 8l-3-3M15 8l-3 3',
  pin: 'M14.5 4.5 20 10l-2 .8-3 3 .3 3.7-1.3 1.3-3.2-3.2L5.5 19l-.5-.5 4.4-4.8-3.2-3.2 1.3-1.3 3.7.3 3-3Z',
  label: 'M4 6.5v5.2l8.4 8.4a1.5 1.5 0 0 0 2.1 0l5.6-5.6a1.5 1.5 0 0 0 0-2.1L11.7 4H6.5A2.5 2.5 0 0 0 4 6.5ZM8 8h.01',
  edit: 'M5 19l.8-3.8L16.2 4.8a1.8 1.8 0 0 1 2.5 0l.5.5a1.8 1.8 0 0 1 0 2.5L8.8 18.2ZM14.5 6.5l3 3',
  close: 'M6 6l12 12M18 6 6 18',
  plus: 'M12 5v14M5 12h14',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  sun: 'M12 16.5a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9ZM12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4',
  moon: 'M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z',
  download: 'M12 4v11M7.5 10.5 12 15l4.5-4.5M5 19.5h14',
  upload: 'M12 16V5M7.5 9.5 12 5l4.5 4.5M5 19.5h14',
  logout: 'M10 4.5H5.5v15H10M14.5 8l4 4-4 4M18.5 12H9.5',
  restore: 'M4.5 12a7.5 7.5 0 1 0 2.4-5.5M4.5 4.5V8H8M12 8v4.5l3 1.5',
  keyboard: 'M3.5 6.5h17v11h-17zM7 10h.01M10 10h.01M14 10h.01M17 10h.01M7.5 14h9',
  chevronDown: 'M6 9.5l6 6 6-6',
  chevronRight: 'M9.5 6l6 6-6 6',
  offline: 'M3 3l18 18M8.5 8.8A9 9 0 0 0 3 11.5M5.8 14.2a9 9 0 0 1 3-2.2M10 17a4.5 4.5 0 0 1 3-1.6M12 20.5h.01M15.5 11a9 9 0 0 1 5.5.5',
  drag: 'M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01',
  indent: 'M4 6h16M11 11h9M11 16h9M4 20h16M4 10l3 2.5L4 15Z',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4.5 20a7.5 7.5 0 0 1 15 0',
  repeat: 'M17 3l3 3-3 3M4 11V9.5A3.5 3.5 0 0 1 7.5 6H20M7 21l-3-3 3-3M20 13v1.5a3.5 3.5 0 0 1-3.5 3.5H4',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 7v5l3.5 2',
  copy: 'M8.5 8.5h10v11h-10zM5.5 15.5v-11h10',
  filter: 'M4 6.5h16M7 12h10M10 17.5h4',
  back: 'M14.5 5.5 8 12l6.5 6.5',
  sort: 'M7 4.5v15M3.5 16 7 19.5 10.5 16M17 19.5v-15M13.5 8 17 4.5 20.5 8',
  duplicate: 'M8.5 8.5h10v11h-10zM5.5 15.5v-11h10M13.5 11.5v5M11 14h5',
};

export function Icon({name, size = 24, filled = false, className = '', title}) {
  return (
    <svg className={`icon ${className}`} width={size} height={size} viewBox="0 0 24 24" fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden={title ? undefined : 'true'}
      role={title ? 'img' : undefined} aria-label={title}>
      <path d={P[name] || P.more} />
    </svg>
  );
}

export function Logo({size = 32}) {
  return (
    <svg className="logo" width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <rect width="48" height="48" rx="14" fill="var(--accent)" />
      <path d="M35 11C17 10 9 21 17 31c10 8 21-1 18-20Z" fill="var(--card)" />
      <path d="M13 36 29 20M22 27l-1-8M25 24l8 1" fill="none" stroke="var(--accent)" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}

// Friendly original illustrations for empty states.
export function Illustration({kind}) {
  const common = {width: 160, height: 120, viewBox: '0 0 160 120', fill: 'none', 'aria-hidden': 'true', className: 'illustration'};
  const leaf = <path d="M104 22C70 20 56 42 70 62c18 16 40-2 34-40Z" fill="var(--accent-soft)" stroke="var(--accent)" strokeWidth="2.5" strokeLinejoin="round" />;
  const stem = <path d="M60 94 92 52M78 70l-2-16M84 62l14 2" stroke="var(--accent)" strokeWidth="2.5" strokeLinecap="round" />;
  switch (kind) {
    case 'archive':
      return <svg {...common}><rect x="34" y="34" width="92" height="26" rx="6" fill="var(--accent-soft)" stroke="var(--accent)" strokeWidth="2.5" /><path d="M42 60v38h76V60M68 76h24" stroke="var(--accent)" strokeWidth="2.5" strokeLinecap="round" /></svg>;
    case 'trash':
      return <svg {...common}><path d="M42 40h76M66 40v-9h28v9M50 40l5 58h50l5-58" fill="var(--accent-soft)" stroke="var(--accent)" strokeWidth="2.5" strokeLinejoin="round" /><path d="M72 56v28M88 56v28" stroke="var(--accent)" strokeWidth="2.5" strokeLinecap="round" /></svg>;
    case 'reminders':
      return <svg {...common}><path d="M52 84V62a28 28 0 0 1 56 0v22l6 8H46Z" fill="var(--accent-soft)" stroke="var(--accent)" strokeWidth="2.5" strokeLinejoin="round" /><path d="M72 100a8 8 0 0 0 16 0" stroke="var(--accent)" strokeWidth="2.5" strokeLinecap="round" /></svg>;
    case 'search':
      return <svg {...common}><circle cx="72" cy="54" r="24" fill="var(--accent-soft)" stroke="var(--accent)" strokeWidth="2.5" /><path d="M90 72l24 24" stroke="var(--accent)" strokeWidth="3" strokeLinecap="round" /><path d="M62 54h20" stroke="var(--accent)" strokeWidth="2.5" strokeLinecap="round" /></svg>;
    case 'offline':
      return <svg {...common}>{leaf}{stem}<path d="M30 100 130 20" stroke="var(--muted)" strokeWidth="2.5" strokeLinecap="round" /></svg>;
    default:
      return <svg {...common}>{leaf}{stem}</svg>;
  }
}
