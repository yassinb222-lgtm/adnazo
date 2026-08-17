# Adnazo Production Architecture

## Complete Enterprise Infrastructure System

### Architecture Overview

```
                    ┌─────────────────────────────────────────┐
                    │           Internet / Users              │
                    └──────────────────┬──────────────────────┘
                                       │
                    ┌──────────────────▼──────────────────────┐
                    │         Nginx Reverse Proxy             │
                    │    (SSL, Rate Limiting, Caching)        │
                    └──────────────────┬──────────────────────┘
                                       │
              ┌────────────────────────┼────────────────────────┐
              │                        │                        │
    ┌─────────▼─────────┐   ┌─────────▼─────────┐   ┌─────────▼─────────┐
    │   App Instance 1  │   │   App Instance 2  │   │   App Instance N  │
    │   (Node.js)       │   │   (Node.js)       │   │   (Node.js)       │
    └─────────┬─────────┘   └─────────┬─────────┘   └─────────┬─────────┘
              │                        │                        │
              └────────────────────────┼────────────────────────┘
                                       │
              ┌────────────────────────┼────────────────────────┐
              │                        │                        │
    ┌─────────▼─────────┐   ┌─────────▼─────────┐   ┌─────────▼─────────┐
    │      Redis        │   │     SQLite        │   │     Worker        │
    │  (Cache + Queue)  │   │   (Database)      │   │  (Background)     │
    └───────────────────┘   └───────────────────┘   └───────────────────┘
```

### 1. Docker Infrastructure
- **Dockerfile**: Multi-stage build with production optimizations
- **Non-root user**: Runs as `nodejs` user for security
- **Health checks**: Docker HEALTHCHECK for container monitoring
- **Resource limits**: CPU and memory constraints per container

### 2. Docker Compose
- **Production**: `docker-compose.yml` - Full stack with 2 app replicas
- **Staging**: `docker-compose.staging.yml` - Single replica for testing
- **Services**: app, worker, redis, nginx, prometheus, grafana, loki, promtail, sentry, backup

### 3. Nginx Reverse Proxy
- **Load balancing**: `least_conn` strategy across app instances
- **WebSocket support**: Socket.io proxying with upgrade headers
- **Static caching**: 30-day cache for static assets
- **API caching**: 60-second cache for GET requests
- **Gzip compression**: Optimized for text-based content

### 4. SSL Certificates
- **Let's Encrypt**: Automated certificate issuance via certbot
- **Auto-renewal**: Daily cron job at 3:00 AM
- **TLS 1.2/1.3**: Modern TLS configuration
- **HSTS**: Strict Transport Security enabled
- **OCSP Stapling**: For faster certificate validation

### 5. Redis Cache
- **Cache-aside pattern**: `getOrSet` with fallback
- **TTL management**: Configurable expiration
- **Pattern invalidation**: `delPattern` for related keys
- **Stats tracking**: Hit rate, misses, errors
- **Connection pooling**: Reconnect strategy with backoff

### 6. Queue System
- **BullMQ**: Enterprise job queue on Redis
- **10 queues**: email, sms, notifications, payments, imports, exports, reports, analytics, media, default
- **Retry logic**: Exponential backoff with 3 attempts
- **Job cleanup**: Auto-removal after 24h/7d
- **Rate limiting**: 100 jobs/second per queue

### 7. Background Jobs
- **Email jobs**: Template-based email delivery
- **SMS jobs**: Twilio integration
- **Notification jobs**: Database notification creation
- **Payment jobs**: Process, refund, verify operations
- **Import/Export jobs**: Data migration and extraction
- **Report jobs**: Revenue, users, ads analytics
- **Analytics jobs**: Daily summaries, performance, engagement
- **Media jobs**: Optimize, resize, watermark, convert

### 8. Email Service
- **Nodemailer**: SMTP transport with connection pooling
- **Templates**: HTML email templates with variable substitution
- **Methods**: Welcome, verification, password reset, payment receipt
- **Stats**: Sent/failed tracking

### 9. SMS Service
- **Twilio**: Production SMS provider
- **Mock mode**: Falls back to mock when credentials missing
- **Templates**: Verification codes, password reset
- **Stats**: Sent/failed tracking

### 10. Monitoring System
- **Prometheus**: Metrics collection and alerting
- **Grafana**: Visualization dashboards
- **Alert rules**: Instance down, latency, errors, resources, Redis, queues, disk
- **Metrics**: HTTP requests, durations, errors, queue jobs, process metrics

### 11. Error Tracking
- **Sentry**: Production error tracking
- **Local fallback**: Structured logging when Sentry not configured
- **Context capture**: Request URL, method, IP, user agent
- **User tracking**: Set/clear user context

### 12. Centralized Logs
- **Winston**: Structured JSON logging
- **File rotation**: 10MB max size, 10 files
- **Loki**: Centralized log aggregation
- **Promtail**: Log collection from containers
- **30-day retention**: Configurable retention period

