# Monitoring Manual

## Monitoring Components

### 1. Health Check
`GET /api/health` returns:
```json
{
  "status": "ok",
  "service": "adsmarket",
  "timestamp": "2025-01-01T00:00:00.000Z"
}
```

### 2. Performance Monitoring
- Query response times
- Cache hit rates
- Redis latency
- Slow query tracking

### 3. System Metrics
- CPU usage
- Memory usage
- Disk space
- Network I/O

### 4. Application Logs
- Access logs
- Error logs
- Audit trails
- System logs

## Monitoring Commands

### Check Server Status
```bash
curl http://localhost:3000/api/health
```

### View Logs
```bash
# Real-time logs
tail -f /var/log/adsmarket/app.log

# Error logs
tail -f /var/log/adsmarket/error.log
```

### Database Status
```bash
# Check database size
ls -lh adsmarket.db

# Check WAL size
ls -lh adsmarket.db-wal
```

## Alert Thresholds

| Metric | Warning | Critical |
|--------|---------|----------|
| CPU | > 70% | > 90% |
| Memory | > 80% | > 95% |
| Disk | > 80% | > 95% |
| Response time | > 500ms | > 2s |
| Error rate | > 1% | > 5% |
| Uptime | - | < 99.9% |
