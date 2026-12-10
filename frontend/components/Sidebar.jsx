import {Icon} from '../icons.jsx';
import {useApp} from '../context.js';

export function Sidebar({route, labels, open, expandedByHover, onNavigate}) {
  const app = useApp();
  const link = (name, id, icon, text, href) => {
    const active = route.name === name && (route.id || '') === id;
    return (
      <a key={name + id} href={href} className={`nav-item${active ? ' active' : ''}`} aria-current={active ? 'page' : undefined} onClick={onNavigate} title={text}>
        <Icon name={icon} size={24} /><span>{text}</span>
      </a>
    );
  };
  return (
    <>
      <nav className={`sidebar${open ? ' open' : ''}${expandedByHover ? ' hover' : ''}`} aria-label="Main">
        {link('notes', '', 'note', 'Notes', '#/')}
        {link('reminders', '', 'bell', 'Reminders', '#/reminders')}
        {labels.map((l) => link('label', l.id, 'label', l.name, `#/label/${l.id}`))}
        <button type="button" className="nav-item" onClick={() => { app.editLabels(); onNavigate?.(); }} title="Edit labels"><Icon name="edit" size={24} /><span>Edit labels</span></button>
        {link('archive', '', 'archive', 'Archive', '#/archive')}
        {link('trash', '', 'trash', 'Trash', '#/trash')}
      </nav>
      {open && <div className="scrim" onClick={onNavigate} aria-hidden="true" />}
    </>
  );
}
