#!/bin/bash

# Couleurs pour les messages
RED='\033[0;31m'
GREEN='\033[0;32m'
BLUE='\033[0;34m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

echo -e "${BLUE}═══════════════════════════════════════════════════════════════${NC}"
echo -e "${GREEN}🚀 Installation des dépendances pour RundiCheck Frontend${NC}"
echo -e "${BLUE}═══════════════════════════════════════════════════════════════${NC}"

# Vérifier Node.js
if ! command -v node &> /dev/null; then
    echo -e "${RED}❌ Node.js n'est pas installé. Veuillez installer Node.js v18 ou supérieur.${NC}"
    exit 1
fi

echo -e "${GREEN}✅ Node.js version: $(node --version)${NC}"

# Supprimer les anciens fichiers
echo -e "${YELLOW}📦 Nettoyage des anciennes dépendances...${NC}"
rm -rf node_modules package-lock.json

# Installer les dépendances de base
echo -e "${BLUE}📦 Installation des dépendances principales...${NC}"
npm install react@^18.2.0 react-dom@^18.2.0 react-scripts@5.0.1 --save --legacy-peer-deps

# Installer les routeurs
echo -e "${BLUE}🔄 Installation de React Router...${NC}"
npm install react-router-dom@^6.20.0 --save --legacy-peer-deps

# Installer les appels API
echo -e "${BLUE}🌐 Installation d'Axios...${NC}"
npm install axios@^1.6.2 --save --legacy-peer-deps

# Installer les animations
echo -e "${BLUE}✨ Installation de Framer Motion...${NC}"
npm install framer-motion@^10.16.16 --save --legacy-peer-deps

# Installer les icônes
echo -e "${BLUE}🎨 Installation de Lucide React...${NC}"
npm install lucide-react@^0.292.0 --save --legacy-peer-deps

# Installer Tailwind CSS
echo -e "${BLUE}🎨 Installation de Tailwind CSS...${NC}"
npm install tailwindcss@^3.3.6 autoprefixer@^10.4.16 postcss@^8.4.32 --save --legacy-peer-deps

# Installer les types TypeScript
echo -e "${BLUE}📘 Installation des types TypeScript...${NC}"
npm install -D @types/react@^18.2.45 @types/react-dom@^18.2.17 @types/node@^20.10.4 typescript@^5.3.3 --legacy-peer-deps

# Installer les outils de développement
echo -e "${BLUE}🔧 Installation des outils de développement...${NC}"
npm install -D @typescript-eslint/eslint-plugin@^6.13.2 @typescript-eslint/parser@^6.13.2 eslint@^8.55.0 eslint-plugin-react@^7.33.2 eslint-plugin-react-hooks@^4.6.0 prettier@^3.1.0 --legacy-peer-deps

# Initialiser Tailwind CSS
echo -e "${BLUE}⚙️ Initialisation de Tailwind CSS...${NC}"
npx tailwindcss init -p

# Créer le dossier styles s'il n'existe pas
mkdir -p src/styles

# Créer le fichier index.css s'il n'existe pas
if [ ! -f src/styles/index.css ]; then
    echo -e "${BLUE}📝 Création du fichier src/styles/index.css...${NC}"
    cat > src/styles/index.css << 'EOF'
@tailwind base;
@tailwind components;
@tailwind utilities;

@import url('https://fonts.googleapis.com/css2?family=Inter:wght@100;200;300;400;500;600;700;800;900&display=swap');

@layer base {
  * {
    @apply m-0 p-0 box-border;
  }

  body {
    @apply font-sans text-slate-900 bg-slate-50 antialiased;
    font-family: 'Inter', system-ui, -apple-system, sans-serif;
  }
}
EOF
fi

echo -e "${GREEN}═══════════════════════════════════════════════════════════════${NC}"
echo -e "${GREEN}✅ Installation terminée avec succès !${NC}"
echo -e "${GREEN}═══════════════════════════════════════════════════════════════${NC}"
echo ""
echo -e "${YELLOW}📝 Commandes disponibles :${NC}"
echo -e "  ${GREEN}npm start${NC}      - Démarrer le serveur de développement"
echo -e "  ${GREEN}npm run build${NC}  - Builder l'application pour la production"
echo -e "  ${GREEN}npm run lint${NC}   - Vérifier le code avec ESLint"
echo -e "  ${GREEN}npm run format${NC} - Formater le code avec Prettier"
echo ""
echo -e "${BLUE}🚀 Pour démarrer l'application :${NC}"
echo -e "  ${YELLOW}npm start${NC}"
echo ""