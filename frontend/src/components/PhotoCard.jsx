import { TrashIcon } from './Icons.jsx';

export default function PhotoCard({ item, onRemove, children, overlay }) {
  const loading = item.status === 'uploading' || item.status === 'processing';
  const src = item.url || item.preview; // server (converted) image preferred; local preview while pending
  return (
    <div className="photo-col">
      <div className={`photo ${loading ? 'loading' : ''}`}>
        {src ? <img src={src} alt={item.filename} /> : <div className="ph" title={item.filename}>{item.filename}</div>}
        {!loading || item.id ? <button className="trash" onClick={() => onRemove(item)} aria-label="Delete photo"><TrashIcon /></button> : null}
        {overlay}
      </div>
      {children}
    </div>
  );
}
