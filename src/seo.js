/**
 * Full SEO System for Adnazo
 * Generates dynamic meta tags, Open Graph, Twitter Cards, and structured data
 */
const branding = require('./config/branding');

const SITE_URL = branding.siteUrl;
const SITE_NAME = branding.getSeoSiteName();
const DEFAULT_IMAGE = `${SITE_URL}/icons/icon-512.png`;
const TWITTER_HANDLE = branding.twitterHandle;

// ===== Organization Schema =====
const organizationSchema = branding.getOrganizationSchema();

// ===== Breadcrumb Schema =====
function breadcrumbSchema(items) {
    return {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: items.map((item, index) => ({
            '@type': 'ListItem',
            position: index + 1,
            name: item.name,
            item: `${SITE_URL}${item.path}`
        }))
    };
}

// ===== Product Schema =====
function productSchema(product) {
    return {
        '@context': 'https://schema.org',
        '@type': 'Product',
        name: product.name,
        description: product.description,
        image: product.image || DEFAULT_IMAGE,
        sku: product.sku || `SKU-${product.id}`,
        brand: {
            '@type': 'Brand',
            name: product.brand || SITE_NAME
        },
        offers: {
            '@type': 'Offer',
            url: `${SITE_URL}/products/${product.id}`,
            priceCurrency: product.currency || 'MAD',
            price: product.price || 0,
            availability: 'https://schema.org/InStock',
            seller: {
                '@type': 'Organization',
                name: SITE_NAME
            }
        },
        aggregateRating: product.rating ? {
            '@type': 'AggregateRating',
            ratingValue: product.rating,
            reviewCount: product.reviewCount || 0
        } : undefined
    };
}

// ===== Brand Schema =====
function brandSchema(brand) {
    return {
        '@context': 'https://schema.org',
        '@type': 'Brand',
        name: brand.name,
        logo: brand.logo || DEFAULT_IMAGE,
        url: `${SITE_URL}/brands/${brand.id}`,
        description: brand.description,
        sameAs: brand.website ? [brand.website] : []
    };
}

// ===== FAQ Schema =====
function faqSchema(faqs) {
    return {
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: faqs.map(faq => ({
            '@type': 'Question',
            name: faq.question,
            acceptedAnswer: {
                '@type': 'Answer',
                text: faq.answer
            }
        }))
    };
}

// ===== Article Schema =====
function articleSchema(article) {
    return {
        '@context': 'https://schema.org',
        '@type': 'Article',
        headline: article.title,
        description: article.description,
        image: article.image || DEFAULT_IMAGE,
        datePublished: article.datePublished || new Date().toISOString(),
        dateModified: article.dateModified || new Date().toISOString(),
        author: {
            '@type': 'Person',
            name: article.author || SITE_NAME
        },
        publisher: {
            '@type': 'Organization',
            name: SITE_NAME,
            logo: {
                '@type': 'ImageObject',
                url: `${SITE_URL}/icons/icon-512.png`
            }
        },
        mainEntityOfPage: {
            '@type': 'WebPage',
            '@id': `${SITE_URL}${article.path}`
        }
    };
}

// ===== WebSite Schema =====
const websiteSchema = {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: SITE_NAME,
    url: SITE_URL,
    potentialAction: {
        '@type': 'SearchAction',
        target: `${SITE_URL}/search?q={search_term_string}`,
        'query-input': 'required name=search_term_string'
    }
};

// ===== Generate Full SEO Head =====
function generateSeoHead({
    title,
    description,
    keywords = [],
    path = '/',
    image = DEFAULT_IMAGE,
    type = 'website',
    canonical = null,
    locale = 'en',
    alternateLocales = ['ar', 'fr'],
    schemas = [],
    noindex = false
}) {
    const canonicalUrl = canonical || `${SITE_URL}${path}`;
    const fullTitle = title.includes(SITE_NAME) ? title : `${title} | ${SITE_NAME}`;
    const keywordsStr = [...new Set([...keywords, SITE_NAME, 'advertising', 'marketplace', 'Morocco', 'MENA'])].join(', ');

    // Build all schemas
    const allSchemas = [organizationSchema, websiteSchema, ...schemas];

    return `
<!-- Primary Meta Tags -->
<title>${fullTitle}</title>
<meta name="title" content="${fullTitle}">
<meta name="description" content="${description}">
<meta name="keywords" content="${keywordsStr}">
<meta name="robots" content="${noindex ? 'noindex, nofollow' : 'index, follow'}">
<meta name="author" content="${SITE_NAME}">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="theme-color" content="#635BFF">
<link rel="canonical" href="${canonicalUrl}">

<!-- Open Graph / Facebook -->
<meta property="og:type" content="${type}">
<meta property="og:url" content="${canonicalUrl}">
<meta property="og:title" content="${fullTitle}">
<meta property="og:description" content="${description}">
<meta property="og:image" content="${image}">
<meta property="og:site_name" content="${SITE_NAME}">
<meta property="og:locale" content="${locale}">
${alternateLocales.map(l => `<meta property="og:locale:alternate" content="${l}">`).join('\n')}

<!-- Twitter -->
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:url" content="${canonicalUrl}">
<meta name="twitter:title" content="${fullTitle}">
<meta name="twitter:description" content="${description}">
<meta name="twitter:image" content="${image}">
<meta name="twitter:site" content="${TWITTER_HANDLE}">
<meta name="twitter:creator" content="${TWITTER_HANDLE}">

<!-- Hreflang -->
<link rel="alternate" hreflang="x-default" href="${canonicalUrl}">
${alternateLocales.map(l => `<link rel="alternate" hreflang="${l}" href="${canonicalUrl}?lang=${l}">`).join('\n')}

<!-- Structured Data -->
<script type="application/ld+json">
${JSON.stringify(allSchemas, null, 2)}
</script>
`;
}

