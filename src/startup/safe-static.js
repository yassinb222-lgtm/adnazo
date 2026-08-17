/**
 * Safe static file serving (Phase 16.4 Tier 0).
 * Serves only uploads/, public/, styles/, and whitelisted root assets.
 * Never exposes server.js, db.js, .env, src/, migrations/, etc.
 */
const express = require('express');
const path = require('path');
const fs = require('fs');

const ALLOWED_DIRECTORIES = ['uploads', 'public', 'styles'];

const ALLOWED_ROOT_EXTENSIONS = new Set([
    '.html', '.css', '.js', '.json', '.ico', '.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg', '.xml', '.txt', '.map'
]);

const BLOCKED_ROOT_NAMES = new Set([
    'server.js', 'db.js', 'worker.js', 'package.json', 'package-lock.json',
    '.env', '.env.production', '.env.staging', 'adsmarket.db', 'docker-compose.yml',
    'Dockerfile', 'Dockerfile.production'
]);

function isPathInside(base, target) {
    const rel = path.relative(base, target);
    return rel && !rel.startsWith('..') && !path.isAbsolute(rel);
}

function isPrivateVerificationUpload(req) {
    const candidates = [
        req.originalUrl,
        req.url,
        req.baseUrl && req.path ? `${req.baseUrl}${req.path}` : '',
        req.path
    ];
    for (const candidate of candidates) {
        const original = String(candidate || '').split('?')[0];
        if (!original) continue;
        let decoded = original;
        try {
            decoded = decodeURIComponent(original);
        } catch (_) {
            decoded = original;
        }
        const normalized = path.posix.normalize(decoded.replace(/\\/g, '/').toLowerCase());
        if (
            normalized === '/uploads/verification' ||
            normalized.startsWith('/uploads/verification/') ||
            normalized === '/verification' ||
            normalized.startsWith('/verification/')
        ) {
            return true;
        }
        if (/\/uploads\/+verification(\/|$)/i.test(decoded)) {
            return true;
        }
    }
    return false;
}

function registerSafeStatic(app, rootDir) {
    app.use('/uploads', (req, res, next) => {
        if (!isPrivateVerificationUpload(req)) return next();
        res.setHeader('Cache-Control', 'private, no-store');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        return res.status(401).json({ error: 'Authentication required' });
    });

    for (const dir of ALLOWED_DIRECTORIES) {
        const abs = path.join(rootDir, dir);
        if (fs.existsSync(abs)) {
            app.use(`/${dir}`, express.static(abs, {
                index: false,
                dotfiles: 'deny',
                setHeaders: dir === 'uploads'
                    ? (res) => {
                        res.setHeader('Content-Disposition', 'attachment');
                        res.setHeader('X-Content-Type-Options', 'nosniff');
                    }
                    : undefined
            }));
        }
    }

    app.get(/^\/([a-zA-Z0-9._-]+(?:\/[a-zA-Z0-9._-]+)*\.[a-zA-Z0-9]+)$/, (req, res, next) => {
        const rel = req.params[0].replace(/\\/g, '/');
        if (rel.includes('..')) {
            return res.status(403).json({ error: 'Forbidden' });
        }

        const segments = rel.split('/');
        const fileName = segments[segments.length - 1];
        if (BLOCKED_ROOT_NAMES.has(fileName)) {
            return res.status(404).json({ error: 'Not found' });
        }

        const ext = path.extname(fileName).toLowerCase();
        if (!ALLOWED_ROOT_EXTENSIONS.has(ext)) {
            return next();
        }

        const firstSegment = segments[0];
        if (ALLOWED_DIRECTORIES.includes(firstSegment)) {
            return next();
        }

        const abs = path.join(rootDir, rel);
        if (!isPathInside(rootDir, abs) || !fs.existsSync(abs) || !fs.statSync(abs).isFile()) {
            return next();
        }

        return res.sendFile(abs);
    });

    app.use((req, res, next) => {
        const blocked = [
            '/.env', '/server.js', '/db.js', '/package.json', '/adsmarket.db',
            '/migrations', '/src', '/test', '/node_modules', '/.git', '/backups'
        ];
        const p = req.path.toLowerCase();
        if (blocked.some((b) => p === b || p.startsWith(`${b}/`))) {
            return res.status(404).json({ error: 'Not found' });
        }
        return next();
    });
}

module.exports = { registerSafeStatic, ALLOWED_DIRECTORIES, BLOCKED_ROOT_NAMES, isPrivateVerificationUpload };
