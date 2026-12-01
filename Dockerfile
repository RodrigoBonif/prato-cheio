# Imagem da aplicação. Usada pelo CD para publicar uma versão executável
# do Prato Cheio a cada merge na main, e pelo `docker compose up`.
# O banco NÃO fica na imagem: é um PostgreSQL alcançável por DATABASE_URL (ADR 0001).
FROM node:22-alpine

ENV NODE_ENV=production
ENV PORT=3000
# "hoje" (validade) é calculado no fuso do servidor; sem isto o contêiner roda em UTC e,
# das 21h às 23h59 de Brasília, já considera que é o dia seguinte (docs/validacao.md).
ENV TZ=America/Sao_Paulo

WORKDIR /app

# copia só os manifests primeiro: assim o cache do npm ci só quebra
# quando as dependências mudam, não a cada alteração de código
COPY package.json package-lock.json .npmrc ./
RUN npm ci --omit=dev

COPY src ./src
COPY public ./public

# roda como usuário sem privilégios (o usuário `node` já existe na imagem)
RUN chown -R node:node /app
USER node

EXPOSE 3000

# o próprio server.js roda a migração antes de escutar a porta
CMD ["node", "src/server.js"]
