FROM node:20-alpine AS builder
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
ARG REACT_APP_API_URL=/api
ENV REACT_APP_API_URL=$REACT_APP_API_URL
COPY public/ ./public/
COPY src/ ./src/
COPY tailwind.config.js postcss.config.js ./
RUN npm run build
FROM nginx:alpine AS production
RUN apk add --no-cache curl
RUN rm -f /etc/nginx/conf.d/default.conf
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/build /usr/share/nginx/html
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=10s --start-period=10s --retries=3 CMD curl -f http://localhost:3000/nginx-health || exit 1
CMD ["nginx", "-g", "daemon off;"]
