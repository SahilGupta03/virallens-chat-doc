# Express API. Debian "slim" (not Alpine) because the local embedding model
# (onnxruntime) needs glibc.
FROM node:22-slim

WORKDIR /app

# Install dependencies first so Docker can cache this layer
COPY package.json package-lock.json ./
RUN npm ci

COPY tsconfig.json ./
COPY src ./src

# Download the embedding model into the image now, so the container
# does not need to fetch it on first upload
RUN npx tsx -e "require('./src/embeddings').embedPassages(['warm up']).then(() => console.log('embedding model cached'))"

ENV NODE_ENV=production \
    PORT=4000 \
    UPLOAD_DIR=/app/uploads
EXPOSE 4000

HEALTHCHECK --interval=10s --timeout=5s --start-period=30s --retries=5 \
  CMD node -e "fetch('http://localhost:4000/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["npm", "start"]
