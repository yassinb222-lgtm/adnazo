/* Verification Document Routes Module */
const { Router } = require("express");
const fs = require("fs");
const path = require("path");
const multer = require("multer");
const pool = require("../../../db");
const { auth } = require("../../middleware/legacy-auth");
const { verificationFileFilter, wrapMulter } = require("../../middleware/upload-allowlist");
const {
    sanitizeKycFilename,
    resolveKycFile,
    findKycOwners,
    findDocumentById,
    filenameFromStoredPath,
    canAccessKyc,
    setPrivateKycHeaders,
    logKycAccess
} = require("./kyc-document-access");

const router = Router();

const uploadsDir = path.join(__dirname, "..", "..", "..", "uploads", "verification");
fs.mkdirSync(uploadsDir, { recursive: true });

const storage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, uploadsDir),
    filename: (req, file, cb) => {
        const ext = path.extname(file.originalname);
        const prefix = file.fieldname || 'document';
        cb(null, `${prefix}_${Date.now()}${ext}`);
    }
});

const upload = multer({
    storage,
    limits: { fileSize: 5 * 1024 * 1024 },
    fileFilter: verificationFileFilter
});
const uploadVerificationFields = (fields) => wrapMulter(upload.fields(fields));

function sendKycNotFound(res) {
    setPrivateKycHeaders(res);
    return res.status(404).json({ error: "Not found" });
}

function sendKycForbidden(res) {
    setPrivateKycHeaders(res);
    return res.status(403).json({ error: "Forbidden" });
}

async function serveKycFile(req, res, filename) {
    const resolved = resolveKycFile(filename);
    if (!resolved) {
        await logKycAccess(req, { filename: filename || "invalid", result: "denied", status: 404 });
        return sendKycNotFound(res);
    }
    const owners = await findKycOwners(resolved.filename);
    if (!canAccessKyc(req.user, owners)) {
        await logKycAccess(req, { filename: resolved.filename, result: "denied", status: 403 });
        return sendKycForbidden(res);
    }
    await logKycAccess(req, { filename: resolved.filename, result: "allowed", status: 200 });
    setPrivateKycHeaders(res, { filename: resolved.filename, mime: resolved.mime });
    return res.sendFile(resolved.absPath);
}

// GET /api/verification/documents/:ref — private KYC download (filename or document id)
router.get("/verification/documents/:ref", auth, async (req, res) => {
    try {
        const ref = req.params.ref;
        if (ref && /^\d+$/.test(String(ref))) {
            const doc = await findDocumentById(ref);
            if (!doc) {
                await logKycAccess(req, { filename: String(ref), result: "denied", status: 404 });
                return sendKycNotFound(res);
            }
            const filename = filenameFromStoredPath(doc.document_url || doc.file_path);
            if (!filename) {
                await logKycAccess(req, { filename: String(ref), result: "denied", status: 404 });
                return sendKycNotFound(res);
            }
            const owners = new Set();
            if (doc.user_id != null) owners.add(String(doc.user_id));
            if (!canAccessKyc(req.user, owners)) {
                await logKycAccess(req, { filename, result: "denied", status: 403 });
                return sendKycForbidden(res);
            }
            return serveKycFile(req, res, filename);
        }

        const filename = sanitizeKycFilename(ref);
        if (!filename) {
            await logKycAccess(req, { filename: "invalid", result: "denied", status: 400 });
            setPrivateKycHeaders(res);
            return res.status(400).json({ error: "Invalid document" });
        }
        return serveKycFile(req, res, filename);
    } catch (err) {
        setPrivateKycHeaders(res);
        return res.status(500).json({ error: "Unable to retrieve document" });
    }
});

