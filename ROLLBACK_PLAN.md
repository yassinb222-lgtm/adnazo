# Rollback Plan

**Version:** 1.0.0  
**Date:** 2026-08-11

## 1. Overview

This document defines the rollback strategy for Adnazo production deployments. The goal is to minimize downtime and data loss while providing clear procedures for emergency recovery.

## 2. Rollback Triggers

| Trigger | Severity | Action |
|---------|----------|--------|
| Critical bug in new release | Critical | Immediate rollback |
| API contract violation | Critical | Immediate rollback |
| Data corruption | Critical | Restore from backup |
| Performance degradation > 50% | High | Rollback within 15 min |
| Security vulnerability | Critical | Immediate rollback |
| Database migration failure | High | Restore from backup |

## 3. Deployment Rollback

### 3.1 Application Rollback (PM2)
```bash
# 1. Stop current version
pm2 stop adsmarket

# 2. Revert to previous version
cd /var/www/adsmarket
git checkout <previous-release-tag>

# 3. Reinstall dependencies
npm install --legacy-peer-deps

# 4. Restart application
pm2 start adsmarket
pm2 reload adsmarket

# 5. Verify health
curl https://adsmarket.com/healthz
```

### 3.2 Docker Rollback
```bash
# 1. Revert to previous image
docker-compose down
docker-compose up -d --no-deps <previous-image-tag>

# 2. Verify health
curl https://adsmarket.com/healthz
```

## 4. Database Rollback

### 4.1 Schema Rollback
```bash
# 1. Stop application
pm2 stop adsmarket

# 2. Restore database from backup
cp backups/<backup-name>/adsmarket.db adsmarket.db

# 3. Restore uploads
cp -r backups/<backup-name>/uploads/ uploads/

# 4. Start application
pm2 start adsmarket
```

### 4.2 Migration Rollback
```bash
# Run rollback scripts if available
node database-rollback-v1.js
node categories-rollback-v1.js
# ... run all rollback scripts
```

## 5. Emergency Recovery

### 5.1 Immediate Recovery Steps
```bash
# 1. Stop all services
pm2 stop all

# 2. Create emergency backup
cp adsmarket.db adsmarket.db.emergency-$(date +%Y%m%d-%H%M%S)

# 3. Restore latest known-good backup
ls -t backups/ | head -1
cp backups/<latest-backup>/adsmarket.db adsmarket.db

# 4. Start services
pm2 start all

# 5. Verify
curl https://adsmarket.com/healthz
```

### 5.2 Disaster Recovery
```bash
# 1. Provision new server
# 2. Deploy application (see PRODUCTION_DEPLOYMENT_GUIDE.md)
# 3. Restore database from latest backup
# 4. Restore uploads
# 5. Configure environment
# 6. Start application
# 7. Verify all endpoints
```

## 6. Downtime Minimization

| Strategy | Downtime | Description |
|----------|----------|-------------|
| Blue-green deployment | < 1 min | Two environments, switch traffic |
| Rolling deployment | < 30 sec | Gradual instance replacement |
| Canary deployment | < 1 min | Gradual traffic shift |
| Hot standby | < 5 sec | Standby server ready |

## 7. Rollback Checklist

- [ ] Identify rollback trigger
- [ ] Notify stakeholders
- [ ] Create emergency backup
- [ ] Stop application
- [ ] Revert code
- [ ] Restore database (if needed)
- [ ] Restart application
- [ ] Verify health endpoints
- [ ] Verify core APIs
- [ ] Monitor for 15 minutes
- [ ] Document incident

## 8. Post-Rollback Actions

1. **Root Cause Analysis** - Document what went wrong
2. **Fix the issue** - Address the root cause
3. **Test thoroughly** - Run full test suite
4. **Deploy fixed version** - Follow deployment guide
5. **Update documentation** - Record lessons learned

## Conclusion

**✅ Rollback procedures are defined and ready for emergency use.**