# Official MinIO container images / binaries are no longer published (Docker Hub, quay.io and dl.min.io all
# refuse pulls), so we compile the same open-source server from its GitHub source. Pin a release tag.
FROM golang:1.24-alpine AS build
RUN apk add --no-cache git
ARG MINIO_TAG=RELEASE.2025-04-22T22-12-26Z
RUN CGO_ENABLED=0 GOBIN=/out go install -ldflags "-s -w" github.com/minio/minio@${MINIO_TAG}

FROM alpine:3.20
COPY --from=build /out/minio /usr/bin/minio
EXPOSE 9000 9001
ENTRYPOINT ["minio"]
