/**
 * Public Blog System Generator
 * Creates blog index, category pages, and articles with all features
 */
const fs = require('fs');
const path = require('path');
const { generateSeoHead, articleSchema, breadcrumbSchema } = require('../src/seo');

const PUBLIC_DIR = path.join(__dirname, '..', 'public');
const BLOG_DIR = path.join(PUBLIC_DIR, 'blog');
const CSS_PATH = '/css/launch.css';

const HEADER = fs.readFileSync(path.join(PUBLIC_DIR, 'header.html'), 'utf8');
const FOOTER = fs.readFileSync(path.join(PUBLIC_DIR, 'footer.html'), 'utf8');

// ===== Blog Categories =====
const CATEGORIES = [
    { slug: 'advertising', name: 'Advertising', icon: '📢', description: 'Tips, strategies, and insights for effective advertising' },
    { slug: 'marketing', name: 'Marketing', icon: '📈', description: 'Marketing strategies and best practices for growth' },
    { slug: 'social-media', name: 'Social Media', icon: '📱', description: 'Social media trends, tips, and platform guides' },
    { slug: 'e-commerce', name: 'E-Commerce', icon: '🛒', description: 'Online selling, store optimization, and e-commerce growth' },
    { slug: 'brands', name: 'Brands', icon: '🏷️', description: 'Brand building, management, and success stories' },
    { slug: 'marketplace-news', name: 'Marketplace News', icon: '📰', description: 'Latest news and updates from the Adnazo marketplace' },
    { slug: 'technology', name: 'Technology', icon: '💻', description: 'Tech trends, tools, and innovations for businesses' },
    { slug: 'ai', name: 'AI', icon: '🤖', description: 'Artificial intelligence applications for marketing and business' }
];

// ===== Authors =====
const AUTHORS = {
    'youssef-el-amrani': { name: 'Youssef El-Amrani', role: 'CEO & Co-Founder', avatar: '', bio: 'Founder of Adnazo with 10+ years in digital advertising.' },
    'salma-benali': { name: 'Salma Benali', role: 'CTO & Co-Founder', avatar: '', bio: 'Tech leader passionate about building scalable platforms.' },
    'omar-alami': { name: 'Omar Alami', role: 'Head of Growth', avatar: '', bio: 'Growth expert focused on marketplace expansion in MENA.' },
    'nadia-cherkaoui': { name: 'Nadia Cherkaoui', role: 'Head of Design', avatar: '', bio: 'Design leader creating beautiful, user-friendly experiences.' },
    'karim-benjelloun': { name: 'Karim Benjelloun', role: 'Marketing Director', avatar: '', bio: 'Marketing strategist with expertise in digital campaigns.' },
    'fatima-zahra': { name: 'Fatima Zahra', role: 'Content Manager', avatar: '', bio: 'Content creator passionate about storytelling and education.' }
};

