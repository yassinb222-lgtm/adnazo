/**
 * Adnazo Production Seed
 * Full production scale data
 * 
 * Usage: node seeds/seed-production.js
 */
process.env.SEED_MODE = 'production';
require('../scripts/seed-system.js');