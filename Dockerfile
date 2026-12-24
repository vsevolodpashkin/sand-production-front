# syntax=docker/dockerfile:1

# ---------- Сборка ----------
FROM node:22-alpine AS build

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .

# Переменные Vite подставляются на этапе сборки.
ARG VITE_USE_MOCKS=false
ARG VITE_API_BASE_URL=
ARG VITE_DOCS_BASE_URL=
ENV VITE_USE_MOCKS=${VITE_USE_MOCKS} \
    VITE_API_BASE_URL=${VITE_API_BASE_URL} \
    VITE_DOCS_BASE_URL=${VITE_DOCS_BASE_URL}

RUN npm run build

# ---------- Раздача ----------
FROM nginx:1.27-alpine

# Конфигурация с проксированием /api и /actuator на backend.
# Переменная BACKEND_URL подставляется при старте контейнера (envsubst).
COPY nginx/default.conf.template /etc/nginx/templates/default.conf.template
ENV NGINX_ENVSUBST_FILTER=BACKEND_URL \
    BACKEND_URL=http://host.docker.internal:8080

COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 80

HEALTHCHECK --interval=30s --timeout=3s --start-period=10s \
  CMD wget -q -O /dev/null http://127.0.0.1/ || exit 1
