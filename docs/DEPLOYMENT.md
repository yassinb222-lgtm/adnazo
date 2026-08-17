# Deployment Guide

## Production Deployment

### Docker Deployment

```bash
# Build the image
docker build -t adsmarket .

# Run with docker-compose
docker-compose up -d
```

### Manual Deployment

```bash
# Set production environment
NODE_ENV=production
PORT=3000
JWT_SECRET=change_this_to_a_secure_secret
DB_PATH=/var/data/adsmarket.db
REDIS_URL=redis://localhost:6379
APP_URL=https://adsmarket.com
```

### Nginx Configuration

```nginx
server {
    listen 80;
    server_name adsmarket.com;
    location / {
        proxy_pass http://localhost:3000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
    }
}
```

### SSL Configuration

```bash
# Install certbot
apt install certbot python3-certbot-nginx

# Get SSL certificate
certbot --nginx -d adsmarket.com
```

### CI/CD Pipeline

The project includes GitHub Actions workflow at `.github/workflows/ci-cd.yml` which:
1. Installs dependencies
2. Runs tests
3. Builds Docker image

### Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| NODE_ENV | Production/development | development |
| PORT | Server port | 3000 |
| JWT_SECRET | JWT signing secret | Required |
| DB_PATH | SQLite database path | adsmarket.db |
| REDIS_URL | Redis connection URL | redis://localhost:6379 |
| APP_URL | Application URL | http://localhost:3000 |
