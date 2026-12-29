FROM node:24-alpine AS builder

WORKDIR /app

# Copy frontend package files and build
COPY frontend/package*.json ./frontend/
RUN cd frontend && npm ci
COPY frontend/ ./frontend/
RUN cd frontend && npm run build

# Development stage
FROM node:24-alpine AS dev

WORKDIR /app

# Install root and frontend dependencies once in the image. Source code is bind-mounted by docker-compose.dev.yml.
COPY package*.json ./
RUN npm ci
COPY frontend/package*.json ./frontend/
RUN cd frontend && npm ci

EXPOSE 3000 5173

CMD ["npm", "run", "dev"]

# Production stage
FROM node:24-alpine

WORKDIR /app

# Copy production dependencies
COPY package*.json ./
RUN npm ci --omit=dev

# Copy backend and built frontend
COPY server.js ./
COPY server ./server
COPY --from=builder /app/frontend/dist ./public

# Setup permissions
RUN chown -R node:node /app

USER node

EXPOSE 3000

ENV NODE_ENV=production
ENV PORT=3000
# Pass secrets at run time: JWT_SECRET, USERS, GEMINI_API_KEY (see .env.example).

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s CMD wget -qO /dev/null "http://127.0.0.1:${PORT}/health" || exit 1

CMD ["node", "server.js"]
