CREATE TABLE notes (
 id TEXT PRIMARY KEY, type TEXT NOT NULL DEFAULT 'text' CHECK(type IN ('text','checklist')),
 title TEXT NOT NULL DEFAULT '', body TEXT NOT NULL DEFAULT '', color TEXT NOT NULL DEFAULT 'default',
 pinned INTEGER NOT NULL DEFAULT 0, archived INTEGER NOT NULL DEFAULT 0, trashed_at TEXT,
 position REAL NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
 reminder_at TEXT, reminder_repeat TEXT, reminder_done INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX notes_order ON notes(trashed_at,archived,pinned,position);
CREATE TABLE checklist_items (id TEXT PRIMARY KEY,note_id TEXT NOT NULL REFERENCES notes(id) ON DELETE CASCADE,text TEXT NOT NULL DEFAULT '',checked INTEGER NOT NULL DEFAULT 0,position REAL NOT NULL,indent INTEGER NOT NULL DEFAULT 0 CHECK(indent IN (0,1)));
CREATE INDEX item_order ON checklist_items(note_id,position);
CREATE TABLE labels (id TEXT PRIMARY KEY,name TEXT NOT NULL COLLATE NOCASE UNIQUE,created_at TEXT NOT NULL);
CREATE TABLE note_labels (note_id TEXT REFERENCES notes(id) ON DELETE CASCADE,label_id TEXT REFERENCES labels(id) ON DELETE CASCADE,PRIMARY KEY(note_id,label_id));
CREATE TABLE attachments (id TEXT PRIMARY KEY,note_id TEXT NOT NULL REFERENCES notes(id) ON DELETE CASCADE,filename TEXT NOT NULL,mime TEXT NOT NULL,width INTEGER NOT NULL,height INTEGER NOT NULL,size INTEGER NOT NULL,created_at TEXT NOT NULL);
CREATE TABLE settings (key TEXT PRIMARY KEY,value TEXT NOT NULL);
CREATE TABLE credentials (id INTEGER PRIMARY KEY CHECK(id=1),password_hash TEXT NOT NULL,session_version TEXT NOT NULL);
CREATE TABLE login_attempts (ip TEXT NOT NULL,at REAL NOT NULL);
CREATE INDEX login_window ON login_attempts(ip,at);
CREATE VIRTUAL TABLE search USING fts5(note_id UNINDEXED,title,body,items,tokenize='unicode61 remove_diacritics 2');
CREATE TRIGGER note_insert AFTER INSERT ON notes BEGIN
 INSERT INTO search(note_id,title,body,items) VALUES(new.id,new.title,new.body,'');
END;
CREATE TRIGGER note_update AFTER UPDATE OF title,body ON notes BEGIN
 UPDATE search SET title=new.title,body=new.body WHERE note_id=new.id;
END;
CREATE TRIGGER note_delete AFTER DELETE ON notes BEGIN DELETE FROM search WHERE note_id=old.id; END;
CREATE TRIGGER item_insert AFTER INSERT ON checklist_items BEGIN
 UPDATE search SET items=(SELECT coalesce(group_concat(text,' '),'') FROM checklist_items WHERE note_id=new.note_id) WHERE note_id=new.note_id;
END;
CREATE TRIGGER item_update AFTER UPDATE ON checklist_items BEGIN
 UPDATE search SET items=(SELECT coalesce(group_concat(text,' '),'') FROM checklist_items WHERE note_id=new.note_id) WHERE note_id=new.note_id;
END;
CREATE TRIGGER item_delete AFTER DELETE ON checklist_items BEGIN
 UPDATE search SET items=(SELECT coalesce(group_concat(text,' '),'') FROM checklist_items WHERE note_id=old.note_id) WHERE note_id=old.note_id;
END;
