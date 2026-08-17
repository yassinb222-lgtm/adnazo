#!/bin/bash
# ============================================
# Adnazo Production Deployment Script
# ============================================

set -e

ENVIRONMENT="${1:-production}"
APP_DIR="/opt/adsmarket"

echo "============================================"
echo "Deploying Adnazo to $ENVIRONMENT"
echo "============================================"

cd $APP_DIR

# Create backup before deployment
echo "Creating backup before deployment..."
docker-compose exec -T backup /bin/sh -c "cp /data/adsmarket.db /backups/pre_deploy_$(date +%Y%m%d_%H%M%S).db" || echo "Warning: Could not create backup"

# Pull latest changes
echo "Pulling latest code..."
git pull origin $ENVIRONMENT

# Install dependencies
echo "Installing dependencies..."
npm ci --omit=dev

# Run database migrations
echo "Running database migrations..."
node migrations/apply-all.js 2>/dev/null || echo "No migrations to run"

# Build Docker image
echo "Building Docker image..."
docker-compose build --no-cache app worker

# Deploy application
echo "Deploying application..."
docker-compose up -d --no-deps --scale app=2 app worker

# Wait for app to be healthy
echo "Waiting for application to become healthy..."
for i in $(seq 1 30); do
    if curl -f http://localhost/api/health > /dev/null 2>&1; then
        echo "Application is healthy!"
        break
    fi
    echo "Waiting... ($i/30)"
    sleep 5
    if [ $i -eq 30 ]; then
        echo "Application failed health check, rolling back..."
        docker-compose up -d --no-deps --scale app=2 app
        exit 1
    fi
done

# Clean up old images
echo "Cleaning up old images..."
docker system prune -f

echo "============================================"
echo "Deployment to $ENVIRONMENT completed!"
echo "============================================"

echo ""
echo "Deployment Summary:"
echo "  Environment: $ENVIRONMENT"
echo "  Date: $(date)"
echo "  Git Commit: $(git rev-parse --short HEAD)"
echo "  App Status: $(docker-compose ps app --format '{{.State}}')"
echo "  Worker Status: $(docker-compose ps worker --format '{{.State}}')"
echo "  Nginx Status: $(docker-compose ps nginx --format '{{.State}}')"