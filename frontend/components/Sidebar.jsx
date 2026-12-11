import {Icon} from '../icons.jsx';
import {useApp} from '../context.js';

/** Navigation. Wide screens: a sidebar that can collapse to a rail. Tablets: a rail. Phones: a slide-out drawer.
 *  The same element serves all three; CSS picks the look from the screen width and the `open` class. */
export function Sidebar({route, labels, open, onNavigate}) {
  const app = useApp();
  const link = (name, id, icon, text, href) => {
    const active = route.name === name && (route.id || '') === id;
    return (
      <a key={name + id} href={href} className={`nav-item${active ? ' active' : ''}`} aria-current={active ? 'page' : undefined} onClick={onNavigate} title={text}>
        <span className="nav-icon"><Icon name={icon} size={22} /></span><span className="nav-label">{text}</span>
      </a>
    );
  };
  return (
    <>
      <nav className={`sidebar${open ? ' open' : ''}`} aria-label="Main">
        <div className="nav-brand" aria-hidden="true">Gaia Leaf</div>
        <div className="nav-group">
          {link('notes', '', 'note', 'Notes', '#/')}
          {link('reminders', '', 'bell', 'Reminders', '#/reminders')}
        </div>
        <p className="nav-heading">Labels</p>
        <div className="nav-group labels">
          {labels.map((l) => link('label', l.id, 'label', l.name, `#/label/${l.id}`))}
          <button type="button" className="nav-item edit-labels" onClick={() => { app.editLabels(); onNavigate?.(); }} title="Edit labels">
            <span className="nav-icon"><Icon name={labels.length ? 'edit' : 'plus'} size={22} /></span>
            <span className="nav-label">{labels.length ? 'Edit labels' : 'New label'}</span>
          </button>
        </div>
        <div className="nav-group">
          {link('archive', '', 'archive', 'Archive', '#/archive')}
          {link('trash', '', 'trash', 'Trash', '#/trash')}
        </div>
      </nav>
      {open && <div className="scrim" onClick={onNavigate} aria-hidden="true" />}
    </>
  );
}
