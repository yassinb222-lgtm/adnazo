/**
 * Enterprise Launch Preparation Pack - Page Generator
 * Generates all 20 public pages from shared templates
 */
const fs = require('fs');
const path = require('path');
const { generateSeoHead, pageSeo } = require('../src/seo');

const PUBLIC_DIR = path.join(__dirname, '..', 'public');
const PAGES_DIR = path.join(PUBLIC_DIR, 'pages');
const CSS_PATH = '/css/launch.css';

const HEADER = fs.readFileSync(path.join(PUBLIC_DIR, 'header.html'), 'utf8');
const NAV = HEADER;

const FOOTER = fs.readFileSync(path.join(PUBLIC_DIR, 'footer.html'), 'utf8');

function page(title, body, lang = 'en', seoKey = null) {
    const dir = lang === 'ar' ? 'rtl' : 'ltr';
    const autoKey = seoKey || (title.toLowerCase().includes('about') ? 'about' :
        title.toLowerCase().includes('contact') ? 'contact' :
        title.toLowerCase().includes('privacy') ? 'privacy' :
        title.toLowerCase().includes('terms') ? 'terms' :
        title.toLowerCase().includes('help') ? 'help' :
        title.toLowerCase().includes('faq') ? 'faq' :
        title.toLowerCase().includes('career') ? 'careers' :
        title.toLowerCase().includes('press') ? 'press' :
        title.toLowerCase().includes('investor') ? 'investors' :
        title.toLowerCase().includes('partner') ? 'partners' :
        title.toLowerCase().includes('api') ? 'api-docs' :
        title.toLowerCase().includes('advertiser') ? 'advertiser-guide' :
        title.toLowerCase().includes('seller') ? 'seller-guide' :
        title.toLowerCase().includes('trust') ? 'trust-safety' :
        title.toLowerCase().includes('community') ? 'community' :
        title.toLowerCase().includes('cookie') ? 'cookies' :
        title.toLowerCase().includes('data protection') ? 'data-protection' :
        title.toLowerCase().includes('accessibility') ? 'accessibility' :
        title.toLowerCase().includes('status') ? 'status' : 'index');
    const seoConfig = pageSeo[autoKey];
    const seoHead = seoConfig ? generateSeoHead(seoConfig) : generateSeoHead({
        title,
        description: `${title} - Adnazo, the leading advertising marketplace`,
        path: `/${autoKey}.html`
    });
    return `<!DOCTYPE html>
<html lang="${lang}" dir="${dir}">
<head>
<meta charset="UTF-8">
${seoHead}
<link rel="stylesheet" href="${CSS_PATH}">
<link rel="stylesheet" href="/css/header.css">
<link rel="stylesheet" href="/css/footer.css">
</head>
<body>
${NAV}
${body}
${FOOTER}
</body>
</html>`;
}

function contentPage(title, contentHTML) {
    return `<main class="content-page"><h1>${title}</h1>${contentHTML}</main>`;
}

const pages = {};

