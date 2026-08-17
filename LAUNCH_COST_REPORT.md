# Launch Cost Estimate

**Phase:** 16.7  
**Date:** 2026-08-13  
**Currency:** USD, monthly unless noted

| Category | Minimum | Recommended | Notes |
|----------|---------|-------------|-------|
| VPS | $18–24/mo | $38–48/mo | Hetzner/DO/Vultr |
| Domain | $15–20/yr (GoDaddy — already registered) | — | adnazo.com already on GoDaddy |
| Email (SMTP) | $0–20/mo | $0–20/mo | Resend free tier or SendGrid |
| Storage (R2) | $0–5/mo | $0–5/mo | Pay per GB; low at launch |
| Monitoring | $0 (self-hosted Prometheus/Grafana on VPS) | $0 (self-hosted Prometheus/Grafana on VPS) | Self-hosted on VPS |
| Stripe | 2.9% + fee | — | Per transaction |
| **Estimated total** | **~$20–45/mo** | **~$45–70/mo** | Excludes payment processing fees |

## One-Time Setup Costs

| Item | Cost |
|------|------|
| VPS first month | $18–48 |
| Let's Encrypt SSL | $0 |
| Cloudflare R2 setup | $0 |
| Apple/Google developer (mobile) | $99/yr + $25 one-time |

## 12-Month Run Rate (Recommended)

~$540–840 infrastructure + domain renewal
