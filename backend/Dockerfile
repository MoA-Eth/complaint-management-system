# Stage 1: build
FROM node:26-alpine AS builder
WORKDIR /app
RUN apk add --no-cache openssl

COPY package*.json prisma.config.ts ./
COPY prisma ./prisma/
RUN npm ci

COPY tsconfig*.json nest-cli.json ./
COPY src ./src/
RUN npm run build

# Stage 2: runtime
FROM node:26-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production \
    PORT=5010
RUN apk add --no-cache openssl

COPY package*.json prisma.config.ts ./
COPY prisma ./prisma/
# prisma and dotenv are production dependencies: the entrypoint runs "prisma migrate deploy"
RUN npm ci --omit=dev --ignore-scripts && npx prisma generate

COPY --from=builder /app/dist ./dist
COPY docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh
RUN chmod +x /usr/local/bin/docker-entrypoint.sh && mkdir -p uploads && chown -R node:node /app

ARG APP_VERSION=0.1.0
ARG APP_COMMIT=dev
ENV APP_VERSION=$APP_VERSION \
    APP_COMMIT=$APP_COMMIT

USER node
EXPOSE 5010

HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 5010) + '/api/health').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

ENTRYPOINT ["docker-entrypoint.sh"]
CMD ["node", "dist/main.js"]
