/**
 * Launch Legal & Company Page Content — Phase 6
 *
 * Production-ready HTML sections driven by src/config/company.js.
 */
const company = require('../config/company');

const updated = new Date().toISOString().slice(0, 10);

function privacyPolicyHtml() {
  const c = company;
  return `
<p><strong>Last updated:</strong> ${updated}</p>
<p>${c.appName} ("we", "us", "${c.companyName}") operates ${c.siteUrl} as an advertisement marketplace and legal advertisement discovery platform. This Privacy Policy explains how we collect, use, and protect your information.</p>

<h2>1. Information We Collect</h2>
<h3>User accounts</h3>
<p>When you register, we collect your name, email address, password (hashed), role, and profile information you choose to provide.</p>
<h3>Favorites</h3>
<p>We store ads and products you save to favorites so you can access them across sessions and devices when signed in.</p>
<h3>Search history</h3>
<p>Discovery searches (keywords, filters, city, category, platform) may be logged to improve search quality and ad recovery. Search logs may include a session identifier but are not sold to third parties.</p>
<h3>Advertiser profiles</h3>
<p>Advertisers provide business name, contact details, verification documents, and listing metadata visible to users per your account settings.</p>
<h3>Imported advertisements</h3>
<p>Ads imported from official sources (e.g. Meta Ad Library, Google Ads Transparency) include external identifiers, advertiser names, creative text, media URLs, landing URLs, and source attribution URLs. Every imported ad is traceable to its legal source provider.</p>
<h3>Analytics</h3>
<p>We collect usage analytics such as page views, ad impressions, clicks, conversion events, and aggregated platform metrics to operate and improve ${c.appName}.</p>
<h3>Automatically collected data</h3>
<p>Device type, browser, IP address (for security and rate limiting), and cookies (see our <a href="/cookies.html">Cookie Policy</a>).</p>

<h2>2. How We Use Your Information</h2>
<ul>
<li>Provide marketplace and discovery services</li>
<li>Authenticate sessions and secure accounts</li>
<li>Personalize search and recovery results</li>
<li>Process payments and subscriptions where applicable</li>
<li>Send service and security notifications</li>
<li>Comply with legal obligations and platform partner requirements</li>
</ul>

<h2>3. Legal Basis &amp; Data Sharing</h2>
<p>We do not sell personal information. We share data only with:</p>
<ul>
<li>Service providers (hosting, email, analytics) under contract</li>
<li>Payment processors for transactions you initiate</li>
<li>Law enforcement when required by applicable law</li>
<li>Official ad-library providers solely as required for legal import attribution</li>
</ul>

<h2>4. Data Retention &amp; Security</h2>
<p>We retain data only as long as necessary for the purposes above. We use encryption in transit (HTTPS), access controls, rate limiting, and regular security reviews.</p>

<h2>5. Your Rights</h2>
<p>Depending on your jurisdiction, you may request access, correction, deletion, portability, or restriction of processing. Contact <a href="mailto:${c.privacyEmail}">${c.privacyEmail}</a> or our DPO at <a href="mailto:${c.dpoEmail}">${c.dpoEmail}</a>.</p>

<h2>6. International Transfers</h2>
<p>Data may be processed in Morocco and other countries where our infrastructure providers operate, with appropriate safeguards.</p>

<h2>7. Contact</h2>
<p><strong>${c.legalName}</strong><br>${c.legalAddress}<br>
Email: <a href="mailto:${c.privacyEmail}">${c.privacyEmail}</a><br>
Support: <a href="mailto:${c.supportEmail}">${c.supportEmail}</a></p>`;
}

function termsOfServiceHtml() {
  const c = company;
  return `
<p><strong>Last updated:</strong> ${updated}</p>
<p>These Terms of Service ("Terms") govern your use of ${c.appName} at ${c.siteUrl}, operated by ${c.legalName}.</p>

<h2>1. Acceptance</h2>
<p>By creating an account or using the platform, you agree to these Terms, our <a href="/privacy.html">Privacy Policy</a>, and applicable laws.</p>

<h2>2. Acceptable Use</h2>
<p>You may use ${c.appName} for lawful marketplace and advertisement discovery purposes. You must not:</p>
<ul>
<li>Post false, misleading, or fraudulent listings</li>
<li>Harass, spam, or impersonate others</li>
<li>Attempt unauthorized access, scraping, or API abuse</li>
<li>Circumvent rate limits or security controls</li>
<li>Use imported discovery data in violation of source provider terms</li>
</ul>

<h2>3. Advertiser Responsibilities</h2>
<p>Advertisers are responsible for the accuracy of listings, compliance with advertising laws, intellectual property rights, and timely responses to buyer inquiries. Verified status does not guarantee legal compliance of your content.</p>

<h2>4. Prohibited Content</h2>
<p>Content that is illegal, hateful, sexually exploitative, promotes violence, counterfeit goods, unauthorized pharmaceuticals, or malware is prohibited. We may remove content without notice.</p>

<h2>5. Account Suspension</h2>
<p>We may suspend or terminate accounts that violate these Terms, receive repeated reports, or pose security risks. You may appeal via <a href="mailto:${c.supportEmail}">${c.supportEmail}</a>.</p>

<h2>6. Platform Rights</h2>
<p>${c.appName} retains all rights in the platform software, branding, and aggregated analytics. You grant us a license to display content you submit for platform operation. We may modify features, enforce policies, and cooperate with regulators.</p>

<h2>7. Imported Advertisements</h2>
<p>Discovery results from third-party ad libraries are provided for informational purposes with source attribution. ${c.appName} does not endorse third-party advertisers.</p>

<h2>8. Payments &amp; Liability</h2>
<p>Fees are disclosed at purchase. To the maximum extent permitted by law, ${c.legalName} is not liable for indirect or consequential damages.</p>

<h2>9. Governing Law</h2>
<p>These Terms are governed by the laws of Morocco unless otherwise required by mandatory consumer protection rules in your jurisdiction.</p>

<h2>10. Contact</h2>
<p><a href="mailto:${c.supportEmail}">${c.supportEmail}</a> · ${c.legalAddress}</p>`;
}

