FROM node:22-alpine
WORKDIR /app
COPY package.json ./
COPY backend ./backend
COPY frontend ./frontend
ENV DB_PATH=/data/tounka.db
VOLUME /data
EXPOSE 3000
CMD ["node", "backend/server.js"]