// ===== Articles =====
const ARTICLES = [
    {
        slug: 'top-10-advertising-strategies-2025',
        title: 'Top 10 Advertising Strategies for 2025',
        excerpt: 'Discover the most effective advertising strategies that will dominate 2025 and how to implement them for your business.',
        category: 'advertising',
        author: 'karim-benjelloun',
        date: '2025-01-15',
        readTime: '8 min read',
        tags: ['advertising', 'strategies', '2025', 'digital marketing'],
        content: `<p>As we move into 2025, the advertising landscape continues to evolve rapidly. Here are the top 10 strategies that will define successful advertising campaigns this year.</p>
        <h2>1. AI-Powered Targeting</h2>
        <p>Artificial intelligence is revolutionizing how we target audiences. Use AI to analyze customer behavior and deliver personalized ads at scale.</p>
        <h2>2. Video-First Content</h2>
        <p>Video continues to dominate engagement. Short-form video on platforms like TikTok and Instagram Reels offers unprecedented reach.</p>
        <h2>3. Social Commerce</h2>
        <p>Integrate shopping directly into social platforms to reduce friction and increase conversions.</p>
        <h2>4. Influencer Partnerships</h2>
        <p>Micro-influencers offer authentic connections with niche audiences at a fraction of the cost of traditional celebrity endorsements.</p>
        <h2>5. Interactive Ads</h2>
        <p>Engage users with interactive formats like polls, quizzes, and augmented reality experiences.</p>
        <h2>6. Privacy-First Advertising</h2>
        <p>With increasing privacy regulations, focus on first-party data and contextual targeting.</p>
        <h2>7. Omnichannel Campaigns</h2>
        <p>Create seamless experiences across all channels - web, mobile, social, and in-store.</p>
        <h2>8. User-Generated Content</h2>
        <p>Leverage authentic content created by your customers to build trust and social proof.</p>
        <h2>9. Localized Marketing</h2>
        <p>Tailor your campaigns to local markets, languages, and cultural preferences.</p>
        <h2>10. Sustainability Messaging</h2>
        <p>Consumers increasingly prefer brands that demonstrate environmental and social responsibility.</p>`
    },
    {
        slug: 'mastering-social-media-marketing',
        title: 'Mastering Social Media Marketing in 2025',
        excerpt: 'A complete guide to building a successful social media presence across all major platforms.',
        category: 'social-media',
        author: 'fatima-zahra',
        date: '2025-01-10',
        readTime: '10 min read',
        tags: ['social media', 'marketing', 'instagram', 'tiktok', 'facebook'],
        content: `<p>Social media marketing has become essential for businesses of all sizes. Here's your complete guide to mastering it in 2025.</p>
        <h2>Platform Selection</h2>
        <p>Choose platforms where your target audience is most active. Instagram for visual brands, LinkedIn for B2B, TikTok for younger audiences.</p>
        <h2>Content Strategy</h2>
        <p>Create a content calendar that balances educational, entertaining, and promotional content.</p>
        <h2>Engagement Tactics</h2>
        <p>Respond to comments, engage with followers, and participate in community conversations.</p>
        <h2>Analytics & Optimization</h2>
        <p>Track key metrics and continuously optimize your strategy based on data.</p>`
    },
    {
        slug: 'ecommerce-growth-guide',
        title: 'The Ultimate E-Commerce Growth Guide',
        excerpt: 'Learn how to scale your online store with proven strategies for traffic, conversion, and retention.',
        category: 'e-commerce',
        author: 'omar-alami',
        date: '2025-01-05',
        readTime: '12 min read',
        tags: ['e-commerce', 'growth', 'conversion', 'retention'],
        content: `<p>Growing an e-commerce business requires a systematic approach. This guide covers everything you need to scale successfully.</p>
        <h2>Traffic Generation</h2>
        <p>Diversify your traffic sources across SEO, paid ads, social media, and email marketing.</p>
        <h2>Conversion Optimization</h2>
        <p>Optimize your product pages, checkout process, and mobile experience to maximize conversions.</p>
        <h2>Customer Retention</h2>
        <p>Implement loyalty programs, email sequences, and personalized recommendations.</p>`
    },
    {
        slug: 'building-strong-brands',
        title: 'Building Strong Brands in the Digital Age',
        excerpt: 'How to create a memorable brand that resonates with customers and stands out in crowded markets.',
        category: 'brands',
        author: 'nadia-cherkaoui',
        date: '2024-12-28',
        readTime: '7 min read',
        tags: ['branding', 'brand strategy', 'identity', 'design'],
        content: `<p>Strong brands are built on more than just logos and colors. Here's how to create a brand that truly resonates.</p>
        <h2>Brand Identity</h2>
        <p>Develop a consistent visual identity that reflects your values and appeals to your target audience.</p>
        <h2>Brand Voice</h2>
        <p>Create a distinctive voice that carries through all your communications.</p>
        <h2>Brand Experience</h2>
        <p>Deliver consistent experiences across every touchpoint to build trust and loyalty.</p>`
    },
    {
        slug: 'ai-in-advertising',
        title: 'How AI is Transforming Advertising',
        excerpt: 'Explore the revolutionary impact of artificial intelligence on advertising and what it means for your business.',
        category: 'ai',
        author: 'salma-benali',
        date: '2024-12-20',
        readTime: '9 min read',
        tags: ['AI', 'advertising', 'machine learning', 'automation'],
        content: `<p>Artificial intelligence is fundamentally changing how advertising works. Here's what you need to know.</p>
        <h2>AI-Powered Targeting</h2>
        <p>Machine learning algorithms can analyze vast amounts of data to identify and target the right audiences.</p>
        <h2>Automated Creative</h2>
        <p>AI can generate and test multiple ad variations automatically to find what works best.</p>
        <h2>Predictive Analytics</h2>
        <p>Use AI to predict campaign performance and optimize budgets in real-time.</p>`
    },
    {
        slug: 'marketplace-news-2025',
        title: 'Adnazo Marketplace News: 2025 Outlook',
        excerpt: 'Get the latest updates on Adnazo platform features, expansions, and what\'s coming in 2025.',
        category: 'marketplace-news',
        author: 'youssef-el-amrani',
        date: '2024-12-15',
        readTime: '5 min read',
        tags: ['Adnazo', 'news', '2025', 'updates'],
        content: `<p>2025 is shaping up to be an exciting year for Adnazo. Here's what we have planned.</p>
        <h2>New Markets</h2>
        <p>We're expanding to new countries across Africa and the Middle East.</p>
        <h2>Platform Enhancements</h2>
        <p>New features including AI-powered recommendations and advanced analytics.</p>
        <h2>Community Growth</h2>
        <p>Our community continues to grow with thousands of new advertisers joining monthly.</p>`
    },
    {
        slug: 'tech-tools-for-marketers',
        title: 'Essential Tech Tools for Modern Marketers',
        excerpt: 'Discover the must-have technology tools that can supercharge your marketing efforts.',
        category: 'technology',
        author: 'salma-benali',
        date: '2024-12-10',
        readTime: '6 min read',
        tags: ['technology', 'tools', 'marketing', 'productivity'],
        content: `<p>Modern marketers need the right tools to succeed. Here are the essential technologies you should be using.</p>
        <h2>Analytics Platforms</h2>
        <p>Tools like Google Analytics and custom dashboards to track performance.</p>
        <h2>Marketing Automation</h2>
        <p>Automate repetitive tasks and nurture leads with marketing automation platforms.</p>
        <h2>Content Creation</h2>
        <p>AI-powered content tools and design platforms to create professional content faster.</p>`
    },
    {
        slug: 'content-marketing-strategy',
        title: 'Content Marketing: A Complete Strategy Guide',
        excerpt: 'Build a content marketing strategy that drives traffic, engagement, and conversions.',
        category: 'marketing',
        author: 'fatima-zahra',
        date: '2024-12-05',
        readTime: '11 min read',
        tags: ['content marketing', 'strategy', 'SEO', 'blogging'],
        content: `<p>Content marketing is one of the most effective ways to build your brand and attract customers. Here's how to do it right.</p>
        <h2>Content Planning</h2>
        <p>Develop a content strategy aligned with your business goals and audience needs.</p>
        <h2>SEO Optimization</h2>
        <p>Optimize your content for search engines to attract organic traffic.</p>
        <h2>Distribution</h2>
        <p>Promote your content across all channels to maximize reach.</p>`
    }
];