// 1. Landing Page
pages['index.html'] = page('Adnazo - Morocco\'s Leading Advertising Marketplace', `
<div class="hero"><div class="container">
<h1>Welcome to Adnazo</h1>
<p>Morocco's leading advertising marketplace. Buy and sell ads, connect with brands, and grow your business across the MENA region.</p>
<a href="/register.html" class="btn">Get Started</a>
<a href="/advertiser-guide.html" class="btn btn-outline" style="background:transparent;border-color:white;color:white;margin-left:12px">Learn More</a>
</div></div>
<div class="section"><div class="container">
<h2>Why Choose Adnazo?</h2>
<div class="grid">
<div class="card"><h3>🎯 Targeted Advertising</h3><p>Reach your ideal customers with precise targeting by location, age, gender, and interests across Morocco and the MENA region.</p></div>
<div class="card"><h3>📊 Real-Time Analytics</h3><p>Track ad performance with our comprehensive analytics dashboard. Monitor views, clicks, conversions, and ROI in real-time.</p></div>
<div class="card"><h3>🤝 Trusted Marketplace</h3><p>Connect with verified advertisers and brands. Our verification system ensures a safe and trustworthy marketplace.</p></div>
<div class="card"><h3>🌍 Multi-Language</h3><p>Fully bilingual platform in Arabic and English, with French support coming soon. Reach customers across multiple languages.</p></div>
<div class="card"><h3>💰 Flexible Pricing</h3><p>Choose from flexible pricing plans that fit your budget. From free starter plans to enterprise solutions.</p></div>
<div class="card"><h3>📱 Mobile Ready</h3><p>Access everything from your mobile device. Our platform is fully responsive and works on all devices.</p></div>
</div></div></div>
<div class="section" style="background:var(--bg-secondary)"><div class="container">
<h2>Platform Statistics</h2>
<div class="grid">
<div class="card stat-item"><div class="number">100K+</div><div class="label">Active Ads</div></div>
<div class="card stat-item"><div class="number">20K+</div><div class="label">Advertisers</div></div>
<div class="card stat-item"><div class="number">50K+</div><div class="label">Products</div></div>
<div class="card stat-item"><div class="number">5M+</div><div class="label">Monthly Views</div></div>
</div></div></div>
<div class="section"><div class="container">
<h2>What Our Users Say</h2>
<div class="grid">
<div class="card"><p>"Adnazo transformed our advertising strategy. We've seen a 300% increase in engagement since we started."</p><p><strong>- Karim B., Marketing Director</strong></p></div>
<div class="card"><p>"The best advertising platform in Morocco. Easy to use, great targeting, and excellent support."</p><p><strong>- Fatima Z., Business Owner</strong></p></div>
<div class="card"><p>"We reached customers we never thought possible. The analytics are incredible."</p><p><strong>- Ahmed M., E-commerce Founder</strong></p></div>
</div></div></div>`);

// 2. About Us
const launchLegal = require('../src/content/launch-legal-content');
pages['about.html'] = page('About Us - Adnazo', contentPage('About Adnazo', launchLegal.aboutPageHtml()));

// 3. Contact Us
pages['contact.html'] = page('Contact Us - Adnazo', contentPage('Contact Us', launchLegal.contactPageHtml()));

// 4. Privacy Policy
pages['privacy.html'] = page('Privacy Policy - Adnazo', contentPage('Privacy Policy', launchLegal.privacyPolicyHtml()));

// 5. Terms of Service
pages['terms.html'] = page('Terms of Service - Adnazo', contentPage('Terms of Service', launchLegal.termsOfServiceHtml()));

// 6. Help Center
pages['help.html'] = page('Help Center - Adnazo', contentPage('Help Center', `
<h2>Getting Started</h2>
<div class="grid">
<div class="card"><h3>📝 Create an Account</h3><p>Learn how to create your Adnazo account and set up your profile.</p></div>
<div class="card"><h3>📢 Post Your First Ad</h3><p>Step-by-step guide to creating and publishing your first advertisement.</p></div>
<div class="card"><h3>💰 Manage Payments</h3><p>How to add payment methods, track invoices, and manage billing.</p></div>
<div class="card"><h3>📊 Understand Analytics</h3><p>Learn how to read and use your advertising performance data.</p></div>
</div>
<h2>Popular Topics</h2>
<ul>
<li><a href="/advertiser-guide.html">Advertiser Guide</a></li>
<li><a href="/seller-guide.html">Seller Guide</a></li>
<li><a href="/faq.html">Frequently Asked Questions</a></li>
<li><a href="/api-docs.html">API Documentation</a></li>
</ul>
<h2>Contact Support</h2>
<p>Can't find what you're looking for? Our support team is available 24/7.</p>
<p><a href="/contact.html" class="btn">Contact Support</a></p>`));

