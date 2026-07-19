FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1
ENV PYTHONUNBUFFERED=1
ENV PIP_DEFAULT_TIMEOUT=300
ENV PIP_RETRIES=10

WORKDIR /app

# Installer les dépendances système nécessaires à Django/PostgreSQL
RUN apt-get update \
    && apt-get install -y --no-install-recommends \
       build-essential \
       libpq-dev \
       gcc \
       python3-dev \
       postgresql-client \
       netcat-openbsd \
       curl \
    && rm -rf /var/lib/apt/lists/*

# Mettre pip à jour
RUN python -m pip install --upgrade pip setuptools wheel

# Copier requirements et installer les dépendances Python
COPY requirements.txt .

RUN pip install --no-cache-dir \
    --default-timeout=300 \
    --retries=10 \
    -r requirements.txt

# Copier tout le code backend
COPY . .

# Rendre l'entrypoint exécutable
RUN chmod +x ./entrypoint.sh

EXPOSE 8000

ENTRYPOINT ["./entrypoint.sh"]