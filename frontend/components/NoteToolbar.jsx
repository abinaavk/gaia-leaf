import {useState} from 'react';
import {Icon} from '../icons.jsx';
import {useApp} from '../context.js';
import {PopButton} from './Popover.jsx';
import {FilePicker, LabelPicker, Menu, Palette, ReminderPicker} from './popups.jsx';

/** The row of note actions, shared by the grid card, the take-a-note bar and the editor modal. */
function MoreMenu({close, note, onLabels, onTrash, menuItems}) {
  const {labels, createLabel} = useApp();
  const [view, setView] = useState('menu');
  const selected = note.labels.map((l) => l.id);
  if (view === 'labels') {
    return (
      <LabelPicker labels={labels} selected={selected}
        onToggle={(id) => onLabels(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id])}
        onCreate={async (name) => { const l = await createLabel(name); if (l) onLabels([...selected, l.id]); }} />
    );
  }
  return (
    <Menu onClose={close} items={[
      onLabels && {label: 'Add label', icon: 'label', keepOpen: true, onClick: () => setView('labels')},
      ...menuItems,
      onTrash && {label: 'Delete note', icon: 'trash', onClick: onTrash},
    ]} />
  );
}

export function NoteToolbar({note, onColor, onReminder, onLabels, onArchive, onTrash, onFiles, undo, menuItems = [], children}) {
  const archived = note.archived;
  return (
    <div className="note-toolbar" role="toolbar" aria-label="Note actions">
      {onReminder && (
        <PopButton icon={<Icon name="bell" size={20} />} label="Remind me" popClass="wide">
          {(close) => <ReminderPicker note={note} onSet={onReminder} onClear={() => onReminder(null, null)} onClose={close} />}
        </PopButton>
      )}
      {onColor && (
        <PopButton icon={<Icon name="palette" size={20} />} label="Background options">
          {(close) => <Palette value={note.color} onPick={(c) => { onColor(c); close(); }} />}
        </PopButton>
      )}
      {onFiles && <FilePicker onFiles={onFiles}><Icon name="image" size={20} /></FilePicker>}
      {onArchive && (
        <button type="button" className="icon-btn" aria-label={archived ? 'Unarchive' : 'Archive'} title={archived ? 'Unarchive' : 'Archive'} onClick={onArchive}>
          <Icon name={archived ? 'unarchive' : 'archive'} size={20} />
        </button>
      )}
      <PopButton icon={<Icon name="more" size={20} />} label="More" popClass="menu-pop">
        {(close) => <MoreMenu close={close} note={note} onLabels={onLabels} onTrash={onTrash} menuItems={menuItems} />}
      </PopButton>
      {undo && (
        <>
          <button type="button" className="icon-btn" aria-label="Undo" title="Undo (Ctrl+Z)" disabled={!undo.canUndo} onClick={undo.undo}><Icon name="undo" size={20} /></button>
          <button type="button" className="icon-btn" aria-label="Redo" title="Redo (Ctrl+Shift+Z)" disabled={!undo.canRedo} onClick={undo.redo}><Icon name="redo" size={20} /></button>
        </>
      )}
      {children}
    </div>
  );
}