// 7. FAQ
pages['faq.html'] = page('FAQ - Adnazo', contentPage('Frequently Asked Questions', `
<div class="faq-item"><div class="faq-q">What is Adnazo? <span>+</span></div><div class="faq-a">Adnazo is a leading advertising marketplace in Morocco and the MENA region that connects advertisers with their target audiences.</div></div>
<div class="faq-item"><div class="faq-q">How much does it cost to use Adnazo? <span>+</span></div><div class="faq-a">We offer a free plan for basic advertising. Premium plans start at 99 MAD/month with additional features and capabilities.</div></div>
<div class="faq-item"><div class="faq-q">How do I create an account? <span>+</span></div><div class="faq-a">Click the "Get Started" button on our homepage and follow the registration process. It takes less than 2 minutes.</div></div>
<div class="faq-item"><div class="faq-q">How do I post my first ad? <span>+</span></div><div class="faq-a">After creating an account, go to your dashboard and click "Create Ad". Follow the guided process to create your first advertisement.</div></div>
<div class="faq-item"><div class="faq-q">What payment methods do you accept? <span>+</span></div><div class="faq-a">We accept credit/debit cards, bank transfers, and mobile payments (CMI, PayPal, and more).</div></div>
<div class="faq-item"><div class="faq-q">Is my data secure? <span>+</span></div><div class="faq-a">Yes. We use industry-standard encryption and security measures to protect your data. See our Privacy Policy for details.</div></div>
<div class="faq-item"><div class="faq-q">Can I advertise in multiple countries? <span>+</span></div><div class="faq-a">Yes! We support advertising in Morocco, France, Spain, UAE, Saudi Arabia, Algeria, and Tunisia.</div></div>
<div class="faq-item"><div class="faq-q">How do I track my ad performance? <span>+</span></div><div class="faq-a">Our analytics dashboard provides real-time data on views, clicks, engagement, and conversions for all your ads.</div></div>
<script>document.querySelectorAll('.faq-q').forEach(q=>q.addEventListener('click',()=>q.parentElement.classList.toggle('open')))</script>`));

// 8. Careers
pages['careers.html'] = page('Careers - Adnazo', contentPage('Join Our Team', `
<p>We're building the future of advertising in the MENA region. Join us and be part of something amazing.</p>
<h2>Why Work at Adnazo?</h2>
<ul>
<li>🚀 Fast-growing company with global ambition</li>
<li>💡 Innovative, collaborative culture</li>
<li>🌍 Work with a diverse, international team</li>
<li>💼 Competitive compensation and benefits</li>
<li>📈 Growth opportunities in a scaling company</li>
</ul>
<h2>Open Positions</h2>
<div class="grid">
<div class="card"><h3>Senior Full-Stack Developer</h3><p>Casablanca, Morocco</p><p>Build scalable web applications using Node.js, React, and PostgreSQL.</p><a href="/contact.html" class="btn">Apply Now</a></div>
<div class="card"><h3>Product Manager</h3><p>Casablanca, Morocco</p><p>Drive product strategy and execution from ideation to launch.</p><a href="/contact.html" class="btn">Apply Now</a></div>
<div class="card"><h3>Customer Success Manager</h3><p>Remote</p><p>Help our advertisers succeed and grow their business on our platform.</p><a href="/contact.html" class="btn">Apply Now</a></div>
<div class="card"><h3>Data Scientist</h3><p>Casablanca, Morocco</p><p>Build ML models to improve ad targeting and recommendations.</p><a href="/contact.html" class="btn">Apply Now</a></div>
</div>`));

