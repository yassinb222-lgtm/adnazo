# Cloud Storage Architecture

**Date:** 2026-08-11  
**Status:** ✅ COMPLETE

## Provider Evaluation

| Provider | Storage Cost/GB | Egress Cost/GB | CDN Included | S3 Compatible | Free Tier |
|----------|----------------|----------------|--------------|---------------|-----------|
| AWS S3 | $0.023 | $0.09 | CloudFront (extra) | ✅ | 5GB |
| Cloudflare R2 | $0.015 | **$0.00** | ✅ | ✅ | 10GB |
| Backblaze B2 | $0.006 | $0.01 | Cloudflare (free) | ✅ | 10GB |
| Google Cloud Storage | $0.020 | $0.12 | Cloud CDN (extra) | ✅ | 5GB |

## Recommended: Cloudflare R2

### Why R2
- **Zero egress fees** — significant cost savings
- **Native CDN** — Cloudflare global network
- **S3 compatible** — easy migration from local storage
- **Lowest TCO** at scale
- **Generous free tier** (10GB)

## Architecture

```
[Client] → [API Server] → [Presigned URL Generation] → [Cloudflare R2]
                                     ↓
[Client] → [Direct Upload via Presigned URL] → [R2 Bucket]
                                     ↓
[Client] → [CDN Delivery] → [Cloudflare Edge] → [R2 Object]
```

## Security Model

| Layer | Implementation |
|-------|---------------|
| Upload | Presigned URLs with expiry (10 min) |
| Access | Private bucket, signed URLs for private content |
| Public content | Public bucket via CDN |
| Authentication | API-key based bucket access |
| Encryption | R2 SSE-S3 encryption at rest |
| TLS | HTTPS for all uploads/downloads |

## Upload Flow

1. **Client requests upload URL:**
   ```
   POST /api/upload/get-presigned-url
   Body: { filename, contentType, size }
   ```

2. **Server generates presigned URL:**
   - Validates file type/size
   - Creates object key: `ads/{userId}/{uuid}/{filename}`
   - Returns presigned PUT URL

3. **Client uploads directly to R2:**
   - PUT file to presigned URL
   - No server involved (efficient)

4. **Server confirms upload:**
   - Client notifies server of completed upload
   - Server verifies object exists
   - Updates database record

## CDN Strategy

- **Default domain:** `media.adsmarket.com`
- **Cache rules:**
  - `ads/*` → cache 1 hour, stale-if-error 24h
  - `products/*` → cache 1 hour, stale-if-error 24h
  - `profiles/*` → cache 24 hours
  - `brands/*` → cache 24 hours
- **Image optimization:**
  - Auto-resize on the fly via Cloudflare Image Resizing
  - WebP conversion
  - Format negotiation

## Cost Estimates (10K users, 100K images)

| Item | Monthly Cost |
|------|-------------|
| Storage (100GB) | $1.50 |
| Egress (500GB) | $0.00 |
| CDN requests (1M) | $0.15 |
| Image operations (50K) | $2.50 |
| **Total** | **~$4.15/month** |

## Migration Plan

1. Create R2 bucket + Cloudflare domain
2. Add R2 SDK dependency
3. Implement presigned URL endpoint
4. Update upload flow to use presigned URLs
5. Migrate local uploads to R2 (script)
6. Update CDN rules
7. Remove local upload storage

## Conclusion

**✅ Cloudflare R2 selected as primary storage provider with zero egress costs and integrated CDN.**