// ===== Page Template =====
function page(title, body, seoConfig) {
    const seoHead = generateSeoHead(seoConfig);
    return `<!DOCTYPE html>
<html lang="en" dir="ltr">
<head>
<meta charset="UTF-8">
${seoHead}
<link rel="stylesheet" href="${CSS_PATH}">
<link rel="stylesheet" href="/css/header.css">
<link rel="stylesheet" href="/css/footer.css">
<style>
.blog-hero{background:linear-gradient(135deg,#0A2540,#5148E5);color:white;padding:60px 0;text-align:center}
.blog-hero h1{font-size:2.5rem;margin-bottom:16px}
.blog-hero p{font-size:1.1rem;max-width:700px;margin:0 auto;opacity:.9}
.blog-section{padding:40px 0}
.blog-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(350px,1fr));gap:24px}
.blog-card{background:var(--bg-card);border:1px solid var(--border);border-radius:12px;overflow:hidden;transition:transform .2s;display:flex;flex-direction:column}
.blog-card:hover{transform:translateY(-4px);box-shadow:0 10px 30px rgba(0,0,0,.1)}
.blog-card-image{height:180px;background:linear-gradient(135deg,var(--primary),var(--primary-dark));display:flex;align-items:center;justify-content:center;font-size:3rem}
.blog-card-body{padding:20px;flex:1;display:flex;flex-direction:column}
.blog-card-category{font-size:.8rem;color:var(--primary);font-weight:600;text-transform:uppercase;margin-bottom:8px}
.blog-card h3{font-size:1.2rem;margin-bottom:8px;color:var(--dark)}
.blog-card h3 a{color:var(--dark);text-decoration:none}
.blog-card h3 a:hover{color:var(--primary)}
.blog-card p{color:var(--gray);font-size:.9rem;margin-bottom:16px;flex:1}
.blog-card-meta{display:flex;justify-content:space-between;align-items:center;font-size:.8rem;color:var(--gray);border-top:1px solid var(--border);padding-top:12px}
.blog-card-meta .author{display:flex;align-items:center;gap:8px}
.blog-card-meta .author-avatar{width:28px;height:28px;border-radius:50%;background:var(--primary);color:white;display:flex;align-items:center;justify-content:center;font-size:.7rem;font-weight:700}
.category-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:16px}
.category-card{background:var(--bg-card);border:1px solid var(--border);border-radius:12px;padding:20px;text-align:center;transition:transform .2s;text-decoration:none;color:var(--dark)}
.category-card:hover{transform:translateY(-4px);box-shadow:0 10px 30px rgba(0,0,0,.1);color:var(--primary)}
.category-card .icon{font-size:2rem;margin-bottom:8px}
.category-card h3{font-size:1rem;margin-bottom:4px}
.category-card p{font-size:.8rem;color:var(--gray)}
.article-content{max-width:800px;margin:0 auto;padding:40px 20px}
.article-header{text-align:center;margin-bottom:32px}
.article-header h1{font-size:2.2rem;margin-bottom:16px;color:var(--dark)}
.article-meta{display:flex;justify-content:center;gap:24px;color:var(--gray);font-size:.9rem;margin-bottom:16px}
.article-author{display:flex;align-items:center;justify-content:center;gap:12px;margin-bottom:24px}
.article-author .avatar{width:48px;height:48px;border-radius:50%;background:var(--primary);color:white;display:flex;align-items:center;justify-content:center;font-size:1rem;font-weight:700}
.article-author .info{text-align:left}
.article-author .name{font-weight:600;color:var(--dark)}
.article-author .role{font-size:.8rem;color:var(--gray)}
.article-body{line-height:1.8;color:var(--gray)}
.article-body h2{color:var(--dark);margin:32px 0 16px;font-size:1.5rem}
.article-body p{margin-bottom:16px}
.article-tags{display:flex;flex-wrap:wrap;gap:8px;margin:32px 0}
.article-tags a{background:var(--light);border:1px solid var(--border);padding:6px 12px;border-radius:20px;font-size:.8rem;color:var(--gray);text-decoration:none}
.article-tags a:hover{background:var(--primary);color:white}
.related-articles{margin-top:48px;border-top:1px solid var(--border);padding-top:32px}
.related-articles h2{font-size:1.5rem;margin-bottom:24px;color:var(--dark)}
.comments-section{margin-top:48px;border-top:1px solid var(--border);padding-top:32px}
.comments-section h2{font-size:1.5rem;margin-bottom:24px;color:var(--dark)}
.comment{background:var(--bg-card);border:1px solid var(--border);border-radius:8px;padding:16px;margin-bottom:12px}
.comment .comment-author{font-weight:600;color:var(--dark);margin-bottom:4px}
.comment .comment-date{font-size:.8rem;color:var(--gray);margin-bottom:8px}
.comment p{color:var(--gray);font-size:.9rem}
.comment-form{background:var(--bg-card);border:1px solid var(--border);border-radius:8px;padding:20px;margin-top:24px}
.comment-form input,.comment-form textarea{width:100%;padding:12px;margin-bottom:12px;border:1px solid var(--border);border-radius:8px;font-size:.9rem}
.comment-form textarea{min-height:100px}
.breadcrumb{font-size:.85rem;color:var(--gray);margin-bottom:24px}
.breadcrumb a{color:var(--primary);text-decoration:none}
.breadcrumb span{margin:0 8px}
</style>
</head>
<body>
${HEADER}
${body}
${FOOTER}
</body>
</html>`;
}