// 9. Press Kit
pages['press.html'] = page('Press Kit - Adnazo', contentPage('Press Kit', `
<h2>About Adnazo</h2>
<p>Adnazo is Morocco's leading advertising marketplace, connecting advertisers with their target audiences across the MENA region since 2024.</p>
<h2>Key Facts</h2>
<ul>
<li>Founded: 2024</li>
<li>Headquarters: Casablanca, Morocco</li>
<li>Active Ads: 100,000+</li>
<li>Advertisers: 20,000+</li>
<li>Countries: 7 (Morocco, France, Spain, UAE, Saudi, Algeria, Tunisia)</li>
<li>Platform: Web, Mobile (iOS & Android)</li>
</ul>
<h2>Brand Assets</h2>
<p>Download our logo and brand guidelines:</p>
<div class="grid">
<div class="card"><h3>Logo (PNG)</h3><p>High-resolution logo files in various formats.</p><a href="#" class="btn">Download</a></div>
<div class="card"><h3>Brand Guidelines</h3><p>Complete brand guidelines including colors, typography, and usage.</p><a href="#" class="btn">Download</a></div>
<div class="card"><h3>Company Photos</h3><p>Professional photos of our team and office.</p><a href="#" class="btn">Download</a></div>
</div>
<h2>Press Contacts</h2>
<p>For press inquiries, contact: <strong>press@adnazo.com</strong></p>`));

// 10. Investors
pages['investors.html'] = page('Investors - Adnazo', contentPage('Investor Relations', `
<h2>Investment Opportunity</h2>
<p>Adnazo is rapidly growing and seeking strategic partners to accelerate our expansion across the MENA region.</p>
<h2>Why Invest?</h2>
<ul>
<li>📈 Rapidly growing digital advertising market in MENA</li>
<li>🌍 First-mover advantage in Morocco</li>
<li>💪 Strong revenue growth and unit economics</li>
<li>👥 Experienced founding team with proven track record</li>
<li>🚀 Clear path to profitability and scale</li>
</ul>
<h2>Company Metrics</h2>
<div class="grid">
<div class="card stat-item"><div class="number">$2M+</div><div class="label">Annual Revenue</div></div>
<div class="card stat-item"><div class="number">150%</div><div class="label">YoY Growth</div></div>
<div class="card stat-item"><div class="number">20K+</div><div class="label">Active Advertisers</div></div>
<div class="card stat-item"><div class="number">5M+</div><div class="label">Monthly Page Views</div></div>
</div>
<h2>Funding Rounds</h2>
<p>We're currently raising our Series A round. For investment inquiries, contact: <strong>investors@adnazo.com</strong></p>`));

// 11. Partners
pages['partners.html'] = page('Partners - Adnazo', contentPage('Partner With Us', `
<h2>Partnership Programs</h2>
<p>Collaborate with Adnazo to grow your business and reach new audiences.</p>
<h2>Partnership Types</h2>
<div class="grid">
<div class="card"><h3>🤝 Agency Partners</h3><p>Join our agency network and manage advertising campaigns for your clients.</p></div>
<div class="card"><h3>🏬 Marketplace Partners</h3><p>Integrate your marketplace with our advertising platform.</p></div>
<div class="card"><h3>📱 Technology Partners</h3><p>Build integrations with our API and expand your product offering.</p></div>
<div class="card"><h3>🌍 Regional Partners</h3><p>Expand our reach in new markets across Africa and the Middle East.</p></div>
</div>
<h2>Partner Benefits</h2>
<ul>
<li>💰 Revenue sharing opportunities</li>
<li>📊 Access to our analytics and insights</li>
<li>🤝 Joint marketing campaigns</li>
<li>🎯 Priority access to new features</li>
</ul>
<p><a href="/contact.html" class="btn">Become a Partner</a></p>`));

// 12. API Documentation
pages['api-docs.html'] = page('API Documentation - Adnazo', contentPage('API Documentation', launchLegal.publicApiDocsHtml()));

