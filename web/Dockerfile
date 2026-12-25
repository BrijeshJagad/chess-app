# Stage 1: Build native Linux Stockfish binary + NNUE network
FROM gcc:13 AS stockfish-builder
WORKDIR /build
COPY src/ ./src/
COPY scripts/ ./scripts/
WORKDIR /build/src
RUN make -j$(nproc) build ARCH=x86-64-avx2

# Stage 2: Build Next.js frontend & run single-module Express + Next.js server
FROM node:22-bookworm-slim AS app
WORKDIR /app/web
COPY web/package*.json ./
RUN npm ci
COPY web/ ./
RUN npm run build

COPY --from=stockfish-builder /build/src/stockfish /app/src/stockfish
COPY --from=stockfish-builder /build/src/nn-*.nnue /app/src/

ENV NODE_ENV=production
ENV PORT=3000
ENV STOCKFISH_PATH=/app/src/stockfish
ENV STOCKFISH_NNUE_DIR=/app/src

EXPOSE 3000
CMD ["npm", "start"]
