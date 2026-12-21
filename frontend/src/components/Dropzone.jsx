import { useRef, useState } from 'react';
import { UploadIcon } from './Icons.jsx';

export default function Dropzone({ onFiles, busy }) {
  const input = useRef(null);
  const [over, setOver] = useState(false);
  return (
    <div
      className={`dropzone ${over ? 'over' : ''}`}
      onClick={() => !busy && input.current.click()}
      onDragOver={(e) => { e.preventDefault(); setOver(true); }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); onFiles(e.dataTransfer.files); }}
    >
      <input ref={input} type="file" multiple accept=".png,.jpg,.jpeg,.heic,.heif,image/png,image/jpeg,image/heic" hidden
        onChange={(e) => { onFiles(e.target.files); e.target.value = ''; }} />
      <button type="button" className="btn-primary" disabled={busy}>
        {busy ? (<><span className="spinner" /> Uploading...</>) : (<><UploadIcon /> Upload files</>)}
      </button>
      <p className="dz-title">Click to upload or drag and drop</p>
      <p className="dz-sub">PNG, JPG, HEIC up to 120MB</p>
    </div>
  );
}