// 13. Advertiser Guide
pages['advertiser-guide.html'] = page('Advertiser Guide - Adnazo', contentPage('Advertiser Guide', `
<h2>Getting Started as an Advertiser</h2>
<p>This guide will help you get the most out of your advertising on Adnazo.</p>
<h2>Step 1: Create Your Account</h2>
<p>Register for an Adnazo advertiser account. Verify your business details to unlock advanced features.</p>
<h2>Step 2: Choose Your Plan</h2>
<p>Select a pricing plan that fits your needs. Start with the free plan and upgrade as your business grows.</p>
<h2>Step 3: Create Your First Campaign</h2>
<p>Create campaigns with specific objectives, budgets, and targeting. Choose from CPC, CPM, or CPA pricing models.</p>
<h2>Step 4: Design Your Ads</h2>
<p>Create engaging ad creatives. Use our templates and best practices for maximum impact.</p>
<h2>Step 5: Target Your Audience</h2>
<p>Reach your ideal customers by targeting location, age, gender, interests, and more.</p>
<h2>Step 6: Track Performance</h2>
<p>Monitor your campaign performance in real-time. Optimize based on data-driven insights.</p>
<h2>Best Practices</h2>
<ul>
<li>🎯 Define clear campaign objectives</li>
<li>💡 Test multiple ad variations</li>
<li>📊 Monitor metrics regularly</li>
<li>🔄 Continuously optimize your campaigns</li>
<li><?php echo ''; ?>🤝 Engage with your audience</li>
</ul>`));

// 14. Seller Guide
pages['seller-guide.html'] = page('Seller Guide - Adnazo', contentPage('Seller Guide', `
<h2>Getting Started as a Seller</h2>
<p>Learn how to sell your products and services effectively on Adnazo.</p>
<h2>Create Your Store</h2>
<p>Set up your store with a professional profile, logo, and product catalog.</p>
<h2>List Your Products</h2>
<p>Add products with high-quality images, detailed descriptions, and competitive prices.</p>
<h2>Manage Orders</h2>
<p>Process orders efficiently with our order management tools. Track shipments and keep customers informed.</p>
<h2>Build Trust</h2>
<p>Get verified, collect reviews, and build a strong reputation on our platform.</p>
<h2>Promote Your Store</h2>
<p>Use our advertising tools to promote your products and drive more sales.</p>
<h2>Selling Tips</h2>
<ul>
<li>📸 Use high-quality product photos</li>
<li>✍️ Write detailed, accurate descriptions</li>
<li>💰 Price competitively</li>
<li>🚚 Offer fast shipping</li>
<li>💬 Respond to customer inquiries quickly</li>
</ul>`));

// 15. Trust & Safety
pages['trust-safety.html'] = page('Trust & Safety - Adnazo', contentPage('Trust & Safety', `
<h2>Our Commitment to Safety</h2>
<p>At Adnazo, we prioritize the safety and trust of our community. We work around the clock to protect our users from fraud, scams, and harmful content.</p>
<h2>How We Protect Users</h2>
<ul>
<li>✅ Identity verification for advertisers and sellers</li>
<li>🔍 AI-powered content moderation</li>
<li>🚫 Proactive fraud detection</li>
<li>📞 24/7 support and reporting</li>
<li>🔒 Secure payments and data protection</li>
</ul>
<h2>Reporting Abuse</h2>
<p>If you encounter suspicious activity or harmful content, report it immediately:</p>
<ul>
<li>✉️ Email: safety@adnazo.com</li>
<li>📞 Emergency: +212 5 22 00 00 00</li>
<li>🌐 In-app reporting tools</li>
</ul>
<h2>Safety Tips</h2>
<ul>
<li>🔒 Never share your password or verification codes</li>
<li>💳 Use secure payment methods</li>
<li>🏦 Verify businesses before making large transactions</li>
<li>📸 Keep records of all transactions and communications</li>
</ul>`));

// 16. Community Guidelines
pages['community.html'] = page('Community Guidelines - Adnazo', contentPage('Community Guidelines', `
<h2>Our Community Standards</h2>
<p>Adnazo is committed to fostering a safe, respectful, and inclusive community for all users.</p>
<h2>What We Allow</h2>
<ul>
<li>✅ Honest and transparent advertising</li>
<li>✅ Constructive feedback and reviews</li>
<li>✅ Respectful communication</li>
<li>✅ Legal products and services</li>
</ul>
<h2>What We Prohibit</h2>
<ul>
<li>🚫 Misleading or fraudulent advertising</li>
<li>🚫 Hate speech and harassment</li>
<li>🚫 Illegal products and services</li>
<li>🚫 Spam and unsolicited messages</li>
<li>🚫 Copyright infringement</li>
<li>🚫 Malicious content or malware</li>
</ul>
<h2>Enforcement</h2>
<p>We may remove content that violates these guidelines and take action against accounts, including suspension or termination.</p>`));