// POST /api/verification/upload - Upload verification documents (v2)
router.post("/verification/upload", auth, uploadVerificationFields([
    { name: 'national_id', maxCount: 1 },
    { name: 'passport', maxCount: 1 },
    { name: 'business_license', maxCount: 1 },
    { name: 'tax_document', maxCount: 1 },
    { name: 'trademark_certificate', maxCount: 1 }
]), async (req, res) => {
    try {
        const { verification_request_id } = req.body;
        if (!verification_request_id) {
            return res.status(400).json({ message: "verification_request_id is required" });
        }
        const requestResult = await pool.query(
            "SELECT * FROM verification_requests_v2 WHERE id = $1 AND user_id = $2",
            [verification_request_id, req.user.id]
        );
        if (requestResult.rows.length === 0) {
            return res.status(404).json({ message: "Verification request not found" });
        }
        const saveFile = (file, prefix) => {
            if (!file) return null;
            const ext = path.extname(file.originalname);
            const filename = prefix + '_' + Date.now() + ext;
            const filepath = path.join(uploadsDir, filename);
            fs.renameSync(file.path, filepath);
            return '/uploads/verification/' + filename;
        };
        const documents = [];
        const docTypes = ['national_id', 'passport', 'business_license', 'tax_document', 'trademark_certificate'];
        for (const docType of docTypes) {
            const file = req.files?.[docType]?.[0];
            if (file) {
                const url = saveFile(file, docType);
                const docResult = await pool.query(
                    `INSERT INTO verification_documents (verification_request_id, user_id, document_type, document_url, status)
                     VALUES ($1, $2, $3, $4, 'pending')
                     RETURNING *`,
                    [verification_request_id, req.user.id, docType, url]
                );
                documents.push(docResult.rows[0]);
            }
        }
        if (documents.length === 0) {
            return res.status(400).json({ message: "No documents uploaded" });
        }
        res.status(201).json({ documents });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// POST /api/verification/submit - Submit verification request with documents
router.post("/verification/submit", auth, uploadVerificationFields([
    { name: 'commercial_register', maxCount: 1 },
    { name: 'tax_certificate', maxCount: 1 },
    { name: 'company_certificate', maxCount: 1 },
    { name: 'national_id', maxCount: 1 },
    { name: 'passport', maxCount: 1 },
    { name: 'company_logo', maxCount: 1 }
]), async (req, res) => {
    try {
        const { company_name, tax_number, national_id, passport_number, verification_level } = req.body;
        if (!company_name) {
            return res.status(400).json({ message: "Company name is required" });
        }
        const level = verification_level || 'basic';
        const validLevels = ['basic', 'business', 'premium'];
        if (!validLevels.includes(level)) {
            return res.status(400).json({ message: "Invalid verification level. Must be: basic, business, or premium" });
        }
        const advertiser = await pool.query(
            "SELECT verified FROM advertisers WHERE id = $1",
            [req.user.id]
        );
        if (advertiser.rows[0].verified) {
            return res.status(400).json({ message: "Account is already verified" });
        }
        const pendingRequest = await pool.query(
            `SELECT * FROM verification_requests 
             WHERE advertiser_id = $1 AND status = 'pending'`,
            [req.user.id]
        );
        if (pendingRequest.rows.length > 0) {
            return res.status(400).json({ message: "You already have a pending verification request" });
        }
        const commercialRegister = req.files?.commercial_register?.[0];
        const taxCertificate = req.files?.tax_certificate?.[0];
        const companyCertificate = req.files?.company_certificate?.[0];
        const nationalIdFile = req.files?.national_id?.[0];
        const passportFile = req.files?.passport?.[0];
        const companyLogo = req.files?.company_logo?.[0];
        if (level === 'basic') {
            if (!commercialRegister) {
                return res.status(400).json({ message: "Commercial register document is required for basic verification" });
            }
        } else if (level === 'business') {
            if (!commercialRegister || !taxCertificate) {
                return res.status(400).json({ message: "Commercial register and tax certificate are required for business verification" });
            }
        } else if (level === 'premium') {
            if (!commercialRegister || !taxCertificate || !companyCertificate) {
                return res.status(400).json({ message: "Commercial register, tax certificate, and company certificate are required for premium verification" });
            }
        }
        const saveFile = (file, prefix) => {
            if (!file) return null;
            const ext = path.extname(file.originalname);
            const filename = `${prefix}_${Date.now()}${ext}`;
            const filepath = path.join(uploadsDir, filename);
            fs.renameSync(file.path, filepath);
            return `/uploads/verification/${filename}`;
        };
        const commercialRegisterUrl = saveFile(commercialRegister, 'commercial_register');
        const taxCertificateUrl = saveFile(taxCertificate, 'tax_certificate');
        const companyCertificateUrl = saveFile(companyCertificate, 'company_certificate');
        const nationalIdUrl = saveFile(nationalIdFile, 'national_id');
        const passportUrl = saveFile(passportFile, 'passport');
        const companyLogoUrl = saveFile(companyLogo, 'company_logo');
        const documents = {};
        if (commercialRegisterUrl) documents.commercial_register = commercialRegisterUrl;
        if (taxCertificateUrl) documents.tax_certificate = taxCertificateUrl;
        if (companyCertificateUrl) documents.company_certificate = companyCertificateUrl;
        if (nationalIdUrl) documents.national_id = nationalIdUrl;
        if (passportUrl) documents.passport = passportUrl;
        if (companyLogoUrl) documents.company_logo = companyLogoUrl;
        const result = await pool.query(
            `INSERT INTO verification_requests 
             (advertiser_id, company_name, commercial_register, tax_number, national_id, passport_number, 
              company_certificate, document_url, documents, verification_level, status)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'pending')
             RETURNING *`,
            [
                req.user.id,
                company_name,
                commercialRegisterUrl,
                tax_number || null,
                national_id || null,
                passport_number || null,
                companyCertificateUrl,
                companyLogoUrl || commercialRegisterUrl,
                JSON.stringify(documents),
                level
            ]
        );
        res.status(201).json({
            message: "Verification request submitted successfully",
            request: result.rows[0]
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// POST /api/verification-request - Legacy verification request endpoint
router.post("/verification-request", auth, uploadVerificationFields([
    { name: 'commercial_register', maxCount: 1 },
    { name: 'tax_certificate', maxCount: 1 },
    { name: 'company_logo', maxCount: 1 }
]), async (req, res) => {
    try {
        const { company_name } = req.body;
        if (!company_name) {
            return res.status(400).json({ message: "Company name is required" });
        }
        const advertiser = await pool.query(
            "SELECT verified FROM advertisers WHERE id = $1",
            [req.user.id]
        );
        if (advertiser.rows[0].verified) {
            return res.status(400).json({ message: "Account is already verified" });
        }
        const pendingRequest = await pool.query(
            `SELECT * FROM verification_requests 
             WHERE advertiser_id = $1 AND status = 'pending'`,
            [req.user.id]
        );
        if (pendingRequest.rows.length > 0) {
            return res.status(400).json({ message: "You already have a pending verification request" });
        }
        const commercialRegister = req.files?.commercial_register?.[0];
        const taxCertificate = req.files?.tax_certificate?.[0];
        const companyLogo = req.files?.company_logo?.[0];
        if (!commercialRegister || !taxCertificate) {
            return res.status(400).json({ message: "Commercial register and tax certificate are required" });
        }
        const saveFile = (file, prefix) => {
            if (!file) return null;
            const ext = path.extname(file.originalname);
            const filename = `${prefix}_${Date.now()}${ext}`;
            const filepath = path.join(uploadsDir, filename);
            fs.renameSync(file.path, filepath);
            return `/uploads/verification/${filename}`;
        };
        const commercialRegisterUrl = saveFile(commercialRegister, 'commercial_register');
        const taxCertificateUrl = saveFile(taxCertificate, 'tax_certificate');
        const companyLogoUrl = saveFile(companyLogo, 'company_logo');
        const documents = {
            commercial_register: commercialRegisterUrl,
            tax_certificate: taxCertificateUrl
        };
        if (companyLogoUrl) documents.company_logo = companyLogoUrl;
        const result = await pool.query(
            `INSERT INTO verification_requests 
             (advertiser_id, company_name, commercial_register, tax_number, document_url, documents, verification_level, status)
             VALUES ($1, $2, $3, $4, $5, $6, 'basic', 'pending')
             RETURNING *`,
            [
                req.user.id,
                company_name,
                commercialRegisterUrl,
                null,
                companyLogoUrl || commercialRegisterUrl,
                JSON.stringify(documents)
            ]
        );
        res.status(201).json({
            message: "Verification request submitted successfully",
            request: result.rows[0]
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;