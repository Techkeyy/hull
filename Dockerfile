FROM node:24-slim

WORKDIR /app

# Install deps first for layer caching
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund

# App source (includes committed data/corpus-npm.json)
COPY tsconfig.json ./
COPY src ./src
COPY data ./data

ENV NODE_ENV=production
ENV PORT=8402
EXPOSE 8402

# tsx runs TypeScript directly — no build step
RUN npm i -g tsx@4
CMD ["tsx", "src/server.ts"]