// ===== Blog Index Page =====
function generateBlogIndex() {
    const body = `
<div class="blog-hero">
  <div class="container">
    <h1>📝 Adnazo Blog</h1>
    <p>Insights, strategies, and news for advertisers, marketers, and e-commerce professionals.</p>
  </div>
</div>
<div class="blog-section">
  <div class="container">
    <h2 style="text-align:center;font-size:1.8rem;margin-bottom:24px;color:var(--primary)">📂 Categories</h2>
    <div class="category-grid">
      ${CATEGORIES.map(cat => `
        <a href="/blog/category/${cat.slug}.html" class="category-card">
          <div class="icon">${cat.icon}</div>
          <h3>${cat.name}</h3>
          <p>${cat.description}</p>
        </a>
      `).join('')}
    </div>
  </div>
</div>
<div class="blog-section" style="background:var(--bg-secondary)">
  <div class="container">
    <h2 style="text-align:center;font-size:1.8rem;margin-bottom:24px;color:var(--primary)">📰 Latest Articles</h2>
    <div class="blog-grid">
      ${ARTICLES.map(article => {
        const author = AUTHORS[article.author];
        const category = CATEGORIES.find(c => c.slug === article.category);
        return `
        <div class="blog-card">
          <div class="blog-card-image">${category.icon}</div>
          <div class="blog-card-body">
            <div class="blog-card-category">${category.name}</div>
            <h3><a href="/blog/${article.slug}.html">${article.title}</a></h3>
            <p>${article.excerpt}</p>
            <div class="blog-card-meta">
              <div class="author">
                <div class="author-avatar">${author.name.split(' ').map(n => n[0]).join('')}</div>
                <span>${author.name}</span>
              </div>
              <span>${article.date} · ${article.readTime}</span>
            </div>
          </div>
        </div>`;
      }).join('')}
    </div>
  </div>
</div>`;

    return page('Blog - Adnazo', body, {
        title: 'Blog - Advertising & Marketing Insights',
        description: 'Expert insights on advertising, marketing, social media, e-commerce, brands, technology, and AI from the Adnazo team.',
        keywords: ['blog', 'advertising blog', 'marketing blog', 'e-commerce blog', 'Adnazo blog'],
        path: '/blog.html',
        type: 'website'
    });
}

