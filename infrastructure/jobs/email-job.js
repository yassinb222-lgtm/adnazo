// ============================================
// Email Job Handler
// ============================================

const emailService = require("../email-service");

module.exports = {
    async process(data, job) {
        const { to, subject, template, context, attachments } = data;

        if (!to || !subject) {
            throw new Error("Email job requires 'to' and 'subject'");
        }

        const result = await emailService.send({
            to,
            subject,
            template,
            context,
            attachments
        });

        return {
            messageId: result.messageId,
            to,
            subject,
            sentAt: new Date().toISOString()
        };
    }
};