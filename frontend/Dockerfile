FROM node:18-alpine AS build

WORKDIR /app

# Copier les fichiers de dépendances
COPY package*.json ./

# Installer les dépendances avec la bonne configuration
RUN npm install --legacy-peer-deps --no-audit --no-fund

# Copier le code source
COPY . .

# Build l'application
RUN npm run build

# Stage de production
FROM node:18-alpine

WORKDIR /app

# Installer serve pour servir l'application
RUN npm install -g serve --silent

# Copier le build depuis l'étape précédente
COPY --from=build /app/build ./build

# Ajouter un utilisateur non-root pour la sécurité
RUN addgroup -g 1001 -S nodejs && \
    adduser -S nodejs -u 1001 && \
    chown -R nodejs:nodejs /app

USER nodejs

EXPOSE 3000

# Santé check pour Docker
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -q -O /dev/null http://localhost:3000 || exit 1

# Commande pour servir l'application
CMD ["serve", "-s", "build", "-l", "3000", "--single"]
