// ============================================
// Default Job Handler
// ============================================

module.exports = {
    async process(data, job) {
        const { action, payload } = data;

        if (!action) {
            throw new Error("Default job requires an action");
        }

        console.log(`[Default Job] Processing action: ${action}`, payload || {});

        return {
            action,
            processed: true,
            processedAt: new Date().toISOString()
        };
    }
};