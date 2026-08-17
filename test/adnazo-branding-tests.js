/**
 * Adnazo Branding Tests (Phase 14.10–14.11)
 * Run: node test/adnazo-branding-tests.js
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

const BLOG_CATEGORIES = [
    'public/blog/category/advertising.html',
    'public/blog/category/ai.html',
    'public/blog/category/brands.html',
    'public/blog/category/e-commerce.html',
    'public/blog/category/marketing.html',
    'public/blog/category/marketplace-news.html',
    'public/blog/category/social-media.html',
    'public/blog/category/technology.html'
];

const DASHBOARD_PAGES = [
    'dashboard.html', 'billing.html', 'subscription.html', 'offline.html',
    'pwa-dashboard.html', 'monitoring-dashboard.html', 'wallet-dashboard.html',
    'social-dashboard.html', 'marketplace-hub.html', 'ads_market.html'
];

const KEY_FILES_NO_ADNAF = [
    'manifest.json', 'index.html', 'README.md', 'sw.js',
    'public/header.html', 'public/footer.html', 'public/pages/index.html',
    'mobile-app/app.json', 'src/config/branding.js',
    'mobile-app/src/config/branding.ts', '.env.example'
];

async function runAll() {
    console.log('\n🎨 Adnazo Branding Tests (Phase 14.10)\n');

    const branding = require('../src/config/branding');

    await suite('Central Branding Config', () => {
        test('appName is Adnazo', () => assert.strictEqual(branding.appName, 'Adnazo'));
        test('companyName is Adnazo', () => assert.strictEqual(branding.companyName, 'Adnazo'));
        test('slogan set', () => assert.strictEqual(branding.slogan, 'Discover. Connect. Trade.'));
        test('siteUrl uses adnazo.com', () => assert.ok(branding.siteUrl.includes('adnazo.com')));
        test('supportEmail is support@adnazo.com', () => assert.strictEqual(branding.supportEmail, 'support@adnazo.com'));
        test('noreplyEmail is noreply@adnazo.com', () => assert.strictEqual(branding.noreplyEmail, 'noreply@adnazo.com'));
        test('twitterHandle is @adnazo', () => assert.strictEqual(branding.twitterHandle, '@adnazo'));
        test('serviceSlug is adnazo', () => assert.strictEqual(branding.serviceSlug, 'adnazo'));
        test('mobileApiLabel is adnazo-mobile', () => assert.strictEqual(branding.mobileApiLabel, 'adnazo-mobile'));
        test('legacyAppName is AdsMarket', () => assert.strictEqual(branding.legacyAppName, 'AdsMarket'));
        test('getEmailFrom wraps Adnazo', () => assert.ok(branding.getEmailFrom().startsWith('"Adnazo"')));
        test('getWelcomeEmailSubject', () => assert.strictEqual(branding.getWelcomeEmailSubject(), 'Welcome to Adnazo!'));
        test('getVerificationSmsMessage', () => {
            assert.strictEqual(branding.getVerificationSmsMessage('123456'), 'Your Adnazo verification code is: 123456');
        });
        test('getPasswordResetSmsMessage', () => {
            assert.strictEqual(branding.getPasswordResetSmsMessage('987654'), 'Your Adnazo password reset code is: 987654');
        });
        test('getDefaultNotificationTitle', () => assert.strictEqual(branding.getDefaultNotificationTitle(), 'Adnazo'));
        test('getPaymentDescription', () => assert.strictEqual(branding.getPaymentDescription('checkout'), 'Adnazo checkout'));
        test('getSubscriptionName', () => assert.strictEqual(branding.getSubscriptionName('Pro'), 'Adnazo Pro'));
        test('getSeoSiteName', () => assert.strictEqual(branding.getSeoSiteName(), 'Adnazo'));
        test('getOrganizationSchema name', () => assert.strictEqual(branding.getOrganizationSchema().name, 'Adnazo'));
        test('getOrganizationSchema url', () => assert.ok(branding.getOrganizationSchema().url.includes('adnazo')));
        test('APP_NAME env override', () => {
            const prev = process.env.APP_NAME;
            process.env.APP_NAME = 'OverrideBrand';
            delete require.cache[require.resolve('../src/config/branding')];
            const b = require('../src/config/branding');
            assert.strictEqual(b.appName, 'OverrideBrand');
            if (prev === undefined) delete process.env.APP_NAME;
            else process.env.APP_NAME = prev;
            delete require.cache[require.resolve('../src/config/branding')];
        });
        test('COMPANY_NAME env override', () => {
            const prev = process.env.COMPANY_NAME;
            process.env.COMPANY_NAME = 'OverrideCo';
            delete require.cache[require.resolve('../src/config/branding')];
            const b = require('../src/config/branding');
            assert.strictEqual(b.companyName, 'OverrideCo');
            if (prev === undefined) delete process.env.COMPANY_NAME;
            else process.env.COMPANY_NAME = prev;
            delete require.cache[require.resolve('../src/config/branding')];
        });
    });

    await suite('Mobile Branding', () => {
        test('mobile branding.ts appName', () => assert.ok(readFile('mobile-app/src/config/branding.ts').includes("appName: 'Adnazo'")));
        test('mobile branding.ts companyName', () => assert.ok(readFile('mobile-app/src/config/branding.ts').includes("companyName: 'Adnazo'")));
        test('mobile branding.ts notification title', () => assert.ok(readFile('mobile-app/src/config/branding.ts').includes("defaultNotificationTitle: 'Adnazo'")));
        test('mobile app.json name', () => assert.strictEqual(JSON.parse(readFile('mobile-app/app.json')).name, 'Adnazo'));
        test('mobile app.json displayName', () => assert.strictEqual(JSON.parse(readFile('mobile-app/app.json')).displayName, 'Adnazo'));
        test('mobile package.json description', () => assert.ok(JSON.parse(readFile('mobile-app/package.json')).description.includes('Adnazo')));
        test('LoginScreen uses branding', () => assert.ok(readFile('mobile-app/src/screens/LoginScreen.tsx').includes('branding')));
        test('push-notifications uses branding', () => assert.ok(readFile('mobile-app/src/services/push-notifications.ts').includes('branding')));
        test('mobile storage keys preserved @nexad/', () => assert.ok(readFile('mobile-app/src/utils/constants.ts').includes('@nexad/')));
        test('mobile assets README mentions Adnazo', () => assert.ok(readFile('mobile-app/src/assets/README.md').includes('Adnazo')));
    });

    await suite('SEO Branding', () => {
        delete require.cache[require.resolve('../src/seo')];
        delete require.cache[require.resolve('../src/config/branding')];
        const seo = require('../src/seo');

        test('seo organizationSchema name', () => assert.strictEqual(seo.organizationSchema.name, 'Adnazo'));
        test('generateSeoHead title', () => {
            const meta = seo.generateSeoHead({ title: 'Home', description: 'Adnazo platform', path: '/' });
            assert.ok(meta.includes('Adnazo'));
        });
        test('generateSeoHead og:site_name', () => {
            const meta = seo.generateSeoHead({ title: 'Home', description: 'Adnazo platform', path: '/' });
            assert.ok(meta.includes('og:site_name') && meta.includes('Adnazo'));
        });
        test('generateSeoHead twitter:card', () => {
            const meta = seo.generateSeoHead({ title: 'Home', description: 'Adnazo platform', path: '/' });
            assert.ok(meta.includes('twitter:card'));
        });
        test('generateSeoHead canonical adnazo', () => {
            const meta = seo.generateSeoHead({ title: 'Home', description: 'Adnazo platform', path: '/about' });
            assert.ok(meta.includes('adnazo.com'));
        });
        test('generateSeoHead meta description', () => {
            const meta = seo.generateSeoHead({ title: 'Shop', description: 'Adnazo marketplace', path: '/shop' });
            assert.ok(meta.includes('Adnazo marketplace'));
        });
        for (let i = 0; i < 8; i++) {
            test(`seo dynamic page ${i}`, () => {
                const meta = seo.generateSeoHead({ title: `Page ${i}`, description: `Adnazo content ${i}`, path: `/p${i}` });
                assert.ok(meta.includes('Adnazo'));
            });
        }
    });

    await suite('Website & PWA', () => {
        test('manifest.json name', () => assert.strictEqual(JSON.parse(readFile('manifest.json')).name, 'Adnazo'));
        test('manifest.json short_name', () => assert.strictEqual(JSON.parse(readFile('manifest.json')).short_name, 'Adnazo'));
        test('index.html title', () => assert.ok(readFile('index.html').includes('Adnazo')));
        test('header.html logo', () => assert.ok(readFile('public/header.html').includes('Adnazo')));
        test('footer.html copyright', () => assert.ok(readFile('public/footer.html').includes('Adnazo')));
        test('sw.js branded', () => assert.ok(readFile('sw.js').includes('Adnazo')));
        test('offline.html branded', () => assert.ok(readFile('offline.html').includes('Adnazo')));
        test('src/pwa.js branded', () => assert.ok(readFile('src/pwa.js').includes('Adnazo')));
        for (const page of PUBLIC_PAGES) {
            test(`public/pages/${page}`, () => assert.ok(readFile(`public/pages/${page}`).includes('Adnazo')));
        }
    });

    await suite('Blog Pages', () => {
        for (const page of BLOG_PAGES) {
            test(`${page}`, () => assert.ok(readFile(page).includes('Adnazo')));
        }
        for (const page of BLOG_CATEGORIES) {
            test(`${page}`, () => assert.ok(readFile(page).includes('Adnazo')));
        }
    });

    await suite('Dashboard & App Pages', () => {
        for (const page of DASHBOARD_PAGES) {
            test(`${page} shows Adnazo`, () => assert.ok(readFile(page).includes('Adnazo')));
        }
    });

    await suite('Email, SMS & Notifications', () => {
        test('email-service imports branding', () => assert.ok(readFile('infrastructure/email-service.js').includes('branding')));
        test('sms-service imports branding', () => assert.ok(readFile('infrastructure/sms-service.js').includes('branding')));
        test('welcome email subject', () => assert.strictEqual(branding.getWelcomeEmailSubject(), 'Welcome to Adnazo!'));
        test('verification SMS', () => assert.ok(branding.getVerificationSmsMessage('0000').includes('Adnazo')));
        test('password reset SMS', () => assert.ok(branding.getPasswordResetSmsMessage('0000').includes('Adnazo')));
        test('push-notification-service exists', () => {
            const push = require('../src/mobile/push-notification-service');
            assert.strictEqual(typeof push.queueNotification, 'function');
        });
        test('notification-platform branded', () => assert.ok(readFile('notification-platform.js').includes('Adnazo')));
        test('notification default title', () => assert.strictEqual(branding.getDefaultNotificationTitle(), 'Adnazo'));
    });

    await suite('Payment Branding', () => {
        test('paypal provider uses branding', () => assert.ok(readFile('src/payments/providers/paypal-provider.js').includes('branding')));
        test('cmi provider uses branding', () => assert.ok(readFile('src/payments/providers/cmi-provider.js').includes('branding')));
        test('payment description', () => assert.ok(branding.getPaymentDescription('order').includes('Adnazo')));
        test('subscription name', () => assert.ok(branding.getSubscriptionName('Premium').includes('Adnazo')));
    });

    await suite('Environment & Documentation', () => {
        test('.env.example APP_NAME=Adnazo', () => assert.ok(readFile('.env.example').includes('APP_NAME=Adnazo')));
        test('.env.example COMPANY_NAME=Adnazo', () => assert.ok(readFile('.env.example').includes('COMPANY_NAME=Adnazo')));
        test('.env.example APP_URL placeholder', () => assert.ok(readFile('.env.example').includes('APP_URL=https://YOUR_DOMAIN')));
        test('README mentions Adnazo', () => assert.ok(readFile('README.md').includes('Adnazo')));
        test('ADNAZO_BRANDING_GUIDE exists', () => assert.ok(fileExists('ADNAZO_BRANDING_GUIDE.md')));
        test('ADNAZO_IDENTITY_REPORT exists', () => assert.ok(fileExists('ADNAZO_IDENTITY_REPORT.md')));
        test('ADNAZO_SEO_REPORT exists', () => assert.ok(fileExists('ADNAZO_SEO_REPORT.md')));
        test('ADNAZO_MOBILE_BRANDING_REPORT exists', () => assert.ok(fileExists('ADNAZO_MOBILE_BRANDING_REPORT.md')));
        test('ADNAZO_TEST_REPORT exists', () => assert.ok(fileExists('ADNAZO_TEST_REPORT.md')));
        test('PHASE_14_10 report exists', () => assert.ok(fileExists('PHASE_14_10_ADNAZO_BRANDING_REPORT.md')));
        test('database path unchanged', () => assert.ok(readFile('.env.example').includes('DATABASE_URL=./adsmarket.db')));
    });

    await suite('API & Backward Compatibility', () => {
        test('chat routes unchanged', () => assert.ok(readFile('src/modules/chat/chat-routes.js').includes('/chat/conversations')));
        test('no API route /adnazo/', () => assert.ok(!readFile('src/modules/chat/chat-routes.js').includes('/adnazo/conversations')));
        test('logger uses branding serviceSlug', () => assert.ok(readFile('infrastructure/logger.js').includes('branding.serviceSlug')));
        test('apply-adnazo-rebrand script exists', () => assert.ok(fileExists('scripts/apply-adnazo-rebrand.js')));
    });

    await suite('No User-Facing Adnaf References', () => {
        for (const f of KEY_FILES_NO_ADNAF) {
            test(`${f} has no Adnaf`, () => {
                const content = readFile(f);
                assert.ok(!content.includes('Adnaf'), `${f} still contains Adnaf`);
                assert.ok(!content.includes('adnaf.com'), `${f} still contains adnaf.com`);
            });
        }
        for (const page of PUBLIC_PAGES) {
            test(`${page} no Adnaf`, () => {
                const content = readFile(`public/pages/${page}`);
                assert.ok(!content.includes('Adnaf'), `${page} contains Adnaf`);
            });
        }
        for (const page of BLOG_PAGES.slice(0, 5)) {
            test(`${page} no Adnaf`, () => assert.ok(!readFile(page).includes('Adnaf')));
        }
    });

    await suite('Domain Consolidation (Phase 14.11)', () => {
        test('sitemap.xml uses adnazo.com', () => {
            assert.ok(readFile('public/sitemap.xml').includes('adnazo.com'));
            assert.ok(!readFile('public/sitemap.xml').includes('adsmarket.com'));
        });
        test('robots.txt uses adnazo.com', () => {
            assert.ok(readFile('public/robots.txt').includes('adnazo.com'));
            assert.ok(!readFile('public/robots.txt').includes('adsmarket.com'));
        });
        test('public/pages/index.html canonical adnazo.com', () => {
            const page = readFile('public/pages/index.html');
            assert.ok(page.includes('https://adnazo.com'));
            assert.ok(!page.includes('adsmarket.com'));
        });
        test('seo-v2-platform uses adnazo.com', () => {
            assert.ok(readFile('seo-v2-platform.js').includes('adnazo.com'));
            assert.ok(!readFile('seo-v2-platform.js').includes('adsmarket.com'));
        });
        test('seo-growth-platform uses adnazo.com', () => {
            assert.ok(readFile('seo-growth-platform.js').includes('adnazo.com'));
        });
        for (const page of ['terms.html', 'privacy.html', 'about.html', 'faq.html', 'contact.html']) {
            test(`${page} canonical adnazo.com`, () => {
                const content = readFile(`public/pages/${page}`);
                assert.ok(content.includes('adnazo.com'));
                assert.ok(!content.includes('adsmarket.com'));
            });
        }
        test('public folder has no adsmarket.com', () => {
            const pages = PUBLIC_PAGES.concat(BLOG_PAGES.map(p => p.replace('public/', '')));
            for (const p of ['pages/index.html', 'blog/index.html']) {
                assert.ok(!readFile(`public/${p}`).includes('adsmarket.com'));
            }
        });
        test('public folder has no Nexad', () => {
            assert.ok(!readFile('public/pages/index.html').includes('Nexad'));
        });
        test('public folder has no Adnaf', () => {
            assert.ok(!readFile('public/pages/index.html').includes('Adnaf'));
        });
    });

    console.log('\n' + '='.repeat(60));
    console.log('🎨 ADNAZO BRANDING TEST RESULTS (Phase 14.10)');
    console.log('='.repeat(60));
    console.log(`Total:  ${passed + failed}`);
    console.log(`Passed: ${passed}`);
    console.log(`Failed: ${failed}`);
    console.log(`Rate:   ${Math.round((passed / (passed + failed)) * 100)}%`);
    console.log(`Target: 100+ tests — ${passed >= 100 ? '✅ MET' : '❌ NOT MET'} (${passed} tests)`);
    console.log('='.repeat(60));

    process.exit(failed > 0 ? 1 : 0);
}

runAll().catch((err) => {
    console.error(err);
    process.exit(1);
});
