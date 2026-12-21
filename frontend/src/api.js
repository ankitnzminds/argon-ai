// Thin REST client. Errors normalise to Error(message) using the API's { error: { message } } shape.
async function handle(pending) {
  const res = await pending;
  if (res.status === 204) return null;
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body?.error?.message || `Request failed (${res.status})`);
  return body;
}

export const api = {
  upload(files) {
    const fd = new FormData();
    files.forEach((f) => fd.append('files', f));
    return handle(fetch('/api/images', { method: 'POST', body: fd })).then((b) => b.data);
  },
  get: (id) => handle(fetch(`/api/images/${id}`)).then((b) => b.data),
  list: () => handle(fetch('/api/images?pageSize=100')).then((b) => b.data),
  remove: (id) => handle(fetch(`/api/images/${id}`, { method: 'DELETE' })),
};
