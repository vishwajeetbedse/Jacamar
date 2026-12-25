FROM golang:1.22-alpine AS builder
WORKDIR /src
COPY go.mod go.sum* ./
RUN go mod download || true
COPY . .
RUN CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o /out/jacamar ./cmd/server

FROM gcr.io/distroless/static-debian12:nonroot
COPY --from=builder /out/jacamar /jacamar
ENV PORT=8080 JACAMAR_DB=/data/jacamar.db
EXPOSE 8080
ENTRYPOINT ["/jacamar"]
