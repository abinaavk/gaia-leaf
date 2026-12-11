// Shrinks large photos in the browser before upload. Phone cameras take 12 to 200 megapixel photos of several MB;
// the server keeps at most 2000 px anyway, so sending a 2000 px JPEG is much faster on mobile data and avoids the
// server's 40 megapixel and 15 MB safety limits. Small files, GIFs (animation) and anything the browser can't decode
// are sent unchanged and validated by the server as before.
export const MAX_EDGE = 2000;
const SMALL = 1.5 * 1024 * 1024;

/** Target size keeping the aspect ratio, or null when no resize is needed. */
export function fitWithin(width, height, max = MAX_EDGE) {
  if (!(width > 0 && height > 0)) return null;
  const scale = Math.min(1, max / Math.max(width, height));
  if (scale === 1) return null;
  return {width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale))};
}

const SERVER_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];

/** What to send for a picked file: {resize, type} or null to send it unchanged. Pure, for tests. */
export function plan(file, width, height) {
  const size = fitWithin(width, height);
  const unsupported = !SERVER_TYPES.includes(file.type); // e.g. HEIC that this browser can decode but the server can't
  if (!size && !unsupported && (file.size <= SMALL || file.type === 'image/png')) return null;
  const target = size || {width, height};
  // Transparent PNGs keep their alpha as WebP (Safari falls back to PNG); photos become high-quality JPEG.
  return {...target, type: file.type === 'image/png' ? 'image/webp' : 'image/jpeg', force: unsupported || !!size};
}

export async function prepareImage(file) {
  try {
    if (!file?.type?.startsWith('image/') || file.type === 'image/gif' || typeof createImageBitmap !== 'function') return file;
    // Applies EXIF orientation, so the photo is upright after re-encoding.
    const bitmap = await createImageBitmap(file, {imageOrientation: 'from-image'});
    const target = plan(file, bitmap.width, bitmap.height);
    if (!target) { bitmap.close?.(); return file; }
    const canvas = typeof OffscreenCanvas === 'function'
      ? new OffscreenCanvas(target.width, target.height)
      : Object.assign(document.createElement('canvas'), {width: target.width, height: target.height});
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bitmap, 0, 0, target.width, target.height);
    bitmap.close?.();
    const blob = canvas.convertToBlob
      ? await canvas.convertToBlob({type: target.type, quality: 0.9})
      : await new Promise((resolve) => canvas.toBlob(resolve, target.type, 0.9));
    if (!blob || (!target.force && blob.size >= file.size)) return file;
    const ext = {'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/png': 'png'}[blob.type] || 'jpg';
    return new File([blob], (file.name || 'image').replace(/\.[^.]*$/, '') + '.' + ext, {type: blob.type, lastModified: file.lastModified});
  } catch {
    return file;
  }
}
