#!/bin/bash
# ============================================
# Adnazo SSL Certificate Setup
# Uses Let's Encrypt with certbot
# ============================================

set -e

DOMAIN="${DOMAIN:-adnazo.com}"
EMAIL="${SSL_EMAIL:-admin@adnazo.com}"
STAGING="${STAGING:-false}"

echo "============================================"
echo "Setting up SSL certificates for $DOMAIN"
echo "============================================"

# Create SSL directory
mkdir -p nginx/ssl

# Install certbot if not present
if ! command -v certbot &> /dev/null; then
    echo "Installing certbot..."
    apt-get update
    apt-get install -y certbot
fi

# Stop nginx temporarily for certificate issuance
echo "Stopping nginx for certificate issuance..."
docker compose -f docker-compose.production.yml stop nginx

# Issue certificate
CERTBOT_ARGS="certonly --standalone -d $DOMAIN -d www.$DOMAIN --email $EMAIL --agree-tos --no-eff-email"

if [ "$STAGING" = "true" ]; then
    echo "Using staging environment..."
    CERTBOT_ARGS="$CERTBOT_ARGS --staging"
fi

echo "Issuing certificate..."
certbot $CERTBOT_ARGS

# Copy certificates to nginx SSL directory
echo "Copying certificates..."
cp /etc/letsencrypt/live/$DOMAIN/fullchain.pem nginx/ssl/fullchain.pem
cp /etc/letsencrypt/live/$DOMAIN/privkey.pem nginx/ssl/privkey.pem
cp /etc/letsencrypt/live/$DOMAIN/chain.pem nginx/ssl/chain.pem

# Set proper permissions
chmod 644 nginx/ssl/fullchain.pem
chmod 600 nginx/ssl/privkey.pem

# Restart nginx
echo "Restarting nginx..."
docker compose -f docker-compose.production.yml up -d nginx

echo "============================================"
echo "SSL certificates installed successfully!"
echo "============================================"

# Setup auto-renewal cron job
echo "Setting up auto-renewal cron job..."
(crontab -l 2>/dev/null; echo "0 3 * * * certbot renew --quiet --deploy-hook 'cd $(pwd) && docker compose -f docker-compose.production.yml restart nginx'") | crontab -

echo "Auto-renewal configured for 3:00 AM daily"
echo "Done!"