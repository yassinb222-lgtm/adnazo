# Production Deployment Guide

**Version:** 1.0.0  
**Date:** 2026-08-11

## 1. Server Setup

### 1.1 Ubuntu Server Setup
```bash
# Update system
sudo apt update && sudo apt upgrade -y

# Install essential packages
sudo apt install -y build-essential git curl wget

# Create application user
sudo useradd -m -s /bin/bash adsmarket
sudo usermod -aG sudo adsmarket
```

### 1.2 Node.js Installation
```bash
# Install Node.js 20 LTS
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs

# Verify
node --version  # v20.x.x
npm --version   # 10.x.x
```

### 1.3 Nginx Installation
```bash
sudo apt install -y nginx
sudo systemctl enable nginx
sudo systemctl start nginx
```

### 1.4 PM2 Installation
```bash
sudo npm install -g pm2
pm2 --version
```

## 2. Application Deployment

### 2.1 Clone Project
```bash
cd /var/www
sudo git clone https://github.com/your-org/adsmarket.git
sudo chown -R adsmarket:adsmarket adsmarket
cd adsmarket
```

### 2.2 Install Dependencies
```bash
sudo -u adsmarket npm install --legacy-peer-deps
```

### 2.3 Configure Environment
```bash
# Create production environment file
sudo -u adsmarket cp .env.example .env.production

# Edit with production values
sudo -u adsmarket nano .env.production
```

Required variables:
```env
NODE_ENV=production
PORT=3000
JWT_SECRET=<generate-strong-random-string>
ALLOWED_ORIGINS=https://adsmarket.com
DB_PATH=/var/www/adsmarket/adsmarket.db
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your-email@gmail.com
SMTP_PASS=your-app-password
SMTP_FROM="Adnazo <noreply@adnazo.com>"
```

Generate JWT secret:
```bash
node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
```

### 2.4 Run Migrations
```bash
# Run all migrations
cd /var/www/adsmarket
node apply-migration-v1.js
node apply-categories-migration-v1.js
node apply-repair-countries-schema.js
# ... run all apply-*.js scripts
```

### 2.5 Start Application
```bash
# Start with PM2
sudo -u adsmarket pm2 start server.js --name adsmarket
sudo -u adsmarket pm2 start worker.js --name adsmarket-worker

# Save PM2 process list
sudo -u adsmarket pm2 save

# Enable PM2 startup
sudo -u adsmarket pm2 startup
```

## 3. SSL Setup

### 3.1 Install Certbot
```bash
sudo apt install -y certbot python3-certbot-nginx
```

### 3.2 Obtain SSL Certificate
```bash
sudo certbot --nginx -d adsmarket.com -d www.adsmarket.com
```

### 3.3 Auto-Renewal
```bash
# Test renewal
sudo certbot renew --dry-run

# Auto-renewal is configured by default
```

## 4. Nginx Configuration

### 4.1 Copy Nginx Config
```bash
sudo cp nginx/conf.d/adsmarket.conf /etc/nginx/sites-available/adsmarket
sudo ln -s /etc/nginx/sites-available/adsmarket /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl reload nginx
```

## 5. Monitoring Setup

### 5.1 Application Logs
```bash
# PM2 logs
pm2 logs adsmarket

# Application logs
tail -f /var/www/adsmarket/logs/out.log
tail -f /var/www/adsmarket/logs/error.log
```

### 5.2 Health Checks
```bash
# Liveness
curl https://adsmarket.com/healthz

# Readiness
curl https://adsmarket.com/ready

# API health
curl https://adsmarket.com/api/health
```

### 5.3 Alerts
```bash
# Configure alert rules
sudo cp monitoring/alert_rules.yml /etc/prometheus/
sudo systemctl reload prometheus
```

## 6. Backup Setup

### 6.1 Configure Backup Schedule
```bash
# Add cron job for daily backup
crontab -e
# Add: 0 2 * * * cd /var/www/adsmarket && npm run backup
```

### 6.2 Test Backup
```bash
cd /var/www/adsmarket
npm run backup
```

## 7. Post-Deployment Verification

```bash
# 1. Check server is running
pm2 status

# 2. Check health endpoints
curl https://adsmarket.com/healthz
curl https://adsmarket.com/ready

# 3. Check core APIs
curl https://adsmarket.com/api/health
curl https://adsmarket.com/api/countries
curl https://adsmarket.com/api/categories

# 4. Check SSL
curl -I https://adsmarket.com

# 5. Run tests
npm test

# 6. Check audit
npm audit
```

## 8. Troubleshooting

| Issue | Solution |
|-------|----------|
| Server won't start | Check `JWT_SECRET` is set |
| Port 3000 in use | `sudo lsof -i :3000` |
| Nginx 502 | Check PM2 status, restart nginx |
| SSL not working | `sudo certbot renew --force-renewal` |
| Database locked | Stop app, remove `-wal`/`-shm` files |
| Memory issues | Increase PM2 max_memory_restart |

## Conclusion

**✅ Follow this guide to deploy Adnazo to production successfully.**