// ===== Category Pages =====
function generateCategoryPages() {
    const pages = {};
    for (const cat of CATEGORIES) {
        const catArticles = ARTICLES.filter(a => a.category === cat.slug);
        const body = `
<div class="blog-hero">
  <div class="container">
    <h1>${cat.icon} ${cat.name}</h1>
    <p>${cat.description}</p>
  </div>
</div>
<div class="blog-section">
  <div class="container">
    <div class="breadcrumb">
      <a href="/blog.html">Blog</a><span>›</span><span>${cat.name}</span>
    </div>
    <div class="blog-grid">
      ${catArticles.map(article => {
        const author = AUTHORS[article.author];
        return `
        <div class="blog-card">
          <div class="blog-card-image">${cat.icon}</div>
          <div class="blog-card-body">
            <div class="blog-card-category">${cat.name}</div>
            <h3><a href="/blog/${article.slug}.html">${article.title}</a></h3>
            <p>${article.excerpt}</p>
            <div class="blog-card-meta">
              <div class="author">
                <div class="author-avatar">${author.name.split(' ').map(n => n[0]).join('')}</div>
                <span>${author.name}</span>
              </div>
              <span>${article.date} · ${article.readTime}</span>
            </div>
          </div>
        </div>`;
      }).join('')}
    </div>
  </div>
</div>`;

        pages[`category/${cat.slug}.html`] = page(`${cat.name} - Blog`, body, {
            title: `${cat.name} - Blog`,
            description: cat.description,
            keywords: [cat.name.toLowerCase(), 'blog', 'articles'],
            path: `/blog/category/${cat.slug}.html`,
            type: 'website',
            schemas: [breadcrumbSchema([
                { name: 'Blog', path: '/blog.html' },
                { name: cat.name, path: `/blog/category/${cat.slug}.html` }
            ])]
        });
    }
    return pages;
}

