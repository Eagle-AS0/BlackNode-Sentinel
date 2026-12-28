FROM node:20-alpine
RUN apk add --no-cache curl
RUN addgroup -g 1001 -S blacknode && adduser -S blacknode -u 1001 -G blacknode
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY src/ ./src/
RUN mkdir -p logs && chown -R blacknode:blacknode /app
USER blacknode
EXPOSE 5004
HEALTHCHECK --interval=30s --timeout=10s --start-period=15s --retries=3 CMD curl -f http://localhost:5004/health || exit 1
CMD ["node", "src/index.js"]
