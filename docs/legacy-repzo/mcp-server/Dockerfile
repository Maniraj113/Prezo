FROM node:20-alpine
WORKDIR /app
COPY package.json ./
RUN npm install --only=production
COPY index.js ./
COPY ceo_ai_assistant.html ./
EXPOSE 8080
CMD ["node", "index.js"]