// ===== Article Pages =====
function generateArticlePages() {
    const pages = {};
    for (const article of ARTICLES) {
        const author = AUTHORS[article.author];
        const category = CATEGORIES.find(c => c.slug === article.category);
        const related = ARTICLES.filter(a => a.category === article.category && a.slug !== article.slug).slice(0, 3);
        const allRelated = related.length > 0 ? related : ARTICLES.filter(a => a.slug !== article.slug).slice(0, 3);

        const body = `
<div class="article-content">
  <div class="breadcrumb">
    <a href="/blog.html">Blog</a><span>›</span>
    <a href="/blog/category/${category.slug}.html">${category.name}</a><span>›</span>
    <span>${article.title}</span>
  </div>
  <div class="article-header">
    <h1>${article.title}</h1>
    <div class="article-meta">
      <span>📅 ${article.date}</span>
      <span>⏱️ ${article.readTime}</span>
      <span>📂 ${category.name}</span>
    </div>
    <div class="article-author">
      <div class="avatar">${author.name.split(' ').map(n => n[0]).join('')}</div>
      <div class="info">
        <div class="name">${author.name}</div>
        <div class="role">${author.role}</div>
      </div>
    </div>
  </div>
  <div class="article-body">
    ${article.content}
  </div>
  <div class="article-tags">
    ${article.tags.map(tag => `<a href="/blog/category/${category.slug}.html">#${tag}</a>`).join('')}
  </div>
  <div class="related-articles">
    <h2>📚 Related Articles</h2>
    <div class="blog-grid">
      ${allRelated.map(rel => {
        const relAuthor = AUTHORS[rel.author];
        const relCat = CATEGORIES.find(c => c.slug === rel.category);
        return `
        <div class="blog-card">
          <div class="blog-card-image">${relCat.icon}</div>
          <div class="blog-card-body">
            <div class="blog-card-category">${relCat.name}</div>
            <h3><a href="/blog/${rel.slug}.html">${rel.title}</a></h3>
            <p>${rel.excerpt}</p>
            <div class="blog-card-meta">
              <div class="author">
                <div class="author-avatar">${relAuthor.name.split(' ').map(n => n[0]).join('')}</div>
                <span>${relAuthor.name}</span>
              </div>
              <span>${rel.date}</span>
            </div>
          </div>
        </div>`;
      }).join('')}
    </div>
  </div>
  <div class="comments-section">
    <h2>💬 Comments</h2>
    <div class="comment">
      <div class="comment-author">Ahmed M.</div>
      <div class="comment-date">2 days ago</div>
      <p>Great article! Very helpful insights for our advertising strategy.</p>
    </div>
    <div class="comment">
      <div class="comment-author">Sara L.</div>
      <div class="comment-date">5 days ago</div>
      <p>Thanks for sharing this. Looking forward to more content like this.</p>
    </div>
    <div class="comment-form">
      <h3 style="margin-bottom:16px">Leave a Comment</h3>
      <input type="text" placeholder="Your Name">
      <input type="email" placeholder="Your Email">
      <textarea placeholder="Your Comment"></textarea>
      <button class="btn" type="submit">Post Comment</button>
    </div>
  </div>
</div>`;

        pages[`${article.slug}.html`] = page(article.title, body, {
            title: article.title,
            description: article.excerpt,
            keywords: article.tags,
            path: `/blog/${article.slug}.html`,
            type: 'article',
            schemas: [
                articleSchema({
                    title: article.title,
                    description: article.excerpt,
                    path: `/blog/${article.slug}.html`,
                    author: author.name,
                    datePublished: article.date
                }),
                breadcrumbSchema([
                    { name: 'Blog', path: '/blog.html' },
                    { name: category.name, path: `/blog/category/${category.slug}.html` },
                    { name: article.title, path: `/blog/${article.slug}.html` }
                ])
            ]
        });
    }
    return pages;
}

// ===== Generate All =====
if (!fs.existsSync(BLOG_DIR)) fs.mkdirSync(BLOG_DIR, { recursive: true });
if (!fs.existsSync(path.join(BLOG_DIR, 'category'))) fs.mkdirSync(path.join(BLOG_DIR, 'category'), { recursive: true });

let count = 0;

// Blog index
fs.writeFileSync(path.join(BLOG_DIR, 'index.html'), generateBlogIndex());
count++;

// Category pages
const categoryPages = generateCategoryPages();
for (const [filename, content] of Object.entries(categoryPages)) {
    fs.writeFileSync(path.join(BLOG_DIR, filename), content);
    count++;
}

// Article pages
const articlePages = generateArticlePages();
for (const [filename, content] of Object.entries(articlePages)) {
    fs.writeFileSync(path.join(BLOG_DIR, filename), content);
    count++;
}

console.log(`✅ Generated ${count} blog pages to ${BLOG_DIR}`);