/**
 * AI Marketplace Chatbot (Phase 15.6)
 * Integrates with Phase 14.7 Chat Platform patterns + AI sessions.
 */
const { db } = require('../../db');
const { ensureSchema } = require('../ai/ai-marketplace-schema');
const marketplaceAssistant = require('../ai/marketplace-assistant');
const aiGovernance = require('../ai/ai-governance');
const eventTracker = require('../analytics/event-tracker');

ensureSchema();

const FAQ = {
    en: {
        shipping: 'Shipping options vary by seller. Check the listing or contact the seller via Messages.',
        returns: 'Return policies depend on the seller. Review store policies before purchase.',
        payment: 'Adnazo supports secure payments via Stripe, PayPal, and CMI (MAD).',
        account: 'Manage your account in Profile → Settings.',
        listing: 'To create a listing, go to Store Dashboard → Add Product.'
    },
    ar: {
        shipping: 'خيارات الشحن تختلف حسب البائع. راجع الإعلان أو تواصل عبر الرسائل.',
        returns: 'سياسة الإرجاع تعتمد على البائع.',
        payment: 'يدعم Adnazo الدفع الآمن عبر Stripe وPayPal وCMI.',
        account: 'إدارة حسابك من الملف الشخصي → الإعدادات.',
        listing: 'لإنشاء إعلان، اذهب إلى لوحة المتجر → إضافة منتج.'
    }
};

function matchFaq(message, locale = 'en') {
    const text = message.toLowerCase();
    const faqs = FAQ[locale] || FAQ.en;
    if (/ship|delivery|deliver/i.test(text)) return faqs.shipping;
    if (/return|refund/i.test(text)) return faqs.returns;
    if (/pay|payment|card/i.test(text)) return faqs.payment;
    if (/account|profile|settings/i.test(text)) return faqs.account;
    if (/list|sell|create ad/i.test(text)) return faqs.listing;
    return null;
}

function createSession(userId, name = 'Marketplace Assistant') {
    const result = db.prepare(`
        INSERT INTO ai_chat_sessions (user_id, session_name) VALUES (?, ?)
    `).run(userId, name);
    return { session_id: result.lastInsertRowid, user_id: userId };
}

function getSessions(userId, limit = 20) {
    return db.prepare(`
        SELECT * FROM ai_chat_sessions WHERE user_id = ? ORDER BY created_at DESC LIMIT ?
    `).all(userId, limit);
}

function getMessages(sessionId, userId) {
    const session = db.prepare('SELECT * FROM ai_chat_sessions WHERE id = ? AND user_id = ?').get(sessionId, userId);
    if (!session) throw new Error('Session not found');
    return db.prepare(`
        SELECT * FROM ai_chat_messages WHERE session_id = ? ORDER BY created_at ASC
    `).all(sessionId);
}

async function processMessage(userId, message, { sessionId = null, locale = 'en', adId = null, role = 'buyer' } = {}) {
    const governed = aiGovernance.enforce(userId, message, 'chat');
    if (!governed.allowed) {
        return { session_id: sessionId, response: governed.fallback, blocked: true };
    }

    if (!sessionId) {
        const session = createSession(userId, message.slice(0, 50));
        sessionId = session.session_id;
    }

    db.prepare(`INSERT INTO ai_chat_messages (session_id, sender, message) VALUES (?, 'user', ?)`)
        .run(sessionId, governed.sanitized);

    let response;
    const faq = matchFaq(governed.sanitized, locale);
    if (faq) {
        response = { response: faq, intent: 'faq', faq: true };
    } else if (role === 'seller') {
        const result = await marketplaceAssistant.processAssistantQuery(userId, governed.sanitized, { sessionId, locale, adId });
        response = { ...result, role: 'seller' };
    } else {
        const result = await marketplaceAssistant.processAssistantQuery(userId, governed.sanitized, { sessionId, locale, adId });
        response = { ...result, role: 'buyer' };
    }

    const text = response.response || response.fallback || 'How can I help you today?';
    db.prepare(`INSERT INTO ai_chat_messages (session_id, sender, message) VALUES (?, 'assistant', ?)`)
        .run(sessionId, text);

    eventTracker.trackAiAssistantEngagement(sessionId, userId, { intent: response.intent, locale });
    return { session_id: sessionId, response: text, ...response };
}

function assistWithOrder(userId, orderId) {
    const order = db.prepare('SELECT * FROM orders WHERE id = ? AND user_id = ?').get(orderId, userId);
    if (!order) return { response: 'Order not found. Check your Orders page for details.' };
    return {
        response: `Order #${order.order_number || order.id} status: ${order.status}. Total: ${order.total_amount || order.subtotal || 'N/A'}.`,
        order
    };
}

function getChatCapabilities() {
    return {
        buyer: ['product_discovery', 'recommendations', 'faq', 'order_help', 'budget_shopping'],
        seller: ['listing_optimization', 'insights', 'promotion_tips', 'faq'],
        integrates: ['chat-service (P2P separate)', 'ai_chat_sessions', 'marketplace-assistant']
    };
}

module.exports = {
    FAQ, createSession, getSessions, getMessages, processMessage,
    assistWithOrder, matchFaq, getChatCapabilities
};
