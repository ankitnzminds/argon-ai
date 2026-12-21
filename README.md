# Aragon.ai — Photo Upload & Validation

React + Express + Postgres + Redis/BullMQ + MinIO (S3-compatible). The UI recreates the Aragon "Upload photos" step
(accepted vs. "Some Photos Didn't Meet Our Guidelines" with hover reasons). Original spec: [PROMPT.txt](PROMPT.txt).

## Run

```bash
docker compose up --build
```

| What | URL |
|---|---|
| Frontend | http://localhost:3000 |
| API | http://localhost:4000/api/images |
| MinIO console | http://localhost:9001 (`minioadmin` / `minioadmin`) |

Migrations run automatically when the `backend` container starts (`node src/db/migrate.js`); the MinIO bucket is created on startup by
`storageService.init()`. There is no seed data. Local dev without Docker: start postgres/redis/minio, copy `.env.example` to `.env`
(export it), then `cd backend && npm i && npm run migrate && npm start` and `npm run worker` in a second shell; `cd frontend && npm i && npm run dev`.

## API
| Method | Route | Notes |
|---|---|---|
| POST | `/api/images` | multipart field `files` (≤10 files, ≤120MB each). **202** with records in `processing`. |
| GET | `/api/images?status=&page=&pageSize=` | paginated list + `meta.total` |
| GET | `/api/images/:id` | poll for status |
| GET | `/api/images/:id/file` | streams the stored (converted) image from S3/MinIO |
| DELETE | `/api/images/:id` | 204; removes row + object |

Errors always look like `{ "error": { "code", "message", "details?" } }` (400 validation, 404, 413 too large, 500).

## Architecture
```
browser ──POST──► Express (multer) ──raw bytes──► MinIO  incoming/<uuid>
                     │  insert row(status=processing), enqueue job, return 202
                     ▼
                  Redis/BullMQ ──► worker (separate container) ──► pipeline ──► Postgres + MinIO accepted/<uuid>.jpg|png
browser ◄──poll GET /api/images/:id every 1.5s──────────────────────────────────────┘
```
Layers: `routes/` → `services/` → `db/imageRepository` (Knex) ; `validators/` (pure checks + image analysis + face detector) ;
`storage/storageService` ; `queue/` + `worker.js`.

### Pipeline order (cheap → expensive)
1. Magic-byte sniff (JPEG/PNG/HEIC) — extension & client MIME ignored → `INVALID_FORMAT`
2. File size minimum → `TOO_SMALL`
3. HEIC → JPEG (`heic-convert`, libheif WASM) — prebuilt `sharp` has no HEVC decoder; EXIF orientation baked in
4. Dimensions minimum → `TOO_SMALL`
5. dHash computed
6. Face detection (SSD MobileNet v1): none → `NO_FACE`, >1 → `MULTIPLE_FACES`, small box → `FACE_TOO_SMALL`
7. Blur: Laplacian variance **on the face crop** → `BLURRY`
8. Similarity vs. accepted hashes (Hamming distance in Postgres via `bit_count`, under an advisory lock so concurrent near-duplicates can't both pass) → `TOO_SIMILAR`
9. Accept: upload to `accepted/<id>.ext`, store hash/checksum/dimensions/mime, status `accepted`.

Rejected images keep a 600px JPEG thumbnail (`rejected/<id>.jpg`) so the UI can show them; raw uploads are always deleted after processing.
Each check's outcome is recorded in `image_checks` (normalized audit trail). A job that errors is retried once; after that the image is marked
`rejected / PROCESSING_ERROR`, and a reaper fails rows stuck in `processing` for 10+ minutes — nothing hangs forever.

### Thresholds (env-configurable)
| Rule | Default | Why |
|---|---|---|
| Min dimensions | 200×200 | too little detail for face models below this |
| Min file size | 10KB | catches thumbnails/icons |
| Similarity | dHash Hamming ≤ 6 of 64 | near-duplicates/re-crops; unrelated photos are typically >20 |
| Blur | Laplacian variance < 40 on face crop resized to 256px | needs tuning per camera set; run the test suite with your own images |
| Face too small | face box < 3% of image area | ~ "too far from camera" |
| No face | **rejected** (`REJECT_NO_FACE=true`) | this is a face-photo validator |

### Choices
* **Knex** (ORM/query builder): small, SQL-transparent (needed for `bit_count` similarity query), JS migrations, no codegen/engine binaries in Docker.
* **BullMQ + Redis**: retries, concurrency, durable jobs; worker is a separate process so heavy image work never blocks HTTP.
* **Storage abstraction**: only `storageService` imports the AWS SDK. For real S3, set `S3_ENDPOINT=` (empty), real keys/bucket/region — no code change (path-style is auto-disabled).
* **Images served through the API** (`/file`) rather than presigned MinIO URLs, so the browser never needs to reach the MinIO host (works unchanged on real S3).
* **Face detection**: `@vladmandic/face-api` on the tfjs WASM backend, SSD MobileNet v1 (pure npm, no Python sidecar). SSD is used instead of the faster TinyFaceDetector because Tiny reliably under-counts — it misses the second person in a two-face photo and side-profile faces, which would let `MULTIPLE_FACES` slip through; SSD detects every face in the test set and the extra cost is harmless in the background worker. A blurry face that cannot be detected is reported as BLURRY (whole-image Laplacian check), not "no face".

## Tests
`cd backend && npm test` — unit tests for sniffing, size/dimension thresholds, Hamming/similarity, face rules, blur, filename sanitising.

## Known limitations / with more time
* Thresholds (blur 40, face 3%) were tuned on a handful of generated test photos — recalibrate on real data.
* Integration tests (API + worker against testcontainers) and fixture images for each rejection reason.
* Polling instead of SSE/WebSocket; no auth/multi-user scoping (all images are global, so "similar" compares against everyone's accepted images — add a `user_id`/`photo_set_id` column).
* Uploads are buffered in memory by multer (≤10×120MB); stream straight to S3 for production.
* The two wizard buttons (Back/Continue/×) are visual only.
