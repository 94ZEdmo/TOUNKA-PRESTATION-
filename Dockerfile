FROM node:22-alpine
WORKDIR /app
COPY package.json ./
RUN npm install --omit=dev
COPY server.js ./
COPY db.js ./
COPY donnees.js ./
COPY securite.js ./
COPY frontend ./frontend
ENV DB_PATH=/data/tounka.db
VOLUME /data
EXPOSE 3000
CMD ["node", "server.js"]
