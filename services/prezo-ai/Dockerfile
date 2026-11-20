# Prezo AI service: standalone, stateless. Build context: services/prezo-ai
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json tsconfig*.json .npmrc* ./
COPY src ./src
RUN npm install --legacy-peer-deps
RUN npm run build

FROM node:22-alpine AS run
WORKDIR /app
ENV NODE_ENV=production
COPY package.json .npmrc* ./
RUN npm install --omit=dev --legacy-peer-deps
COPY --from=build /app/dist ./dist
USER node
EXPOSE 8080
CMD ["node", "dist/server.js"]
