// ============================================
// Adnazo SMS Service
// Enterprise SMS delivery
// ============================================

const https = require("https");
const branding = require("../src/config/branding");

class SMSService {
    constructor() {
        this.stats = {
            sent: 0,
            failed: 0
        };
    }

    async send({ to, message, template, context }) {
        const provider = process.env.SMS_PROVIDER || "twilio";
        const accountSid = process.env.TWILIO_ACCOUNT_SID;
        const authToken = process.env.TWILIO_AUTH_TOKEN;
        const fromNumber = process.env.TWILIO_FROM_NUMBER;

        if (!accountSid || !authToken || !fromNumber) {
            console.warn("[SMS] Twilio credentials not configured");
            return { messageId: `mock_${Date.now()}`, to, status: "mock" };
        }

        const body = template ? this.renderTemplate(template, context) : message;

        try {
            const result = await this.sendViaTwilio(to, fromNumber, body, accountSid, authToken);
            this.stats.sent++;
            return {
                messageId: result.sid,
                to,
                status: result.status
            };
        } catch (err) {
            this.stats.failed++;
            console.error("[SMS] Send failed:", err.message);
            throw err;
        }
    }

    renderTemplate(template, context = {}) {
        let text = template;
        Object.keys(context).forEach((key) => {
            text = text.replace(new RegExp(`{{${key}}}`, "g"), context[key]);
        });
        return text;
    }

    sendViaTwilio(to, from, body, accountSid, authToken) {
        return new Promise((resolve, reject) => {
            const data = new URLSearchParams({
                To: to,
                From: from,
                Body: body
            });

            const options = {
                hostname: "api.twilio.com",
                path: `/2010-04-01/Accounts/${accountSid}/Messages.json`,
                method: "POST",
                headers: {
                    "Content-Type": "application/x-www-form-urlencoded",
                    "Content-Length": data.toString().length,
                    "Authorization": "Basic " + Buffer.from(`${accountSid}:${authToken}`).toString("base64")
                }
            };

            const req = https.request(options, (res) => {
                let responseData = "";
                res.on("data", (chunk) => responseData += chunk);
                res.on("end", () => {
                    try {
                        const parsed = JSON.parse(responseData);
                        if (res.statusCode >= 200 && res.statusCode < 300) {
                            resolve(parsed);
                        } else {
                            reject(new Error(parsed.message || `Twilio error: ${res.statusCode}`));
                        }
                    } catch (err) {
                        reject(err);
                    }
                });
            });

            req.on("error", reject);
            req.write(data.toString());
            req.end();
        });
    }

    async sendVerificationCode(to, code) {
        return this.send({
            to,
            message: branding.getVerificationSmsMessage(code),
            template: `Your ${branding.appName} verification code is: {{code}}`,
            context: { code }
        });
    }

    async sendPasswordReset(to, resetCode) {
        return this.send({
            to,
            message: branding.getPasswordResetSmsMessage(resetCode),
            template: `Your ${branding.appName} password reset code is: {{resetCode}}`,
            context: { resetCode }
        });
    }

    getStats() {
        return this.stats;
    }
}

module.exports = new SMSService();