function cookiePolicyHtml() {
  const c = company;
  return `
<p><strong>Last updated:</strong> ${updated}</p>
<p>${c.appName} uses cookies and similar technologies on ${c.siteUrl} and our mobile applications.</p>

<h2>What Are Cookies?</h2>
<p>Small text files stored on your device that help websites and apps function and remember preferences.</p>

<h2>How We Use Cookies</h2>
<h3>Authentication</h3>
<p>Session and token cookies keep you signed in securely. Disabling these prevents login.</p>
<h3>Session management</h3>
<p>We use cookies to maintain session state, CSRF protection, and language preferences.</p>
<h3>Analytics</h3>
<p>Analytics cookies help us understand feature usage, search patterns, and errors so we can improve discovery and marketplace performance. Data is aggregated where possible.</p>

<h2>Cookie Categories</h2>
<ul>
<li><strong>Strictly necessary:</strong> Required for authentication and security</li>
<li><strong>Functional:</strong> Remember settings and favorites sync</li>
<li><strong>Analytics:</strong> Usage measurement (can be limited in browser settings)</li>
</ul>

<h2>Managing Cookies</h2>
<p>Control cookies through your browser or device settings. Blocking necessary cookies may limit account features.</p>

<h2>Contact</h2>
<p>Questions: <a href="mailto:${c.privacyEmail}">${c.privacyEmail}</a></p>`;
}

function aboutPageHtml() {
  const c = company;
  return `
<p>${c.appName} is an advertisement marketplace and legal advertisement discovery platform founded in ${c.foundedYear}. We connect buyers, sellers, and advertisers while helping users rediscover ads they have seen — only through official, compliant data sources.</p>

<h2>Our Mission</h2>
<p>${c.mission}</p>

<h2>Our Vision</h2>
<p>${c.vision}</p>

<h2>What We Do</h2>
<ul>
<li><strong>Marketplace:</strong> Buy and sell advertisements with trust signals and seller tools</li>
<li><strong>Discovery:</strong> Search legally imported ads from Meta and Google transparency sources</li>
<li><strong>Recovery:</strong> Find previously seen ads using natural language (Arabic and English)</li>
<li><strong>Compliance:</strong> Every imported ad is traceable to its official source</li>
</ul>

<h2>Our Values</h2>
<ul>
<li><strong>Legality:</strong> Official APIs only — no scraping</li>
<li><strong>Transparency:</strong> Clear attribution and source URLs</li>
<li><strong>Trust:</strong> Verification, analytics, and community safety</li>
<li><strong>Accessibility:</strong> Multi-language support for MENA and global users</li>
</ul>

<h2>Company</h2>
<p><strong>${c.legalName}</strong><br>${c.legalAddress}<br>
<a href="${c.siteUrl}">${c.siteUrl.replace(/^https?:\/\//, '')}</a></p>`;
}

