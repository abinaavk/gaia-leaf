"""Authenticated images. Decode real formats, orient, resize and re-encode without metadata."""
import io
import warnings
from pathlib import Path
from flask import Blueprint, current_app, jsonify, request, send_file
from PIL import Image, ImageOps, UnidentifiedImageError
from core import Invalid, find_note, get_db, now, uid
bp=Blueprint('media',__name__)
MAX_IMAGE=15*1024*1024
Image.MAX_IMAGE_PIXELS=40_000_000

def process_image(raw):
    if len(raw)>MAX_IMAGE:
        raise Invalid('Each image must be at most 15 MB.',413)
    try:
        with warnings.catch_warnings():
            warnings.simplefilter('error',Image.DecompressionBombWarning)
            image=Image.open(io.BytesIO(raw))
            if image.format not in ('PNG','JPEG','WEBP','GIF'):
                raise Invalid('Choose a PNG, JPEG, WebP or GIF image.')
            image.seek(0)
            image.load()
            image=ImageOps.exif_transpose(image).convert('RGBA')
            image.thumbnail((2000,2000),Image.Resampling.LANCZOS)
            # New pixels, no EXIF/ICC/text chunks copied from the input.
            clean=Image.new('RGBA',image.size)
            clean.paste(image)
            main=io.BytesIO(); clean.save(main,format='WEBP',quality=88,method=4)
            thumb=clean.copy(); thumb.thumbnail((480,480),Image.Resampling.LANCZOS)
            small=io.BytesIO(); thumb.save(small,format='WEBP',quality=80)
            return main.getvalue(),small.getvalue(),clean.width,clean.height
    except (UnidentifiedImageError,OSError,ValueError,Image.DecompressionBombError,Image.DecompressionBombWarning):
        raise Invalid('This file is not a supported, safe image.')

def store_image(note_id,raw):
    db=get_db()
    if db.execute('SELECT count(*) FROM attachments WHERE note_id=?',(note_id,)).fetchone()[0]>=10:
        raise Invalid('Each note can contain up to 10 images.')
    main,thumb,width,height=process_image(raw)
    image_id=uid(); filename=image_id+'.webp'; path=Path(current_app.config['DATA_PATH'])/'images'
    try:
        (path/filename).write_bytes(main)
        (path/('thumb-'+filename)).write_bytes(thumb)
        db.execute('INSERT INTO attachments VALUES(?,?,?,?,?,?,?,?)',(image_id,note_id,filename,'image/webp',width,height,len(main),now()))
    except Exception:
        (path/filename).unlink(missing_ok=True)
        (path/('thumb-'+filename)).unlink(missing_ok=True)
        raise
    return image_id

@bp.post('/api/notes/<note_id>/images')
def upload(note_id):
    find_note(note_id)
    if 'image' not in request.files:
        raise Invalid('Choose an image file.')
    raw=request.files['image'].stream.read(MAX_IMAGE+1)
    db=get_db()
    with db:
        image_id=store_image(note_id,raw)
        db.execute('UPDATE notes SET updated_at=? WHERE id=?',(now(),note_id))
    return jsonify(dict(db.execute('SELECT * FROM attachments WHERE id=?',(image_id,)).fetchone())),201

@bp.get('/api/images/<image_id>')
@bp.get('/api/images/<image_id>/thumb')
def image(image_id):
    row=get_db().execute('SELECT filename FROM attachments WHERE id=?',(image_id,)).fetchone()
    if row is None:
        raise Invalid('Image not found.',404)
    filename=('thumb-' if request.path.endswith('/thumb') else '')+row['filename']
    path=Path(current_app.config['DATA_PATH'])/'images'/filename
    if not path.is_file():
        raise Invalid('Image file is missing. Restore it from a backup.',404)
    return send_file(path,mimetype='image/webp',conditional=False,max_age=0)

@bp.delete('/api/images/<image_id>')
def delete_image(image_id):
    db=get_db()
    with db:
        row=db.execute('SELECT note_id FROM attachments WHERE id=?',(image_id,)).fetchone()
        if not row:
            raise Invalid('Image not found.',404)
        db.execute('DELETE FROM attachments WHERE id=?',(image_id,))
        db.execute('UPDATE notes SET updated_at=? WHERE id=?',(now(),row['note_id']))
    # Hourly orphan cleanup handles physical deletion; no arbitrary user path accepted.
    return jsonify(ok=True)