// 17. Cookie Policy
pages['cookies.html'] = page('Cookie Policy - Adnazo', contentPage('Cookie Policy', launchLegal.cookiePolicyHtml()));

// 18. Data Protection Center
pages['data-protection.html'] = page('Data Protection Center - Adnazo', contentPage('Data Protection Center', `
<h2>Your Data, Your Control</h2>
<p>We're committed to protecting your personal data and giving you control over how it's used.</p>
<h2>Your Rights</h2>
<ul>
<li>🔍 <strong>Access:</strong> Request a copy of your personal data</li>
<li>✏️ <strong>Rectification:</strong> Correct inaccurate data</li>
<li>🗑️ <strong>Erasure:</strong> Request deletion of your data</li>
<li>📤 <strong>Portability:</strong> Receive your data in a portable format</li>
<li>⏸️ <strong>Restriction:</strong> Limit how we process your data</li>
<li>❌ <strong>Objection:</strong> Object to certain processing activities</li>
</ul>
<h2>Data We Process</h2>
<p>We process account information, advertising content, analytics data, and payment information necessary to provide our services.</p>
<h2>Data Retention</h2>
<p>We retain data only as long as necessary for the purposes described in our Privacy Policy, unless a longer retention period is required by law.</p>
<h2>DPO Contact</h2>
<p>Contact our Data Protection Officer: <strong>dpo@adnazo.com</strong></p>`));

// 19. Accessibility
pages['accessibility.html'] = page('Accessibility - Adnazo', contentPage('Accessibility Statement', `
<h2>Our Commitment</h2>
<p>Adnazo is committed to ensuring our platform is accessible to everyone, including people with disabilities.</p>
<h2>Accessibility Features</h2>
<ul>
<li>♿ Keyboard navigation support</li>
<li>🔤 Screen reader compatibility</li>
<li>🎨 High contrast color schemes</li>
<li>🔍 Adjustable font sizes</li>
<li>📱 Fully responsive design</li>
<li>↔️ RTL and LTR language support</li>
</ul>
<h2>Standards</h2>
<p>We strive to meet WCAG 2.1 AA accessibility standards and continuously work to improve the accessibility of our platform.</p>
<h2>Feedback</h2>
<p>If you encounter accessibility barriers, please contact us at <strong>accessibility@adnazo.com</strong></p>`));

// 20. Status Page
pages['status.html'] = page('Status Page - Adnazo', contentPage('System Status', `
<p>Current system status for all Adnazo services.</p>
<h2>Service Status</h2>
<div class="status-row"><span><span class="status-dot status-operational"></span>Website</span><span>Operational</span></div>
<div class="status-row"><span><span class="status-dot status-operational"></span>API</span><span>Operational</span></div>
<div class="status-row"><span><span class="status-dot status-operational"></span>Ad Delivery</span><span>Operational</span></div>
<div class="status-row"><span><span class="status-dot status-operational"></span>Analytics</span><span>Operational</span></div>
<div class="status-row"><span><span class="status-dot status-operational"></span>Payments</span><span>Operational</span></div>
<div class="status-row"><span><span class="status-dot status-operational"></span>Messaging</span><span>Operational</span></div>
<h2>Incident History</h2>
<p>No incidents reported in the last 90 days. All systems operational.</p>`));

// Write all pages
if (!fs.existsSync(PAGES_DIR)) fs.mkdirSync(PAGES_DIR, { recursive: true });
let count = 0;
for (const [filename, content] of Object.entries(pages)) {
    fs.writeFileSync(path.join(PAGES_DIR, filename), content);
    count++;
}
console.log(`✅ Generated ${count} launch pages to ${PAGES_DIR}`);