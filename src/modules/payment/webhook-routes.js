/**
 * Payment webhook routes (Phase 16.6 — launch certification).
 * Raw body required for signature verification.
 */
const express = require('express');
const { getWebhookHandler } = require('../../payments/webhook-handler');
const { isProductionRuntime } = require('../../payments/provider-production-guard');

const router = express.Router();

function rawJson(req, res, next) {
    express.raw({ type: 'application/json', limit: '1mb' })(req, res, next);
}

async function handleWebhook(provider, req, res) {
    try {
        if (isProductionRuntime() && !Buffer.isBuffer(req.body) && typeof req.body !== 'string') {
            return res.status(400).json({
                error: 'Raw webhook body required for signature verification',
                code: 'RAW_BODY_REQUIRED'
            });
        }

        const payload = Buffer.isBuffer(req.body)
            ? req.body.toString('utf8')
            : (typeof req.body === 'string' ? req.body : JSON.stringify(req.body || {}));
        const idempotencyKey = req.headers['idempotency-key'] || req.headers['x-idempotency-key'] || null;
        const result = await getWebhookHandler().processWebhook(provider, payload, req.headers, idempotencyKey);
        return res.status(200).json(result);
    } catch (err) {
        const status = /Missing webhook signature|Unknown payment provider|PROVIDER_DISABLED|RAW_BODY_REQUIRED/i.test(err.message)
            ? (/PROVIDER_DISABLED/i.test(err.message) ? 503 : 400)
            : 422;
        return res.status(status).json({ error: err.message });
    }
}

router.post('/stripe', rawJson, (req, res) => handleWebhook('stripe', req, res));
router.post('/paypal', rawJson, (req, res) => {
    if (isProductionRuntime()) {
        return res.status(503).json({
            error: 'PayPal is not enabled in production',
            code: 'PROVIDER_DISABLED'
        });
    }
    return handleWebhook('paypal', req, res);
});
router.post('/cmi', rawJson, (req, res) => handleWebhook('cmi', req, res));

router.get('/health', (_req, res) => {
    const providers = isProductionRuntime()
        ? ['stripe', 'cmi']
        : ['stripe', 'paypal', 'cmi'];
    res.json({
        status: 'ok',
        providers,
        paypal_enabled: !isProductionRuntime(),
        paths: [
            '/api/payments/webhook/stripe',
            '/api/payments/webhook/paypal',
            '/api/payments/webhook/cmi'
        ]
    });
});

module.exports = router;
