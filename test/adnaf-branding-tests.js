/**
 * Adnaf Branding Tests (Phase 14.9 — Task 7)
 * Run: node test/adnaf-branding-tests.js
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

const PUBLIC_PAGES = [
    'index.html', 'about.html', 'faq.html', 'contact.html', 'terms.html',
    'privacy.html', 'help.html', 'careers.html', 'press.html', 'partners.html',
    'investors.html', 'community.html', 'cookies.html', 'status.html',
    'seller-guide.html', 'advertiser-guide.html', 'accessibility.html',
    'data-protection.html', 'trust-safety.html', 'api-docs.html'
];

const BLOG_PAGES = [
    'public/blog/index.html',
    'public/blog/ai-in-advertising.html',
    'public/blog/building-strong-brands.html',
    'public/blog/content-marketing-strategy.html',
    'public/blog/ecommerce-growth-guide.html',
    'public/blog/marketplace-news-2025.html',
    'public/blog/mastering-social-media-marketing.html',
    'public/blog/tech-tools-for-marketers.html',
    'public/blog/top-10-advertising-strategies-2025.html'
];

async function runAll() {
    console.log('\n🎨 Adnaf Branding Tests (Phase 14.9)\n');

    const branding = require('../src/config/branding');

    await suite('Central Branding Config', () => {
        test('appName is Adnaf', () => {
            assert.strictEqual(branding.appName, 'Adnaf');
        });

        test('companyName is Adnaf', () => {
            assert.strictEqual(branding.companyName, 'Adnaf');
        });

        test('slogan is Discover. Connect. Trade.', () => {
            assert.strictEqual(branding.slogan, 'Discover. Connect. Trade.');
        });

        test('siteUrl is adnaf.com', () => {
            assert.strictEqual(branding.siteUrl, 'https://adnaf.com');
        });

        test('supportEmail is support@adnaf.com', () => {
            assert.strictEqual(branding.supportEmail, 'support@adnaf.com');
        });

        test('noreplyEmail is noreply@adnaf.com', () => {
            assert.strictEqual(branding.noreplyEmail, 'noreply@adnaf.com');
        });

        test('twitterHandle is @adnaf', () => {
            assert.strictEqual(branding.twitterHandle, '@adnaf');
        });

        test('serviceSlug is adnaf', () => {
            assert.strictEqual(branding.serviceSlug, 'adnaf');
        });

        test('mobileApiLabel is adnaf-mobile', () => {
            assert.strictEqual(branding.mobileApiLabel, 'adnaf-mobile');
        });

        test('legacyAppName is AdsMarket', () => {
            assert.strictEqual(branding.legacyAppName, 'AdsMarket');
        });

        test('getEmailFrom wraps Adnaf', () => {
            assert.ok(branding.getEmailFrom().startsWith('"Adnaf"'));
        });

        test('getWelcomeEmailSubject', () => {
            assert.strictEqual(branding.getWelcomeEmailSubject(), 'Welcome to Adnaf!');
        });

        test('getVerificationSmsMessage', () => {
            assert.strictEqual(
                branding.getVerificationSmsMessage('123456'),
                'Your Adnaf verification code is: 123456'
            );
        });

        test('getPasswordResetSmsMessage', () => {
            assert.strictEqual(
                branding.getPasswordResetSmsMessage('987654'),
                'Your Adnaf password reset code is: 987654'
            );
        });

        test('getDefaultNotificationTitle', () => {
            assert.strictEqual(branding.getDefaultNotificationTitle(), 'Adnaf');
        });

        test('getPaymentDescription', () => {
            assert.strictEqual(branding.getPaymentDescription('checkout'), 'Adnaf checkout');
        });

        test('getSubscriptionName', () => {
            assert.strictEqual(branding.getSubscriptionName('Pro'), 'Adnaf Pro');
        });

        test('getSeoSiteName', () => {
            assert.strictEqual(branding.getSeoSiteName(), 'Adnaf');
        });

        test('getOrganizationSchema name', () => {
            assert.strictEqual(branding.getOrganizationSchema().name, 'Adnaf');
        });

        test('getOrganizationSchema url', () => {
            assert.ok(branding.getOrganizationSchema().url.includes('adnaf.com'));
        });
    });

    await suite('Mobile Branding Config', () => {
        test('mobile branding.ts appName', () => {
            assert.ok(readFile('mobile-app/src/config/branding.ts').includes("appName: 'Adnaf'"));
        });

        test('mobile branding.ts companyName', () => {
            assert.ok(readFile('mobile-app/src/config/branding.ts').includes("companyName: 'Adnaf'"));
        });

        test('mobile branding.ts notification title', () => {
            assert.ok(readFile('mobile-app/src/config/branding.ts').includes("defaultNotificationTitle: 'Adnaf'"));
        });

        test('mobile app.json name', () => {
            const app = JSON.parse(readFile('mobile-app/app.json'));
            assert.strictEqual(app.name, 'Adnaf');
        });

        test('mobile app.json displayName', () => {
            const app = JSON.parse(readFile('mobile-app/app.json'));
            assert.strictEqual(app.displayName, 'Adnaf');
        });

        test('mobile package.json description', () => {
            const pkg = JSON.parse(readFile('mobile-app/package.json'));
            assert.ok(pkg.description.includes('Adnaf'));
        });

        test('LoginScreen uses branding', () => {
            assert.ok(readFile('mobile-app/src/screens/LoginScreen.tsx').includes('branding'));
        });

        test('push-notifications uses branding', () => {
            assert.ok(readFile('mobile-app/src/services/push-notifications.ts').includes('branding'));
        });
    });

    await suite('SEO Branding', () => {
        delete require.cache[require.resolve('../src/seo')];
        delete require.cache[require.resolve('../src/config/branding')];
        const seo = require('../src/seo');

        test('seo organizationSchema name', () => {
            assert.strictEqual(seo.organizationSchema.name, 'Adnaf');
        });

        test('generateSeoHead title tag', () => {
            const meta = seo.generateSeoHead({ title: 'Home', description: 'Adnaf platform', path: '/' });
            assert.ok(meta.includes('Adnaf'));
        });

        test('generateSeoHead og:site_name', () => {
            const meta = seo.generateSeoHead({ title: 'Home', description: 'Adnaf platform', path: '/' });
            assert.ok(meta.includes('og:site_name'));
            assert.ok(meta.includes('Adnaf'));
        });

        test('generateSeoHead twitter:card', () => {
            const meta = seo.generateSeoHead({ title: 'Home', description: 'Adnaf platform', path: '/' });
            assert.ok(meta.includes('twitter:card'));
        });

        test('generateSeoHead canonical url', () => {
            const meta = seo.generateSeoHead({ title: 'Home', description: 'Adnaf platform', path: '/about' });
            assert.ok(meta.includes('adnaf.com'));
        });

        for (let i = 0; i < 5; i++) {
            test(`seo dynamic page ${i}`, () => {
                const meta = seo.generateSeoHead({
                    title: `Page ${i}`,
                    description: `Adnaf content ${i}`,
                    path: `/page-${i}`
                });
                assert.ok(meta.includes('Adnaf'));
            });
        }
    });

    await suite('Website & PWA Branding', () => {
        test('manifest.json name', () => {
            const m = JSON.parse(readFile('manifest.json'));
            assert.strictEqual(m.name, 'Adnaf');
        });

        test('manifest.json short_name', () => {
            const m = JSON.parse(readFile('manifest.json'));
            assert.strictEqual(m.short_name, 'Adnaf');
        });

        test('index.html title', () => {
            assert.ok(readFile('index.html').includes('Adnaf'));
        });

        test('header.html logo', () => {
            assert.ok(readFile('public/header.html').includes('Adnaf'));
        });

        test('footer.html copyright', () => {
            assert.ok(readFile('public/footer.html').includes('Adnaf'));
        });

        test('sw.js branded', () => {
            assert.ok(readFile('sw.js').includes('Adnaf'));
        });

        test('offline.html branded', () => {
            assert.ok(readFile('offline.html').includes('Adnaf'));
        });

        for (const page of PUBLIC_PAGES) {
            test(`public/pages/${page} shows Adnaf`, () => {
                const content = readFile(`public/pages/${page}`);
                assert.ok(content.includes('Adnaf'), `${page} missing Adnaf`);
            });
        }
    });

    await suite('Blog Branding', () => {
        for (const page of BLOG_PAGES) {
            test(`${page} shows Adnaf`, () => {
                assert.ok(readFile(page).includes('Adnaf'));
            });
        }
    });

    await suite('Email & SMS Branding', () => {
        test('email-service imports branding', () => {
            assert.ok(readFile('infrastructure/email-service.js').includes('branding'));
        });

        test('sms-service imports branding', () => {
            assert.ok(readFile('infrastructure/sms-service.js').includes('branding'));
        });

        test('welcome email subject', () => {
            assert.strictEqual(branding.getWelcomeEmailSubject(), 'Welcome to Adnaf!');
        });

        test('verification SMS contains Adnaf', () => {
            assert.ok(branding.getVerificationSmsMessage('0000').includes('Adnaf'));
        });

        test('password reset SMS contains Adnaf', () => {
            assert.ok(branding.getPasswordResetSmsMessage('0000').includes('Adnaf'));
        });
    });

    await suite('Notification & Payment Branding', () => {
        test('push-notification-service exists', () => {
            const push = require('../src/mobile/push-notification-service');
            assert.strictEqual(typeof push.queueNotification, 'function');
        });

        test('notification-platform branded', () => {
            assert.ok(readFile('notification-platform.js').includes('Adnaf'));
        });

        test('paypal provider uses branding', () => {
            assert.ok(readFile('src/payments/providers/paypal-provider.js').includes('branding'));
        });

        test('cmi provider uses branding', () => {
            assert.ok(readFile('src/payments/providers/cmi-provider.js').includes('branding'));
        });
    });

    await suite('Environment & Documentation', () => {
        test('.env.example APP_NAME=Adnaf', () => {
            assert.ok(readFile('.env.example').includes('APP_NAME=Adnaf'));
        });

        test('.env.example COMPANY_NAME=Adnaf', () => {
            assert.ok(readFile('.env.example').includes('COMPANY_NAME=Adnaf'));
        });

        test('.env.example APP_URL adnaf.com', () => {
            assert.ok(readFile('.env.example').includes('APP_URL=https://adnaf.com'));
        });

        test('README mentions Adnaf', () => {
            assert.ok(readFile('README.md').includes('Adnaf'));
        });

        test('ADNAF_BRANDING_GUIDE exists', () => {
            assert.ok(fileExists('ADNAF_BRANDING_GUIDE.md'));
            assert.ok(readFile('ADNAF_BRANDING_GUIDE.md').includes('Adnaf Brand Identity Operational'));
        });

        test('ADNAF_IDENTITY_REPORT exists', () => {
            assert.ok(fileExists('ADNAF_IDENTITY_REPORT.md'));
        });

        test('ADNAF_SEO_REPORT exists', () => {
            assert.ok(fileExists('ADNAF_SEO_REPORT.md'));
        });

        test('ADNAF_MOBILE_BRANDING_REPORT exists', () => {
            assert.ok(fileExists('ADNAF_MOBILE_BRANDING_REPORT.md'));
        });

        test('PHASE_14_9 report exists', () => {
            assert.ok(fileExists('PHASE_14_9_ADNAF_REBRANDING_REPORT.md'));
            assert.ok(readFile('PHASE_14_9_ADNAF_REBRANDING_REPORT.md').includes('Adnaf Brand Identity Operational'));
        });
    });

    await suite('API & Backward Compatibility', () => {
        test('chat routes unchanged', () => {
            const routes = readFile('src/modules/chat/chat-routes.js');
            assert.ok(routes.includes('/chat/conversations'));
        });

        test('database path adsmarket.db', () => {
            assert.ok(readFile('.env.example').includes('DATABASE_URL=./adsmarket.db'));
        });

        test('mobile storage keys preserved @nexad/', () => {
            assert.ok(readFile('mobile-app/src/utils/constants.ts').includes('@nexad/'));
        });

        test('no API route /adnaf/', () => {
            const routes = readFile('src/modules/chat/chat-routes.js');
            assert.ok(!routes.includes('/adnaf/conversations'));
        });

        test('logger uses branding serviceSlug', () => {
            assert.ok(readFile('infrastructure/logger.js').includes('branding.serviceSlug'));
        });
    });

    await suite('No User-Facing Nexad References', () => {
        const checkFiles = [
            'manifest.json', 'index.html', 'README.md',
            'public/header.html', 'public/footer.html',
            'public/pages/index.html', 'mobile-app/app.json',
            'src/config/branding.js', 'mobile-app/src/config/branding.ts',
            '.env.example'
        ];

        for (const f of checkFiles) {
            test(`${f} has no Nexad`, () => {
                const content = readFile(f);
                assert.ok(!content.includes('Nexad'), `${f} still contains Nexad`);
                assert.ok(!content.includes('nexad.com'), `${f} still contains nexad.com`);
            });
        }

        test('public pages batch — no Nexad', () => {
            for (const page of PUBLIC_PAGES.slice(0, 5)) {
                const content = readFile(`public/pages/${page}`);
                assert.ok(!content.includes('Nexad'), `${page} contains Nexad`);
            }
        });
    });

    console.log('\n' + '='.repeat(60));
    console.log('🎨 ADNAF BRANDING TEST RESULTS (Phase 14.9)');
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