// ===== Page-Specific SEO Configs =====
const pageSeo = {
    index: {
        title: 'Adnazo',
        description: 'Global Advertisement Marketplace',
        keywords: ['advertising marketplace', 'Morocco ads', 'MENA advertising', 'buy ads', 'sell ads'],
        path: '/',
        type: 'website',
        image: `${SITE_URL}/assets/og-image.jpg`,
        schemas: [{
            '@context': 'https://schema.org',
            '@type': 'WebPage',
            name: 'Adnazo',
            url: SITE_URL
        }]
    },
    about: {
        title: 'About Us',
        description: 'Learn about Adnazo, Morocco\'s leading advertising marketplace connecting advertisers with audiences across the MENA region.',
        keywords: ['about Adnazo', 'our mission', 'our story', 'advertising company'],
        path: '/about.html',
        type: 'website',
        schemas: [{
            '@context': 'https://schema.org',
            '@type': 'AboutPage',
            name: 'About Adnazo',
            url: `${SITE_URL}/about.html`
        }]
    },
    contact: {
        title: 'Contact Us',
        description: 'Contact Adnazo support. Email, phone, and address information for our Casablanca headquarters.',
        keywords: ['contact Adnazo', 'support', 'help', 'customer service'],
        path: '/contact.html',
        type: 'website',
        schemas: [{
            '@context': 'https://schema.org',
            '@type': 'ContactPage',
            name: 'Contact Adnazo',
            url: `${SITE_URL}/contact.html`
        }]
    },
    privacy: {
        title: 'Privacy Policy',
        description: 'Read Adnazo\'s privacy policy to understand how we collect, use, and protect your personal data.',
        keywords: ['privacy policy', 'data protection', 'GDPR', 'personal data'],
        path: '/privacy.html',
        type: 'website'
    },
    terms: {
        title: 'Terms of Service',
        description: 'Read Adnazo\'s terms of service governing the use of our advertising marketplace platform.',
        keywords: ['terms of service', 'terms and conditions', 'legal'],
        path: '/terms.html',
        type: 'website'
    },
    help: {
        title: 'Help Center',
        description: 'Get help with Adnazo. Guides for creating accounts, posting ads, managing payments, and understanding analytics.',
        keywords: ['help center', 'support', 'guides', 'tutorials'],
        path: '/help.html',
        type: 'website'
    },
    faq: {
        title: 'Frequently Asked Questions',
        description: 'Answers to common questions about Adnazo, pricing, advertising, payments, and more.',
        keywords: ['FAQ', 'frequently asked questions', 'common questions'],
        path: '/faq.html',
        type: 'website',
        schemas: [faqSchema([
            { question: 'What is Adnazo?', answer: 'Adnazo is a leading advertising marketplace in Morocco and the MENA region that connects advertisers with their target audiences.' },
            { question: 'How much does it cost to use Adnazo?', answer: 'We offer a free plan for basic advertising. Premium plans start at 99 MAD/month with additional features and capabilities.' },
            { question: 'How do I create an account?', answer: 'Click the "Get Started" button on our homepage and follow the registration process. It takes less than 2 minutes.' },
            { question: 'How do I post my first ad?', answer: 'After creating an account, go to your dashboard and click "Create Ad". Follow the guided process to create your first advertisement.' },
            { question: 'What payment methods do you accept?', answer: 'We accept credit/debit cards, bank transfers, and mobile payments (CMI, PayPal, and more).' },
            { question: 'Is my data secure?', answer: 'Yes. We use industry-standard encryption and security measures to protect your data. See our Privacy Policy for details.' },
            { question: 'Can I advertise in multiple countries?', answer: 'Yes! We support advertising in Morocco, France, Spain, UAE, Saudi Arabia, Algeria, and Tunisia.' },
            { question: 'How do I track my ad performance?', answer: 'Our analytics dashboard provides real-time data on views, clicks, engagement, and conversions for all your ads.' }
        ])]
    },
    careers: {
        title: 'Careers at Adnazo',
        description: 'Join the Adnazo team. We\'re building the future of advertising in the MENA region. View open positions and apply today.',
        keywords: ['careers', 'jobs', 'hiring', 'work at Adnazo'],
        path: '/careers.html',
        type: 'website'
    },
    press: {
        title: 'Press Kit',
        description: 'Download Adnazo press materials including logos, brand guidelines, company photos, and key facts.',
        keywords: ['press kit', 'media', 'brand assets', 'press releases'],
        path: '/press.html',
        type: 'website'
    },
    investors: {
        title: 'Investor Relations',
        description: 'Learn about investment opportunities at Adnazo. Company metrics, growth, and funding information.',
        keywords: ['investors', 'funding', 'Series A', 'investment'],
        path: '/investors.html',
        type: 'website'
    },
    partners: {
        title: 'Partner With Adnazo',
        description: 'Explore partnership opportunities with Adnazo. Agency, marketplace, technology, and regional partnerships.',
        keywords: ['partners', 'partnership', 'collaboration', 'agency network'],
        path: '/partners.html',
        type: 'website'
    },
    'api-docs': {
        title: 'API Documentation',
        description: 'Adnazo REST API documentation. Manage ads, campaigns, and analytics programmatically.',
        keywords: ['API', 'API documentation', 'developer', 'REST API'],
        path: '/api-docs.html',
        type: 'website'
    },
    'advertiser-guide': {
        title: 'Advertiser Guide',
        description: 'Complete guide to advertising on Adnazo. Create campaigns, target audiences, and track performance.',
        keywords: ['advertiser guide', 'advertising tips', 'campaign guide'],
        path: '/advertiser-guide.html',
        type: 'article',
        schemas: [articleSchema({
            title: 'Advertiser Guide - How to Succeed on Adnazo',
            description: 'Complete guide to advertising on Adnazo. Create campaigns, target audiences, and track performance.',
            path: '/advertiser-guide.html',
            author: 'Adnazo Team'
        })]
    },
    'seller-guide': {
        title: 'Seller Guide',
        description: 'Complete guide to selling on Adnazo. Create your store, list products, and grow your business.',
        keywords: ['seller guide', 'selling tips', 'e-commerce guide'],
        path: '/seller-guide.html',
        type: 'article',
        schemas: [articleSchema({
            title: 'Seller Guide - How to Succeed on Adnazo',
            description: 'Complete guide to selling on Adnazo. Create your store, list products, and grow your business.',
            path: '/seller-guide.html',
            author: 'Adnazo Team'
        })]
    },
    'trust-safety': {
        title: 'Trust & Safety',
        description: 'Learn how Adnazo protects users from fraud, scams, and harmful content. Report abuse and safety tips.',
        keywords: ['trust and safety', 'security', 'fraud prevention', 'report abuse'],
        path: '/trust-safety.html',
        type: 'website'
    },
    community: {
        title: 'Community Guidelines',
        description: 'Read Adnazo community guidelines. What we allow, what we prohibit, and how we enforce our standards.',
        keywords: ['community guidelines', 'rules', 'standards', 'code of conduct'],
        path: '/community.html',
        type: 'website'
    },
    cookies: {
        title: 'Cookie Policy',
        description: 'Read Adnazo\'s cookie policy. Learn how we use cookies and how to manage your preferences.',
        keywords: ['cookie policy', 'cookies', 'browser storage'],
        path: '/cookies.html',
        type: 'website'
    },
    'data-protection': {
        title: 'Data Protection Center',
        description: 'Your data, your control. Learn about your data rights and how Adnazo protects your personal information.',
        keywords: ['data protection', 'GDPR', 'data rights', 'privacy'],
        path: '/data-protection.html',
        type: 'website'
    },
    accessibility: {
        title: 'Accessibility Statement',
        description: 'Adnazo is committed to making our platform accessible to everyone. Read our accessibility statement.',
        keywords: ['accessibility', 'WCAG', 'inclusive design'],
        path: '/accessibility.html',
        type: 'website'
    },
    status: {
        title: 'System Status',
        description: 'Current status of all Adnazo services. Check if our platform is operational.',
        keywords: ['status', 'uptime', 'system status', 'service status'],
        path: '/status.html',
        type: 'website'
    }
};

module.exports = {
    SITE_URL,
    SITE_NAME,
    generateSeoHead,
    pageSeo,
    organizationSchema,
    websiteSchema,
    breadcrumbSchema,
    productSchema,
    brandSchema,
    faqSchema,
    articleSchema
};