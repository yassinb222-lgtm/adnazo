/**
 * Launch Readiness Tests — Phase 6
 * Run: node test/launch-readiness-tests.js
 */
const assert = require('assert');
const path = require('path');

let passed = 0;
let failed = 0;

function ok(cond, msg) {
  try { assert.ok(cond, msg); passed++; }
  catch (e) { failed++; console.error('FAIL:', msg); }
}

const company = require('../src/config/company');
const brandIdentity = require('../src/config/brand-identity');
const { evaluateLaunchChecklist } = require('../src/config/launch-checklist');
const { runTrustAudit } = require('../src/compliance/trust-audit');
const launchLegal = require('../src/content/launch-legal-content');
const { LAUNCH_PAGES } = require('../src/startup/launch-page-routes');

ok(company.mission.includes('discover'), 'company mission defined');
ok(company.vision.includes('discovery'), 'company vision defined');
ok(company.toPublic().supportEmail, 'company public payload');
ok(brandIdentity.logo.primary, 'brand logo path');
ok(brandIdentity.splash.mobile, 'brand splash path');

const privacy = launchLegal.privacyPolicyHtml();
ok(privacy.includes('favorites'), 'privacy mentions favorites');
ok(privacy.includes('Search history'), 'privacy mentions search history');
ok(privacy.includes('Imported advertisements'), 'privacy mentions imported ads');

const terms = launchLegal.termsOfServiceHtml();
ok(terms.includes('Acceptable Use'), 'terms acceptable use');
ok(terms.includes('Account Suspension'), 'terms suspension');
ok(terms.includes('Platform Rights'), 'terms platform rights');

const cookies = launchLegal.cookiePolicyHtml();
ok(cookies.includes('Authentication'), 'cookies auth');
ok(cookies.toLowerCase().includes('analytics'), 'cookies analytics');

const checklist = evaluateLaunchChecklist({ rootDir: path.join(__dirname, '..') });
ok(checklist.items.length >= 10, 'checklist items');
ok(typeof checklist.summary.readiness_score === 'number', 'checklist score');

const audit = runTrustAudit({ rootDir: path.join(__dirname, '..') });
ok(audit.overall_score >= 0 && audit.overall_score <= 100, 'audit score range');
ok(audit.categories.privacy, 'audit privacy category');

ok(LAUNCH_PAGES.some((p) => p.paths.includes('/privacy')), 'privacy route registered');

console.log(`\nLaunch Readiness Tests: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
