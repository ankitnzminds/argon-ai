import { useEffect, useRef, useState } from 'react';
import { useUploads, MAX_PHOTOS, MIN_PHOTOS } from './hooks/useUploads.js';
import Dropzone from './components/Dropzone.jsx';
import PhotoCard from './components/PhotoCard.jsx';
import RejectedPhoto from './components/RejectedPhoto.jsx';
import { CheckCircle, ChevronIcon, FaceScan, FileIcon, BanIcon, FlameLogo, HelpCircle, ChatIcon } from './components/Icons.jsx';

function Section({ title, subtitle, tone, children, defaultOpen = true }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className={`card ${tone}`}>
      <header onClick={() => setOpen(!open)}>
        <div><h3>{title}</h3>{subtitle && <p>{subtitle}</p>}</div>
        <ChevronIcon open={open} />
      </header>
      {open && <div className="grid">{children}</div>}
    </section>
  );
}

export default function App() {
  const { items, errors, dismissErrors, inFlight, accepted, rejected, addFiles, remove } = useUploads();
  const [reqOpen, setReqOpen] = useState(false);
  const [resOpen, setResOpen] = useState(false);
  const [toast, setToast] = useState(false);
  const wasBusy = useRef(false);

  // "Your photos have been successfully uploaded!" toast when a batch finishes processing.
  useEffect(() => {
    const busy = inFlight.length > 0;
    if (wasBusy.current && !busy) { setToast(true); const t = setTimeout(() => setToast(false), 4500); return () => clearTimeout(t); }
    wasBusy.current = busy;
  }, [inFlight.length]);

  // "Crop" (shown on too-far-away photos): center-crop to 55% and re-upload in place of the original.
  // Crop the ORIGINAL full-res upload (kept in-session as a blob URL), not item.url — rejected
  // images are stored only as a 600px thumbnail on the server, which would crop to a blurry mess.
  const crop = async (item) => {
    const img = new Image(); img.crossOrigin = 'anonymous'; img.src = item.preview || item.url;
    await img.decode();
    const w = img.naturalWidth * 0.55, h = img.naturalHeight * 0.55;
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    c.getContext('2d').drawImage(img, (img.naturalWidth - w) / 2, (img.naturalHeight - h) / 2, w, h, 0, 0, w, h);
    const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.95));
    await remove(item);
    addFiles([new File([blob], item.filename.replace(/\.\w+$/, '') + '-cropped.jpg', { type: 'image/jpeg' })]);
  };
  const pct = Math.min(100, (accepted.length / MAX_PHOTOS) * 100);
  const uploadsInFlight = inFlight.length > 0;

  return (
    <div className="page">
      <div className="topbar">
        <div className="logo"><FlameLogo /> Aragon.ai</div>
        <div className="steps"><div className="steps-fill" /></div>
        <button className="close" aria-label="Close">×</button>
      </div>

      <div className="layout">
        <aside className="left">
          <button className="back">← Back</button>
          <div className="left-body">
          <FaceScan />
          <h1>Upload photos</h1>
          <p className="lead">
            Now the fun begins! Select at least <b>{MIN_PHOTOS} of your best photos.</b> Uploading <b>a mix of close-ups, selfies and
            mid-range shots</b> can help the AI better capture your face and body type.
          </p>
          <Dropzone onFiles={addFiles} busy={uploadsInFlight} />
          {uploadsInFlight && (
            <div className="pending">
              <p>It can take up to 1 minute to upload</p>
              <ul>{inFlight.map((p) => (<li key={p.key}><b><FileIcon /></b><span>{p.filename}</span><i className="spin-dark" /></li>))}</ul>
            </div>
          )}
          </div>
          {errors.length > 0 && (
            <div className="errors" role="alert">
              <div className="errors-list">
                {errors.map((e, i) => <p key={i}>{e}</p>)}
              </div>
              <button onClick={dismissErrors}>Dismiss</button>
            </div>
          )}
        </aside>

        <main className="right">
          <div className="counter-head">
            <span className="uh">Uploaded Images</span>
            <span className="min" style={{ left: `${(MIN_PHOTOS / MAX_PHOTOS) * 100}%` }}><HelpCircle /><b>{MIN_PHOTOS}</b><i /></span>
            <span className="count"><b>{accepted.length}</b> <em>of</em> <b>{MAX_PHOTOS}</b></span>
          </div>
          <div className="bar"><div className="bar-fill" style={{ width: `${pct}%` }} /></div>

          {inFlight.length > 0 && (
            <section className="card checking">
              <header><div><h3>Hang tight – we're checking your photos</h3>
              <p>You're almost there! We're just verifying the quality of your uploads to make sure you get the best results.</p></div><ChevronIcon open /></header>
              <div className="grid">{inFlight.map((i) => <PhotoCard key={i.key} item={i} onRemove={remove} />)}</div>
            </section>
          )}

          {accepted.length > 0 && (
            <Section title="Accepted Photos" subtitle="These images passed our scoring test and will all be used to generate your AI photos." tone="good">
              {accepted.map((i) => <PhotoCard key={i.key} item={i} onRemove={remove} />)}
            </Section>
          )}

          {rejected.length > 0 && (
            <Section title="Some Photos Didn’t Meet Our Guidelines"
              subtitle={accepted.length >= MIN_PHOTOS ? `You can move to the next step as you’ve uploaded ${accepted.length} good photos. Replacing these is optional.` : `Please replace these photos — you need at least ${MIN_PHOTOS} good ones.`}
              tone="bad">
              {rejected.map((i) => <RejectedPhoto key={i.key} item={i} onRemove={remove} onCrop={crop} />)}
            </Section>
          )}

          <section className="card req req-green">
            <header onClick={() => setReqOpen(!reqOpen)}>
              <h3><CheckCircle /> Photo Requirements</h3><ChevronIcon open={reqOpen} />
            </header>
            {reqOpen && (
              <ul>
                <li>PNG, JPG or HEIC, at least 200×200px</li>
                <li>One person only — your face clearly visible and not too far away</li>
                <li>In focus, no blur</li>
                <li>No near-duplicate photos</li>
              </ul>
            )}
          </section>
          <section className="card req req-red">
            <header onClick={() => setResOpen(!resOpen)}>
              <h3><BanIcon /> Photo Restrictions</h3><ChevronIcon open={resOpen} />
            </header>
            {resOpen && (
              <ul>
                <li>No group photos or photos with other people</li>
                <li>No blurry or out-of-focus photos</li>
                <li>No photos where your face is far from the camera</li>
                <li>No near-duplicates of photos you've already uploaded</li>
              </ul>
            )}
          </section>
        </main>
      </div>

      {toast && (
        <div className="toast" role="status">
          <CheckCircle /> <span>Your photos have been successfully uploaded!</span>
          <button onClick={() => setToast(false)} aria-label="Dismiss">×</button>
        </div>
      )}
      <button className="chat" aria-label="Support"><ChatIcon /></button>
      <div className="footer"><button className="btn-primary wide" disabled={accepted.length < MIN_PHOTOS}>Continue</button></div>
    </div>
  );
}
