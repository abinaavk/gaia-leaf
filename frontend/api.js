import {prepareImage} from './lib/images.js';

// Thin fetch wrapper. All writes carry the CSRF header; errors become ApiError with a friendly message.
export class ApiError extends Error {
  constructor(status, message, code) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

let onUnauthorized = () => {};
export const setUnauthorizedHandler = (fn) => { onUnauthorized = fn; };

async function request(method, path, body, {raw} = {}) {
  const headers = {'X-Request': 'GaiaLeaf'};
  let payload;
  if (body instanceof FormData) payload = body;
  else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  let response;
  try {
    // Reads give up after 20 s on a weak mobile signal so the device copy can be shown instead of a spinner.
    const signal = method === 'GET' && typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(20000) : undefined;
    response = await fetch(path, {method, headers, body: payload, credentials: 'same-origin', signal});
  } catch {
    throw new ApiError(0, "You're offline or the server can't be reached.", 'network');
  }
  if (raw && response.ok) return response;
  let data = null;
  try { data = await response.json(); } catch { /* not JSON */ }
  if (!response.ok) {
    if (response.status === 401 && path !== '/api/login') onUnauthorized();
    throw new ApiError(response.status, data?.message || 'Something went wrong. Please try again.', data?.error);
  }
  return data;
}

const q = (params) => {
  const s = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== '' && v !== false) s.set(k, v === true ? '1' : v);
  const out = s.toString();
  return out ? `?${out}` : '';
};

export const api = {
  health: () => request('GET', '/api/health'),
  me: () => request('GET', '/api/me'),
  login: (password) => request('POST', '/api/login', {password}),
  logout: () => request('POST', '/api/logout', {}),
  settings: () => request('GET', '/api/settings'),
  saveSettings: (patch) => request('PUT', '/api/settings', patch),
  labels: () => request('GET', '/api/labels'),
  createLabel: (name) => request('POST', '/api/labels', {name}),
  renameLabel: (id, name) => request('PATCH', `/api/labels/${id}`, {name}),
  deleteLabel: (id) => request('DELETE', `/api/labels/${id}`),
  async notes(params) {
    // Follow the cursor so every note is available for the grid.
    let all = [];
    let cursor;
    do {
      const page = await request('GET', `/api/notes${q({...params, limit: 200, cursor})}`);
      all = all.concat(page.notes);
      cursor = page.cursor;
    } while (cursor);
    return all;
  },
  createNote: (data) => request('POST', '/api/notes', data),
  getNote: (id) => request('GET', `/api/notes/${id}`),
  patchNote: (id, data) => request('PATCH', `/api/notes/${id}`, data),
  trashNote: (id) => request('DELETE', `/api/notes/${id}`),
  deleteForever: (id) => request('DELETE', `/api/notes/${id}?permanent=1`),
  restoreNote: (id) => request('POST', `/api/notes/${id}/restore`, {}),
  reorder: (data) => request('POST', '/api/notes/reorder', data),
  setLabels: (id, label_ids) => request('PUT', `/api/notes/${id}/labels`, {label_ids}),
  async uploadImage(noteId, file) {
    // Large phone photos are shrunk to the server's 2000 px first: faster uploads, fewer rejected images.
    const ready = await prepareImage(file);
    const form = new FormData();
    form.append('image', ready, ready.name || 'image');
    return request('POST', `/api/notes/${noteId}/images`, form);
  },
  deleteImage: (id) => request('DELETE', `/api/images/${id}`),
  import: (data) => request('POST', '/api/import', data),
};

export const imageUrl = (id, thumb = false) => `/api/images/${id}${thumb ? '/thumb' : ''}`;