### 13. API Rate Limiting
- **Nginx level**: 30 req/s per IP
- **Auth routes**: 10 req/min stricter limit
- **Upload routes**: 5 req/min
- **Express level**: 100 req/min API, 20 login attempts/15min, 50 uploads/hour

### 14. Security Headers
- **Helmet**: Comprehensive security headers
- **CSP**: Content Security Policy
- **HSTS**: Strict Transport Security
- **X-Frame-Options**: SAMEORIGIN
- **X-Content-Type-Options**: nosniff
- **Referrer-Policy**: strict-origin-when-cross-origin

### 15. Backups System
- **Automated**: Daily encrypted snapshot via in-process node-cron (02:00 UTC) plus optional operator-installed host cron
- **Manual**: Live-admin `POST /api/production/backup`
- **Encryption**: AES-256-GCM (`BACKUP_ENCRYPTION_KEY`)
- **Off-site**: S3-compatible object storage (`BACKUP_S3_*`); local disk is not DR
- **Restore**: Staged restore drill; live replace only with `BACKUP_ALLOW_LIVE_RESTORE`
- **Retention**: 30 days (`BACKUP_RETENTION_DAYS`); newest valid backup is retained

### 16. Disaster Recovery
- **Procedure**: `docs/DISASTER_RECOVERY.md`
- **RPO**: up to 24 hours (daily backups unless extra snapshots are taken)
- **RTO**: tens of minutes after host/secrets are available (restore drill is seconds on a small DB)
- **Not claimed**: multi-region streaming replication

### 17. CI/CD Pipeline
- **GitHub Actions**: Automated test, build, deploy
- **Test matrix**: Node.js 18 and 20
- **Docker build**: Multi-arch with caching
- **Staging deploy**: Automatic on staging branch
- **Production deploy**: Automatic on main branch
- **Rollback**: Automatic on failure

### 18. Staging Environment
- **Isolated**: Separate Docker Compose stack
- **Port 8080**: Separate from production
- **Debug logging**: More verbose for testing
- **3-day backup retention**: Shorter for staging

### 19. Production Environment
- **2+ replicas**: High availability
- **Production env**: `.env.production`
- **Full monitoring**: Prometheus, Grafana, Loki
- **7-day backup retention**: Longer for production

### 20. Production Deployment
- **Zero-downtime**: Rolling updates with `--scale app=2`
- **Health checks**: 30-second wait with 5-second intervals
- **Automatic rollback**: On health check failure
- **Pre-deploy backup**: Automatic safety net

### 21. Auto Scaling Ready
- **CPU-based**: Scale up at 70% CPU, down at 30%
- **Configurable**: Min 2, max 10 replicas
- **Cooldown**: 5 minutes between scaling events
- **Metrics-based**: Uses Prometheus metrics

### 22. High Availability Ready
- **Multi-replica**: 2+ app instances
- **Load balancing**: Nginx least_conn
- **Failover**: Automatic restart on unhealthy
- **Heartbeat**: 10-second health checks
- **Replica verification**: Auto-scale to expected count

### 23. APIs Health Monitoring
- **Health endpoint**: `/api/health`
- **Service checks**: Database, Redis, Queue
- **Resource monitoring**: Memory, CPU, disk
- **Status codes**: 200 healthy, 503 degraded

### 24. Performance Monitoring
- **Request latency**: Histogram buckets
- **Error rates**: 5xx tracking
- **Queue metrics**: Waiting, active, completed, failed
- **Cache metrics**: Hit rate, misses
- **Process metrics**: Memory, CPU, uptime

### 25. Complete Production Architecture
All 25 features are implemented and integrated:

| Feature | Implementation |
|---------|---------------|
| Docker | Multi-stage Dockerfile |
| Docker Compose | Production + Staging |
| Nginx | Reverse proxy + load balancer |
| SSL | Let's Encrypt + auto-renewal |
| Redis | Cache + Queue backend |
| Queue | BullMQ with 10 queues |
| Background Jobs | 10 job handlers |
| Email | Nodemailer + templates |
| SMS | Twilio integration |
| Monitoring | Prometheus + Grafana |
| Error Tracking | Sentry + local fallback |
| Centralized Logs | Winston + Loki + Promtail |
| Rate Limiting | Nginx + Express |
| Security Headers | Helmet + CSP |
| Backups | Automated + manual |
| Disaster Recovery | Restore service |
| CI/CD | GitHub Actions |
| Staging | Separate environment |
| Production | Full stack deployment |
| Deployment | Zero-downtime script |
| Auto Scaling | CPU-based manager |
| High Availability | Multi-replica + failover |
| Health Monitoring | `/api/health` endpoint |
| Performance | Prometheus metrics |
| Architecture | Complete enterprise system |

### Quick Start

```bash
# Production deployment
./scripts/deploy.sh production

# Staging deployment
./scripts/deploy.sh staging

# Setup SSL certificates
./scripts/setup-ssl.sh

# Start full stack
docker-compose up -d

# View monitoring dashboards
# Grafana: http://localhost:3001
# Prometheus: http://localhost:9090
# Sentry: http://localhost:9000