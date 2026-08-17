/**
 * Centralized Input Validation Middleware
 * Validates req.body, req.params, req.query. Returns 400 on invalid input.
 */
function validateBody(schema) {
    return (req, res, next) => {
        if (!schema) return next();
        const errors = [];
        for (const [field, rules] of Object.entries(schema)) {
            const value = req.body ? req.body[field] : undefined;
            if (rules.required && (value === undefined || value === null || value === '')) {
                errors.push(`${field} is required`);
                continue;
            }
            if (value !== undefined && value !== null) {
                if (rules.type === 'string' && typeof value !== 'string') errors.push(`${field} must be a string`);
                if (rules.type === 'number' && typeof value !== 'number') errors.push(`${field} must be a number`);
                if (rules.type === 'integer' && !Number.isInteger(value)) errors.push(`${field} must be an integer`);
                if (rules.type === 'boolean' && typeof value !== 'boolean') errors.push(`${field} must be a boolean`);
                if (rules.min !== undefined && value < rules.min) errors.push(`${field} must be >= ${rules.min}`);
                if (rules.max !== undefined && value > rules.max) errors.push(`${field} must be <= ${rules.max}`);
                if (rules.enum && !rules.enum.includes(value)) errors.push(`${field} must be one of: ${rules.enum.join(', ')}`);
            }
        }
        if (errors.length > 0) {
            return res.status(400).json({ message: errors[0] });
        }
        next();
    };
}

function validateParams(schema) {
    return (req, res, next) => {
        if (!schema) return next();
        for (const [field, rules] of Object.entries(schema)) {
            const value = req.params ? req.params[field] : undefined;
            if (!value) {
                return res.status(400).json({ message: `${field} is required` });
            }
            if (rules.type === 'integer' && !/^\d+$/.test(value)) {
                return res.status(400).json({ message: `${field} must be a valid integer` });
            }
        }
        next();
    };
}

function validateQuery(schema) {
    return (req, res, next) => {
        if (!schema) return next();
        for (const [field, rules] of Object.entries(schema)) {
            const value = req.query ? req.query[field] : undefined;
            if (rules.required && (value === undefined || value === '')) {
                return res.status(400).json({ message: `${field} is required` });
            }
            if (value !== undefined && rules.enum && !rules.enum.includes(value)) {
                return res.status(400).json({ message: `${field} must be one of: ${rules.enum.join(', ')}` });
            }
        }
        next();
    };
}

module.exports = { validateBody, validateParams, validateQuery };