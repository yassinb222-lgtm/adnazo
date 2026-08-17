// ============================================
// Adnazo Email Service
// Enterprise email delivery with templates
// ============================================

const nodemailer = require("nodemailer");
const fs = require("fs");
const path = require("path");
const branding = require("../src/config/branding");

class EmailService {
    constructor() {
        this.transporter = null;
        this.templates = {};
        this.stats = {
            sent: 0,
            failed: 0
        };
    }

    async init() {
        if (this.transporter) return;

        const host = process.env.SMTP_HOST || "smtp.gmail.com";
        const port = parseInt(process.env.SMTP_PORT || "587", 10);
        const user = process.env.SMTP_USER;
        const pass = process.env.SMTP_PASS;

        this.transporter = nodemailer.createTransport({
            host,
            port,
            secure: port === 465,
            auth: user && pass ? { user, pass } : undefined,
            pool: true,
            maxConnections: 5,
            maxMessages: 100
        });

        // Load templates
        this.loadTemplates();
    }

    loadTemplates() {
        const templatesDir = path.join(__dirname, "templates");
        if (fs.existsSync(templatesDir)) {
            const files = fs.readdirSync(templatesDir);
            for (const file of files) {
                if (file.endsWith(".html")) {
                    const name = path.basename(file, ".html");
                    this.templates[name] = fs.readFileSync(path.join(templatesDir, file), "utf8");
                }
            }
        }
    }

    renderTemplate(template, context = {}) {
        let html = this.templates[template] || this.templates.default || "";
        Object.keys(context).forEach((key) => {
            html = html.replace(new RegExp(`{{${key}}}`, "g"), context[key]);
        });
        return html;
    }

    async send({ to, subject, template, context, text, html, attachments }) {
        await this.init();

        const mailOptions = {
            from: process.env.SMTP_FROM || branding.getEmailFrom(),
            to,
            subject,
            text,
            html: html || (template ? this.renderTemplate(template, context) : undefined),
            attachments
        };

        try {
            const info = await this.transporter.sendMail(mailOptions);
            this.stats.sent++;
            return {
                messageId: info.messageId,
                accepted: info.accepted,
                rejected: info.rejected
            };
        } catch (err) {
            this.stats.failed++;
            console.error("[Email] Send failed:", err.message);
            throw err;
        }
    }

    async sendWelcomeEmail(to, name) {
        return this.send({
            to,
            subject: branding.getWelcomeEmailSubject(),
            template: "welcome",
            context: { name }
        });
    }

    async sendVerificationEmail(to, code) {
        return this.send({
            to,
            subject: "Verify your email",
            template: "verification",
            context: { code }
        });
    }

    async sendPasswordReset(to, resetLink) {
        return this.send({
            to,
            subject: "Password Reset",
            template: "password-reset",
            context: { resetLink }
        });
    }

    async sendPaymentReceipt(to, { amount, transactionId, date }) {
        return this.send({
            to,
            subject: "Payment Receipt",
            template: "payment-receipt",
            context: { amount, transactionId, date }
        });
    }

    getStats() {
        return this.stats;
    }
}

module.exports = new EmailService();