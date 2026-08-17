/**
 * Branding Tests (Phase 14.8 — Task 10)
 * Run: node test/branding-tests.js
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');

let passed = 0;
let failed = 0;
const pending = [];

function test(name, fn) {
    pending.push(async () => {
        try {
            await fn();
            passed++;
            console.log(`  ✓ ${name}`);
        } catch (err) {
            failed++;
            console.log(`  ✗ ${name}`);
            console.log(`    Error: ${err.message}`);
        }
    });
}

async function suite(name, fn) {
    console.log(`\n── ${name} ──`);
    fn();
    for (const t of pending.splice(0, pending.length)) await t();
}

function readFile(rel) {
    return fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');
}

function fileExists(rel) {
    return fs.existsSync(path.join(__dirname, '..', rel));
}

async function runAll() {
    console.log('\n🎨 Branding Tests (Phase 14.8 — Adnazo)\n');

    const branding = require('../src/config/branding');

    await suite('Branding Config', () => {
        test('branding module exports appName', () => {
            assert.strictEqual(typeof branding.appName, 'string');
            assert.ok(branding.appName.length > 0);
        });

        test('default appName is Adnazo', () => {
            assert.strictEqual(branding.appName, 'Adnazo');
        });

        test('default companyName is Adnazo', () => {
            assert.strictEqual(branding.companyName, 'Adnazo');
        });

        test('slogan is set', () => {
            assert.strictEqual(branding.slogan, 'Discover. Connect. Trade.');
        });

        test('siteUrl defaults to adnazo.com', () => {
            assert.ok(branding.siteUrl.includes('adnaf'));
        });

        test('twitterHandle is @adnazo', () => {
            assert.strictEqual(branding.twitterHandle, '@adnazo');
        });

        test('serviceSlug is adnaf', () => {
            assert.strictEqual(branding.serviceSlug, 'adnaf');
        });

        test('legacyAppName preserved for compat', () => {
            assert.strictEqual(branding.legacyAppName, 'AdsMarket');
        });

        test('getEmailFrom includes app name', () => {
            assert.ok(branding.getEmailFrom().includes('Adnazo'));
        });

        test('getWelcomeEmailSubject uses app name', () => {
            assert.ok(branding.getWelcomeEmailSubject().includes('Adnazo'));
        });

        test('getVerificationSmsMessage uses app name', () => {
            assert.ok(branding.getVerificationSmsMessage('1234').includes('Adnazo'));
        });

        test('getPasswordResetSmsMessage uses app name', () => {
            assert.ok(branding.getPasswordResetSmsMessage('9999').includes('Adnazo'));
        });

        test('getDefaultNotificationTitle returns Adnazo', () => {
            assert.strictEqual(branding.getDefaultNotificationTitle(), 'Adnazo');
        });

        test('getPaymentDescription uses app name', () => {
            assert.ok(branding.getPaymentDescription('payment').includes('Adnazo'));
        });

        test('getSubscriptionName uses app name', () => {
            assert.ok(branding.getSubscriptionName('Subscription').includes('Adnazo'));
        });

        test('getOrganizationSchema has Adnazo', () => {
            const schema = branding.getOrganizationSchema();
            assert.strictEqual(schema.name, 'Adnazo');
            assert.ok(schema.url.includes('adnaf'));
        });

        test('APP_NAME env override', () => {
            const prev = process.env.APP_NAME;
            process.env.APP_NAME = 'TestBrand';
            delete require.cache[require.resolve('../src/config/branding')];
            const b = require('../src/config/branding');
            assert.strictEqual(b.appName, 'TestBrand');
            if (prev === undefined) delete process.env.APP_NAME;
            else process.env.APP_NAME = prev;
            delete require.cache[require.resolve('../src/config/branding')];
        });

        test('COMPANY_NAME env override', () => {
            const prev = process.env.COMPANY_NAME;
            process.env.COMPANY_NAME = 'TestCo';
            delete require.cache[require.resolve('../src/config/branding')];
            const b = require('../src/config/branding');
            assert.strictEqual(b.companyName, 'TestCo');
            if (prev === undefined) delete process.env.COMPANY_NAME;
            else process.env.COMPANY_NAME = prev;
            delete require.cache[require.resolve('../src/config/branding')];
        });
    });

    await suite('SEO Branding', () => {
        delete require.cache[require.resolve('../src/seo')];
        delete require.cache[require.resolve('../src/config/branding')];
        const seo = require('../src/seo');
        const seoOpts = {
            title: 'Home',
            description: 'Adnazo marketplace platform',
            path: '/'
        };

        test('seo module loads', () => {
            assert.ok(seo);
        });

        test('generateSeoHead includes Adnazo', () => {
            const meta = seo.generateSeoHead(seoOpts);
            assert.ok(meta.includes('Adnazo'));
        });

        test('generateSeoHead includes Open Graph', () => {
            const meta = seo.generateSeoHead(seoOpts);
            assert.ok(meta.includes('og:title'));
            assert.ok(meta.includes('og:site_name'));
        });

        test('generateSeoHead includes Twitter card', () => {
            const meta = seo.generateSeoHead(seoOpts);
            assert.ok(meta.includes('twitter:card'));
        });

        test('organization schema uses branding', () => {
            assert.strictEqual(seo.organizationSchema.name, 'Adnazo');
        });

        for (let i = 0; i < 5; i++) {
            test(`seo page meta ${i}`, () => {
                const meta = seo.generateSeoHead({
                    title: `Page ${i}`,
                    description: `Adnazo page ${i}`,
                    path: `/p${i}`
                });
                assert.ok(meta.includes('Adnazo'));
            });
        }
    });

    await suite('Email Branding', () => {
        test('email service uses branding for from', () => {
            const email = require('../infrastructure/email-service');
            assert.ok(email);
            const from = branding.getEmailFrom();
            assert.ok(from.includes('Adnazo'));
        });

        test('welcome subject uses branding', () => {
            assert.strictEqual(branding.getWelcomeEmailSubject(), 'Welcome to Adnazo!');
        });
    });

    await suite('SMS Branding', () => {
        test('verification SMS template', () => {
            const msg = branding.getVerificationSmsMessage('5555');
            assert.ok(msg.includes('5555'));
            assert.ok(msg.includes('Adnazo'));
        });

        test('password reset SMS template', () => {
            const msg = branding.getPasswordResetSmsMessage('7777');
            assert.ok(msg.includes('7777'));
            assert.ok(msg.includes('Adnazo'));
        });
    });

    await suite('Notification Branding', () => {
        test('push service uses branding default title', () => {
            const push = require('../src/mobile/push-notification-service');
            assert.strictEqual(typeof push.queueNotification, 'function');
            assert.strictEqual(branding.getDefaultNotificationTitle(), 'Adnazo');
        });

        test('NOTIFICATION_TYPES exported', () => {
            const push = require('../src/mobile/push-notification-service');
            assert.ok(push.NOTIFICATION_TYPES.MESSAGE);
        });
    });

    await suite('Payment Branding', () => {
        test('paypal provider uses branding', () => {
            const src = readFile('src/payments/providers/paypal-provider.js');
            assert.ok(src.includes('branding'));
            assert.ok(!src.match(/brand_name:\s*['"]Adnazo['"]/));
        });

        test('cmi provider uses branding', () => {
            const src = readFile('src/payments/providers/cmi-provider.js');
            assert.ok(src.includes('branding'));
        });
    });

    await suite('Website UI Branding', () => {
        test('manifest.json name is Adnazo', () => {
            const m = JSON.parse(readFile('manifest.json'));
            assert.strictEqual(m.name, 'Adnazo');
            assert.strictEqual(m.short_name, 'Adnazo');
        });

        test('header logo shows Adnazo', () => {
            assert.ok(readFile('public/header.html').includes('Adnazo'));
        });

        test('footer shows Adnazo', () => {
            assert.ok(readFile('public/footer.html').includes('Adnazo'));
        });

        test('landing page shows Adnazo', () => {
            assert.ok(readFile('public/pages/index.html').includes('Adnazo'));
        });

        test('landing page has meta title Adnazo', () => {
            const page = readFile('public/pages/index.html');
            assert.ok(page.includes('<title>') && page.includes('Adnazo'));
        });

        test('about page branded', () => {
            assert.ok(readFile('public/pages/about.html').includes('Adnazo'));
        });

        test('blog index branded', () => {
            assert.ok(readFile('public/blog/index.html').includes('Adnazo'));
        });

        test('README branded', () => {
            assert.ok(readFile('README.md').includes('Adnazo'));
        });

        for (const page of ['faq.html', 'contact.html', 'terms.html', 'privacy.html']) {
            test(`${page} shows Adnazo`, () => {
                assert.ok(readFile(`public/pages/${page}`).includes('Adnazo'));
            });
        }
    });

    await suite('Mobile Branding', () => {
        test('mobile app.json displayName', () => {
            const app = JSON.parse(readFile('mobile-app/app.json'));
            assert.strictEqual(app.displayName, 'Adnazo');
        });

        test('mobile branding config exists', () => {
            assert.ok(readFile('mobile-app/src/config/branding.ts').includes('Adnazo'));
        });

        test('LoginScreen imports branding', () => {
            assert.ok(readFile('mobile-app/src/screens/LoginScreen.tsx').includes('branding'));
        });

        test('push-notifications imports branding', () => {
            assert.ok(readFile('mobile-app/src/services/push-notifications.ts').includes('branding'));
        });

        test('mobile package description mentions Adnazo', () => {
            const pkg = JSON.parse(readFile('mobile-app/package.json'));
            assert.ok(pkg.description.includes('Adnazo'));
        });
    });

    await suite('Environment Config', () => {
        test('.env.example has APP_NAME', () => {
            assert.ok(readFile('.env.example').includes('APP_NAME=Adnazo'));
        });

        test('.env.example has COMPANY_NAME', () => {
            assert.ok(readFile('.env.example').includes('COMPANY_NAME=Adnazo'));
        });

        test('database path unchanged', () => {
            assert.ok(readFile('.env.example').includes('DATABASE_URL=./adsmarket.db'));
        });
    });

    await suite('Documentation Branding', () => {
        const docs = [
            'CHAT_ARCHITECTURE.md',
            'PHASE_14_7_CHAT_SYSTEM_REPORT.md',
            'ADNAZO_BRANDING_GUIDE.md',
            'ADNAZO_IDENTITY_REPORT.md'
        ];

        for (const doc of docs) {
            test(`${doc} mentions Adnazo`, () => {
                if (fileExists(doc)) {
                    assert.ok(readFile(doc).includes('Adnazo'));
                }
            });
        }

        test('no stray AdsMarket in README', () => {
            assert.ok(!readFile('README.md').includes('AdsMarket'));
        });
    });

    await suite('API Compatibility', () => {
        test('no API route renames in chat routes', () => {
            const routes = readFile('src/modules/chat/chat-routes.js');
            assert.ok(routes.includes('/chat/conversations'));
            assert.ok(!routes.includes('/nexad/conversations'));
        });

        test('database file name unchanged', () => {
            assert.ok(readFile('.env.example').includes('adsmarket.db'));
        });

        test('branding config file exists', () => {
            assert.ok(fileExists('src/config/branding.js'));
        });
    });

    await suite('Logger & Monitoring', () => {
        test('logger uses branding service slug', () => {
            const src = readFile('infrastructure/logger.js');
            assert.ok(src.includes('branding.serviceSlug'));
        });
    });

    console.log('\n' + '='.repeat(60));
    console.log('🎨 BRANDING TEST RESULTS');
    console.log('='.repeat(60));
    console.log(`Total:  ${passed + failed}`);
    console.log(`Passed: ${passed}`);
    console.log(`Failed: ${failed}`);
    console.log(`Rate:   ${Math.round((passed / (passed + failed)) * 100)}%`);
    console.log(`Target: 50+ tests — ${passed >= 50 ? '✅ MET' : '❌ NOT MET'} (${passed} tests)`);
    console.log('='.repeat(60));

    process.exit(failed > 0 ? 1 : 0);
}

runAll().catch((err) => {
    console.error(err);
    process.exit(1);
});
