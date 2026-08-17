# Troubleshooting Guide

## Common Issues

### 1. Server Won't Start

**Error**: `EADDRINUSE: address already in use`
**Solution**: Port 3000 is already in use. Change the port in `.env`.

```bash
# Find process using port
netstat -ano | findstr :3000

# On Linux
lsof -i :3000
```

### 2. Database Connection Failed

**Error**: `SQLITE_CANTOPEN: unable to open database file`
**Solution**: Check database file permissions and path.

```bash
# Check file exists
ls -la adsmarket.db

# Ensure writable
chmod 644 adsmarket.db
```

### 3. Authentication Failed

**Error**: `Unauthorized` or `Invalid token`
**Solution**: 
- Check JWT_SECRET is consistent
- Token may be expired (7 days)
- Verify token in Authorization header

### 4. Rate Limit Exceeded

**Error**: `Too many requests`
**Solution**: 100 requests per 15 minutes exceeded. Wait and retry.

### 5. Redis Connection Failed

**Error**: `Redis connection refused`
**Solution**: Ensure Redis is running.

```bash
# Start Redis
redis-server

# Check connection
redis-cli ping
```

### 6. Upload Failed

**Error**: `File too large` or `File type not allowed`
**Solution**: 
- Maximum file size: 10MB
- Allowed types: JPEG, PNG, GIF, WebP, PDF, TXT

### 7. Email Not Sending

**Solution**: Check SMTP configuration in `.env`.

### 8. Slow Performance

**Solution**:
- Check database indexes
- Clear Redis cache
- Monitor query performance
- Scale server resources

## Debugging Tools

### Enable Debug Logging
```bash
DEBUG=adsmarket:* npm start
```

### Check Database
```bash
sqlite3 adsmarket.db ".tables"
sqlite3 adsmarket.db "SELECT COUNT(*) FROM users;"
```
