# Image de l'API : seulement les dépendances de production du back + le code déjà compilé (paquet.sh).
# Rien n'est compilé ici : la VM n'a pas la mémoire pour npm ci complet ni pour le build.
FROM node:24-slim
ENV NODE_ENV=production
WORKDIR /app
COPY package.json package-lock.json ./
COPY back/package.json back/
COPY front/package.json front/
RUN npm ci --omit=dev -w back && npm cache clean --force
COPY back/dist back/dist
COPY back/drizzle back/drizzle
WORKDIR /app/back
USER node
CMD ["node", "--max-old-space-size=128", "dist/index.js"]
