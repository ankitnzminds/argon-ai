import PhotoCard from './PhotoCard.jsx';
import { XCircle, CropIcon } from './Icons.jsx';

const SHORT = {
  TOO_SMALL: 'Photo is too small', INVALID_FORMAT: 'Unsupported file format', TOO_SIMILAR: 'Too similar to another upload',
  BLURRY: 'Blurry face detected', FACE_TOO_SMALL: 'Face is too far away', MULTIPLE_FACES: 'Multiple faces detected',
  NO_FACE: 'No face detected', PROCESSING_ERROR: 'Could not process photo',
};

export default function RejectedPhoto({ item, onRemove, onCrop }) {
  const crop = item.code === 'FACE_TOO_SMALL' && item.url && (
    <button className="crop-btn" onClick={() => onCrop(item)}><CropIcon /> Crop</button>
  );
  return (
    <PhotoCard item={item} onRemove={onRemove} overlay={crop}>
      <div className="reason">
        <span className="reason-label">{SHORT[item.code] || 'Rejected'}</span>
        <div className="tooltip" role="tooltip">
          <div className="tooltip-title"><XCircle color="#ef4444" /> Try again</div>
          <div>{item.reason}</div>
        </div>
      </div>
    </PhotoCard>
  );
}
