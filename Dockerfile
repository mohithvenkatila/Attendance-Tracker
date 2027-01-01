FROM node:24-slim

WORKDIR /app

COPY package.json ./
COPY client/package.json client/package-lock.json* ./client/
RUN npm --prefix client ci || npm --prefix client install

COPY . .
RUN npm run build

ENV NODE_ENV=production
ENV PORT=3001
ENV HOST=0.0.0.0
ENV DATA_DIR=/app/data

EXPOSE 3001

CMD ["node", "server/index.js"]
