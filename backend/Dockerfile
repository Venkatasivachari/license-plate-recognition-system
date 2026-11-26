FROM node:24-alpine

ENV NODE_ENV=production
WORKDIR /app

COPY backend/package.json backend/package-lock.json ./backend/
RUN npm ci --omit=dev --prefix backend

COPY backend/src ./backend/src

CMD ["node", "backend/src/server.js"]
