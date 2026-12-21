import { useCallback, useEffect, useReducer, useRef } from 'react';
import { api } from '../api.js';
import { validateFile } from '../validateFile.js';

export const MAX_PHOTOS = 10;
export const MIN_PHOTOS = 6;
const POLL_MS = 1500;

/**
 * item: { key, id?, filename, preview?, url?, status: 'uploading'|'processing'|'accepted'|'rejected', reason? }
 * 'uploading'  = bytes in flight (client state)   'processing' = server pipeline running
 */
function reducer(state, a) {
  switch (a.type) {
    case 'hydrate': {
      const known = new Set(state.items.map((i) => i.id).filter(Boolean));
      return { ...state, items: [...state.items, ...a.items.filter((i) => !known.has(i.id)).map((r) => fromServer(r))] };
    }
    case 'add': return { ...state, items: [...state.items, ...a.items] };
    case 'uploaded': // map local keys -> server records
      return { ...state, items: state.items.map((i) => (a.map[i.key] ? { ...i, ...fromServer(a.map[i.key], i) } : i)) };
    case 'server': // poll result
      return { ...state, items: state.items.map((i) => (i.id === a.record.id ? { ...i, ...fromServer(a.record, i) } : i)) };
    case 'fail': // network failure for specific local keys
      return { ...state, items: state.items.map((i) => (a.keys.includes(i.key) ? { ...i, status: 'rejected', reason: a.message } : i)) };
    case 'remove': return { ...state, items: state.items.filter((i) => i.key !== a.key) };
    case 'error': return { ...state, errors: a.errors };
    default: return state;
  }
}

function fromServer(r, prev = {}) {
  return {
    key: prev.key ?? r.id, id: r.id, filename: r.filename, preview: prev.preview,
    url: r.url, status: r.status, reason: r.rejectionReason, code: r.rejectionCode,
  };
}

export function useUploads() {
  const [state, dispatch] = useReducer(reducer, { items: [], errors: [] });
  const itemsRef = useRef(state.items);
  itemsRef.current = state.items;

  // Load whatever is already stored so a page refresh keeps the gallery.
  useEffect(() => { api.list().then((items) => dispatch({ type: 'hydrate', items })).catch((e) => console.error('hydrate failed', e)); }, []);

  // Poll every in-flight (processing) image independently until it reaches a final state.
  useEffect(() => {
    const t = setInterval(() => {
      itemsRef.current.filter((i) => i.status === 'processing' && i.id).forEach((i) =>
        api.get(i.id).then((record) => dispatch({ type: 'server', record })).catch(() => {}));
    }, POLL_MS);
    return () => clearInterval(t);
  }, []);

  const addFiles = useCallback(async (fileList) => {
    const files = [...fileList];
    const errors = [];
    const valid = [];
    let skipped = 0;
    let slots = MAX_PHOTOS - itemsRef.current.filter((i) => i.status !== 'rejected').length;
    for (const f of files) {
      const err = validateFile(f);
      if (err) errors.push(err); // rejected locally, never hits the backend
      else if (slots-- <= 0) skipped += 1;
      else valid.push(f);
    }
    if (skipped > 0) {
      errors.push(
        `${skipped} photo${skipped > 1 ? 's' : ''} skipped — you can upload up to ${MAX_PHOTOS} photos.`,
      );
    }
    dispatch({ type: 'error', errors });
    if (!valid.length) return;

    const local = valid.map((f, n) => ({
      key: `${Date.now()}-${n}-${f.name}`, filename: f.name, status: 'uploading',
      preview: /heic|heif/i.test(f.name) ? undefined : URL.createObjectURL(f), // browsers can't render HEIC
    }));
    dispatch({ type: 'add', items: local });
    try {
      const records = await api.upload(valid); // same order as sent
      const map = {};
      local.forEach((l, i) => { map[l.key] = records[i]; });
      dispatch({ type: 'uploaded', map });
    } catch (e) {
      dispatch({ type: 'fail', keys: local.map((l) => l.key), message: e.message });
    }
  }, []);

  const remove = useCallback(async (item) => {
    dispatch({ type: 'remove', key: item.key });
    if (item.id) await api.remove(item.id).catch(() => {});
  }, []);

  const items = state.items;
  return {
    items,
    errors: state.errors,
    dismissErrors: () => dispatch({ type: 'error', errors: [] }),
    inFlight: items.filter((i) => i.status === 'uploading' || i.status === 'processing'),
    accepted: items.filter((i) => i.status === 'accepted'),
    rejected: items.filter((i) => i.status === 'rejected'),
    addFiles,
    remove,
  };
}
