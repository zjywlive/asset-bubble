FROM node:22.23.2-alpine3.23 AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci --ignore-scripts --no-audit --no-fund
COPY index.html vite.config.ts tsconfig.json ./
COPY src ./src
COPY public ./public
RUN npm run build

FROM node:22.23.2-alpine3.23
WORKDIR /app
ENV HOST=0.0.0.0 PORT=8080 NODE_ENV=production
COPY --from=build /app/dist ./dist
COPY src/catalog.json ./src/catalog.json
COPY server/index.mjs server/external.mjs server/context.mjs server/market.mjs server/news.mjs server/calendar.mjs server/scenario.mjs ./server/
USER node
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --start-period=3s CMD node -e "fetch('http://127.0.0.1:8080/api/health').then(r=>process.exit(r.ok?0:1))"
CMD ["node","server/index.mjs"]
