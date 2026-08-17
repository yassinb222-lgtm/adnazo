# Security Manual

## Security Architecture

Adnazo implements 16 security layers:

### 1. JWT Security
- HS256 algorithm
- 7-day expiration
- Issuer and audience validation
- Secure secret management

### 2. Cookie Security
- httpOnly flag
- Secure flag in production
- SameSite=strict
- 7-day maximum age

### 3. CSRF Protection
- HMAC-SHA256 tokens
- Header and body validation
- Safe method exemption
- Session-based validation

### 4. XSS Protection
- Input sanitization
- Output encoding
- Content Security Policy
- No unsafe-inline scripts

### 5. SQL Injection
- Parameterized queries
- Prepared statements
- Input validation
- Pattern filtering

### 6. File Upload
- 10MB maximum size
- MIME type whitelist
- Extension validation
- Secure storage

### 7. Request Validation
- Schema-based validation
- Email/URL format checks
- Length constraints
- Type validation

### 8. Role Validation
- Role-based access control
- Admin-only endpoints check the **live database role**, not a stale JWT claim
- Downgraded, deleted, or suspended admins lose privileged access immediately
- 401 for unauthenticated
- 403 for unauthorized

### 8.1 Password reset
- `POST /api/forgot-password` does not reveal whether an account exists
- Reset tokens are cryptographically random, hashed at rest, single-use, and expire in 1 hour
- `POST /api/reset-password` validates password policy and invalidates the token after success
- Raw tokens are never returned in API responses and must not be logged

### 9. Session Security
- Secure session IDs
- 30-minute idle timeout
- Activity tracking
- Session destruction

### 10. API Security
- API key authentication
- Key validation
- Active key check
- Rate limiting

### 11. Rate Limiting
- 100 requests/15min
- Per IP + route
- 429 responses
- Automatic reset

### 12. IP Protection
- Blacklist support
- Whitelist support
- 403 for blocked IPs

### 13. Security Headers
- X-Content-Type-Options: nosniff
- X-Frame-Options: DENY
- X-XSS-Protection: 1; mode=block
- Referrer-Policy: strict-origin
- HSTS with preload
- Permissions-Policy

### 14. HTTPS
- 301 redirect in production
- HSTS enabled
- TLS 1.2+

### 15. Password Policies
- 8+ characters
- Uppercase required
- Lowercase required
- Number required
- Special character required
- 12 bcrypt rounds

### 16. Audit Trails
- All actions logged
- User, IP, User-Agent tracked
- IP address logged
- Exportable logs
