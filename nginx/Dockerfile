FROM node:26-alpine AS builder

WORKDIR /app

COPY frontend/package*.json ./
# The npm cache lives outside the image and is reused by the next build
RUN --mount=type=cache,target=/root/.npm npm ci

COPY frontend/ .
ARG APP_VERSION=0.1.0
ARG APP_COMMIT=dev
# Vite only: the type check (tsc -b) runs in lint and CI, and would double the build time.
RUN VITE_APP_VERSION=$APP_VERSION VITE_APP_COMMIT=$APP_COMMIT npx vite build

FROM nginx:1.30-alpine

COPY --from=builder /app/dist /usr/share/nginx/html
COPY nginx/snippets/ /etc/nginx/snippets/
COPY nginx/nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 80 443

CMD ["nginx", "-g", "daemon off;"]
