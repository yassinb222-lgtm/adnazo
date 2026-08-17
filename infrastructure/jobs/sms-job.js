// ============================================
// SMS Job Handler
// ============================================

const smsService = require("../sms-service");

module.exports = {
    async process(data, job) {
        const { to, message, template, context } = data;

        if (!to || !message) {
            throw new Error("SMS job requires 'to' and 'message'");
        }

        const result = await smsService.send({
            to,
            message,
            template,
            context
        });

        return {
            messageId: result.messageId,
            to,
            sentAt: new Date().toISOString()
        };
    }
};