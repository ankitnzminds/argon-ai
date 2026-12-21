// All configuration comes from environment variables (see ../../.env.example).
const int = (v, d) => (v === undefined || v === '' ? d : parseInt(v, 10));
const float = (v, d) => (v === undefined || v === '' ? d : parseFloat(v));

export const config = {
  port: int(process.env.PORT, 4000),
  databaseUrl: process.env.DATABASE_URL || 'postgres://aragon:aragon@localhost:5432/aragon',
  redisUrl: process.env.REDIS_URL || 'redis://localhost:6379',
  s3: {
    endpoint: process.env.S3_ENDPOINT || undefined, // unset => real AWS S3
    region: process.env.S3_REGION || 'us-east-1',
    accessKeyId: process.env.S3_ACCESS_KEY || 'minioadmin',
    secretAccessKey: process.env.S3_SECRET_KEY || 'minioadmin',
    bucket: process.env.S3_BUCKET || 'aragon-images',
    // MinIO needs path-style URLs; real S3 does not. Derived from endpoint presence.
    forcePathStyle: process.env.S3_FORCE_PATH_STYLE
      ? process.env.S3_FORCE_PATH_STYLE === 'true'
      : Boolean(process.env.S3_ENDPOINT),
  },
  upload: {
    maxFileSizeBytes: int(process.env.MAX_FILE_SIZE_MB, 120) * 1024 * 1024, // matches the UI copy "up to 120MB"
    maxFilesPerRequest: int(process.env.MAX_FILES_PER_REQUEST, 10),
  },
  // Validation thresholds — every one is tunable without a code change.
  validation: {
    minWidth: int(process.env.MIN_WIDTH, 200),
    minHeight: int(process.env.MIN_HEIGHT, 200),
    minFileSizeBytes: int(process.env.MIN_FILE_SIZE_BYTES, 10 * 1024),
    // dHash is 64 bits. Hamming distance <= this => "too similar".
    similarityMaxDistance: int(process.env.SIMILARITY_MAX_DISTANCE, 6),
    // Variance of Laplacian on the face crop (resized to 256px wide). Lower => blurrier.
    blurVarianceThreshold: float(process.env.BLUR_VARIANCE_THRESHOLD, 40),
    // Face bounding box area / image area. Below => "face too far away".
    minFaceAreaRatio: float(process.env.MIN_FACE_AREA_RATIO, 0.03),
    faceMinConfidence: float(process.env.FACE_MIN_CONFIDENCE, 0.5),
    // Policy: images with no detectable face are rejected.
    rejectNoFace: (process.env.REJECT_NO_FACE ?? 'true') === 'true',
  },
};