function contactPageHtml() {
  const c = company;
  return `
<p>We're here to help with support, business partnerships, and platform review inquiries.</p>

<h2>Contact Information</h2>
<ul>
<li><strong>Support:</strong> <a href="mailto:${c.supportEmail}">${c.supportEmail}</a></li>
<li><strong>Business inquiries:</strong> <a href="mailto:${c.businessEmail}">${c.businessEmail}</a></li>
<li><strong>Privacy:</strong> <a href="mailto:${c.privacyEmail}">${c.privacyEmail}</a></li>
<li><strong>Phone:</strong> ${c.phone}</li>
<li><strong>Address:</strong> ${c.legalAddress}</li>
<li><strong>Hours:</strong> ${c.supportHours}</li>
</ul>

<h2>Send Us a Message</h2>
<form id="contact-form" action="/api/public/contact" method="POST">
<input type="hidden" name="source" value="contact-page">
<input type="text" name="name" placeholder="Your Name" required style="width:100%;padding:12px;margin-bottom:12px;border:1px solid var(--border);border-radius:8px">
<input type="email" name="email" placeholder="Your Email" required style="width:100%;padding:12px;margin-bottom:12px;border:1px solid var(--border);border-radius:8px">
<select name="topic" style="width:100%;padding:12px;margin-bottom:12px;border:1px solid var(--border);border-radius:8px">
<option value="support">Technical Support</option>
<option value="business">Business Inquiry</option>
<option value="partnership">Partnership</option>
<option value="privacy">Privacy / Data Request</option>
<option value="platform-review">Platform API Review (Meta / Google)</option>
<option value="press">Press</option>
</select>
<textarea name="message" placeholder="Your Message" rows="5" required style="width:100%;padding:12px;margin-bottom:12px;border:1px solid var(--border);border-radius:8px"></textarea>
<button class="btn" type="submit">Send Message</button>
<p id="contact-form-status" style="margin-top:12px;font-size:14px"></p>
</form>
<script>
document.getElementById('contact-form').addEventListener('submit', async function(e) {
  e.preventDefault();
  const status = document.getElementById('contact-form-status');
  const fd = new FormData(this);
  const body = Object.fromEntries(fd.entries());
  status.textContent = 'Sending...';
  try {
    const res = await fetch('/api/public/contact', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    const data = await res.json();
    status.textContent = data.success ? 'Message sent. We will respond within 2 business days.' : (data.error || 'Failed to send');
  } catch (err) {
    status.textContent = 'Network error. Email us at ${c.supportEmail}';
  }
});
</script>`;
}

function publicApiDocsHtml() {
  const c = company;
  const base = `${c.siteUrl}/api`;
  return `
<p>Public REST API for ${c.appName}. Admin endpoints are not documented here.</p>
<p><strong>Base URL:</strong> <code>${base}</code></p>

<h2>Authentication</h2>
<p>Protected marketplace endpoints require a JWT bearer token obtained via login.</p>
<div class="code-block">POST ${base}/auth/login
Content-Type: application/json

{ "email": "user@example.com", "password": "..." }

→ { "token": "eyJ..." }</div>
<div class="code-block">GET ${base}/ads
Authorization: Bearer YOUR_JWT_TOKEN</div>

<h2>Discovery — Search</h2>
<div class="endpoint-row"><span class="api-method GET">GET</span><span>/discovery/search</span><span>Search imported ads (NLU: ?nlu=1&amp;keyword=...)</span></div>
<p>Query params: <code>keyword</code>, <code>country</code>, <code>city</code>, <code>category</code>, <code>platform</code>, <code>limit</code>, <code>offset</code></p>

<h2>Discovery — Recovery</h2>
<div class="endpoint-row"><span class="api-method POST">POST</span><span>/discovery/recover</span><span>Natural-language ad recovery</span></div>
<div class="code-block">{ "query": "Samsung phone ad Rabat", "limit": 20 }</div>

<h2>Discovery — Advertisers</h2>
<div class="endpoint-row"><span class="api-method GET">GET</span><span>/discovery/advertisers</span><span>Browse advertisers with ad counts</span></div>
<div class="endpoint-row"><span class="api-method GET">GET</span><span>/discovery/ad/:id</span><span>Single imported ad by index ID</span></div>
<div class="endpoint-row"><span class="api-method GET">GET</span><span>/discovery/platforms</span><span>Legal source platforms</span></div>
<div class="endpoint-row"><span class="api-method GET">GET</span><span>/discovery/trending</span><span>Trending categories</span></div>

<h2>Favorites</h2>
<div class="endpoint-row"><span class="api-method GET">GET</span><span>/favorites</span><span>List user favorites (auth required)</span></div>
<div class="endpoint-row"><span class="api-method POST">POST</span><span>/favorites</span><span>Add favorite (auth required)</span></div>
<div class="endpoint-row"><span class="api-method DELETE">DELETE</span><span>/favorites/:adId</span><span>Remove favorite (auth required)</span></div>

<h2>Marketplace Ads</h2>
<div class="endpoint-row"><span class="api-method GET">GET</span><span>/ads</span><span>List ads (pagination: page, limit)</span></div>
<div class="endpoint-row"><span class="api-method GET">GET</span><span>/ads/:id</span><span>Ad details</span></div>

<h2>Public Company Info</h2>
<div class="endpoint-row"><span class="api-method GET">GET</span><span>/public/company</span><span>Company name, support email, legal address</span></div>

<h2>Rate Limits</h2>
<p>Discovery search and recovery endpoints are rate-limited. Authenticated users receive standard API rate limits per IP and account.</p>

<h2>Support</h2>
<p>API questions: <a href="mailto:${c.supportEmail}">${c.supportEmail}</a></p>`;
}

module.exports = {
  privacyPolicyHtml,
  termsOfServiceHtml,
  cookiePolicyHtml,
  aboutPageHtml,
  contactPageHtml,
  publicApiDocsHtml,
};
