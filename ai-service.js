const { db } = require("./db");

// ===== 1. AI Search Engine =====
function aiSearch(query, filters = {}) {
    const results = {
        ads: [],
        products: [],
        brands: [],
        advertisers: []
    };
    const q = (query || '').toString().toLowerCase().trim();
    if (!q) return results;

    const pattern = `%${q}%`;
    const candidateLimit = Math.min(Math.max(parseInt(filters.limit, 10) || 200, 20), 500);

    const ads = db.prepare(`
        SELECT * FROM ads
        WHERE status = 'active' AND (is_archived IS NULL OR is_archived = false)
          AND (
            LOWER(title) LIKE ? OR LOWER(description) LIKE ? OR LOWER(product_name) LIKE ?
            OR LOWER(brand) LIKE ? OR LOWER(category) LIKE ? OR LOWER(city) LIKE ? OR LOWER(country) LIKE ?
          )
        ORDER BY views DESC, favorites DESC
        LIMIT ?
    `).all(pattern, pattern, pattern, pattern, pattern, pattern, pattern, candidateLimit);

    results.ads = ads
      .map(ad => ({ ...ad, ai_score: calculateAdScore(ad, q) }))
      .sort((a, b) => b.ai_score - a.ai_score)
      .slice(0, 20);

    const products = db.prepare(`
        SELECT * FROM products
        WHERE LOWER(name) LIKE ? OR LOWER(description) LIKE ? OR LOWER(category) LIKE ?
        LIMIT ?
    `).all(pattern, pattern, pattern, candidateLimit);

    results.products = products
      .map(p => ({ ...p, ai_score: calculateProductScore(p, q) }))
      .sort((a, b) => b.ai_score - a.ai_score)
      .slice(0, 20);

    const brands = db.prepare(`
        SELECT * FROM brands
        WHERE LOWER(name) LIKE ? OR LOWER(description) LIKE ? OR LOWER(country) LIKE ?
        LIMIT ?
    `).all(pattern, pattern, pattern, 50);

    results.brands = brands.slice(0, 10);

    // Log search
    db.prepare(`INSERT INTO ai_search_logs (user_id, query, results_count) VALUES (?, ?, ?)`)
        .run(filters.user_id || null, query, results.ads.length + results.products.length + results.brands.length);

    return results;
}

function calculateAdScore(ad, query) {
    let score = 0;
    const title = (ad.title || '').toLowerCase();
    const desc = (ad.description || '').toLowerCase();
    const brand = (ad.brand || '').toLowerCase();
    const category = (ad.category || '').toLowerCase();
    if (title.includes(query)) score += 10;
    if (brand.includes(query)) score += 8;
    if (category.includes(query)) score += 6;
    if (desc.includes(query)) score += 4;
    score += Math.min(Number(ad.views || 0) / 100, 5);
    score += Math.min(Number(ad.favorites || 0) / 10, 3);
    return score;
}

function calculateProductScore(product, query) {
    let score = 0;
    const name = (product.name || '').toLowerCase();
    const desc = (product.description || '').toLowerCase();
    const category = (product.category || '').toLowerCase();
    if (name.includes(query)) score += 10;
    if (category.includes(query)) score += 6;
    if (desc.includes(query)) score += 4;
    return score;
}

// ===== 2. AI Recommendations Engine =====
function aiRecommend(userId, limit = 10) {
    // Get user's viewed/favorited items
    const viewedAds = db.prepare(`SELECT ad_id FROM ad_views WHERE user_id = ?`).all(userId);
    const favoritedAds = db.prepare(`SELECT ad_id FROM favorites WHERE user_id = ?`).all(userId);
    const viewedProducts = db.prepare(`SELECT product_id FROM product_views WHERE user_id = ?`).all(userId);
    const favoritedProducts = db.prepare(`SELECT product_id FROM product_favorites WHERE user_id = ?`).all(userId);

    const adIds = [...new Set([...viewedAds.map(v => v.ad_id), ...favoritedAds.map(f => f.ad_id)])];
    const productIds = [...new Set([...viewedProducts.map(v => v.product_id), ...favoritedProducts.map(f => f.product_id)])];

    // Get user's interests from viewed items
    const interests = [];
    if (adIds.length > 0) {
        const placeholders = adIds.map(() => '?').join(',');
        const ads = db.prepare(`SELECT category, brand FROM ads WHERE id IN (${placeholders})`).all(...adIds);
        ads.forEach(ad => {
            if (ad.category) interests.push(ad.category);
            if (ad.brand) interests.push(ad.brand);
        });
    }

    // Recommend ads based on interests
    const allAds = db.prepare(`SELECT * FROM ads WHERE status = 'active' AND (is_archived IS NULL OR is_archived = false)`).all();
    const recommendedAds = allAds
        .filter(ad => !adIds.includes(ad.id))
        .map(ad => {
            let score = 0;
            if (ad.category && interests.includes(ad.category)) score += 5;
            if (ad.brand && interests.includes(ad.brand)) score += 4;
            score += Math.min(Number(ad.views || 0) / 100, 3);
            score += Math.min(Number(ad.favorites || 0) / 10, 2);
            return { ...ad, ai_score: score };
        })
        .sort((a, b) => b.ai_score - a.ai_score)
        .slice(0, limit);

    // Save recommendations
    recommendedAds.forEach(ad => {
        db.prepare(`INSERT INTO ai_recommendations (user_id, entity_type, entity_id, score, reason) VALUES (?, ?, ?, ?, ?)`)
            .run(userId, 'ad', ad.id, ad.ai_score, 'Based on your interests');
    });

    return {
        ads: recommendedAds,
        interests: [...new Set(interests)].slice(0, 10),
        based_on: interests.length > 0 ? 'interests' : 'trending'
    };
}

// ===== 3. AI Product Matching =====
function aiProductMatch(productId, limit = 5) {
    const product = db.prepare(`SELECT * FROM products WHERE id = ?`).get(productId);
    if (!product) return [];

    const allProducts = db.prepare(`SELECT * FROM products WHERE id != ?`).all(productId);
    const matches = allProducts.map(p => {
        let score = 0;
        const reasons = [];
        if (p.category && product.category && p.category.toLowerCase() === product.category.toLowerCase()) {
            score += 5;
            reasons.push('Same category');
        }
        if (p.name && product.name) {
            const nameSimilarity = similarity(p.name, product.name);
            if (nameSimilarity > 0.3) {
                score += nameSimilarity * 5;
                reasons.push('Similar name');
            }
        }
        if (p.description && product.description) {
            const descSimilarity = similarity(p.description, product.description);
            if (descSimilarity > 0.2) {
                score += descSimilarity * 3;
                reasons.push('Similar description');
            }
        }
        return { ...p, match_score: score, match_reason: reasons.join(', ') };
    })
    .filter(m => m.match_score > 0)
    .sort((a, b) => b.match_score - a.match_score)
    .slice(0, limit);

    // Save matches
    matches.forEach(m => {
        db.prepare(`INSERT INTO ai_product_matches (product_id, matched_product_id, match_score, match_reason) VALUES (?, ?, ?, ?)`)
            .run(productId, m.id, m.match_score, m.match_reason);
    });

    return matches;
}

// ===== 4. AI Advertisement Matching =====
function aiAdMatch(adId, limit = 5) {
    const ad = db.prepare(`SELECT * FROM ads WHERE id = ?`).get(adId);
    if (!ad) return [];

    const allAds = db.prepare(`SELECT * FROM ads WHERE id != ? AND status = 'active'`).all(adId);
    const matches = allAds.map(a => {
        let score = 0;
        const reasons = [];
        if (a.category && ad.category && a.category.toLowerCase() === ad.category.toLowerCase()) {
            score += 5;
            reasons.push('Same category');
        }
        if (a.brand && ad.brand && a.brand.toLowerCase() === ad.brand.toLowerCase()) {
            score += 4;
            reasons.push('Same brand');
        }
        if (a.city && ad.city && a.city.toLowerCase() === ad.city.toLowerCase()) {
            score += 3;
            reasons.push('Same city');
        }
        if (a.title && ad.title) {
            const titleSimilarity = similarity(a.title, ad.title);
            if (titleSimilarity > 0.3) {
                score += titleSimilarity * 4;
                reasons.push('Similar title');
            }
        }
        return { ...a, match_score: score, match_reason: reasons.join(', ') };
    })
    .filter(m => m.match_score > 0)
    .sort((a, b) => b.match_score - a.match_score)
    .slice(0, limit);

    // Save matches
    matches.forEach(m => {
        db.prepare(`INSERT INTO ai_ad_matches (ad_id, matched_ad_id, match_score, match_reason) VALUES (?, ?, ?, ?)`)
            .run(adId, m.id, m.match_score, m.match_reason);
    });

    return matches;
}

// ===== 5. AI Trend Detection =====
function aiDetectTrends() {
    const trends = [];

    // Detect trending categories
    const categoryTrends = db.prepare(`
        SELECT category, COUNT(*) as count, SUM(views) as views, SUM(favorites) as favorites
        FROM ads
        WHERE status = 'active' AND (is_archived IS NULL OR is_archived = false)
        GROUP BY category
        ORDER BY views DESC, favorites DESC
        LIMIT 10
    `).all();

    categoryTrends.forEach((t, i) => {
        const score = (Number(t.views || 0) * 0.5) + (Number(t.favorites || 0) * 2) + (Number(t.count) * 3);
        const trend = {
            keyword: t.category,
            score,
            category: t.category
        };
        trends.push(trend);
        db.prepare(`INSERT INTO ai_trends (keyword, score, category) VALUES (?, ?, ?)`)
            .run(trend.keyword, trend.score, trend.category);
    });

    // Detect trending brands
    const brandTrends = db.prepare(`
        SELECT brand, COUNT(*) as count, SUM(views) as views, SUM(favorites) as favorites
        FROM ads
        WHERE status = 'active' AND (is_archived IS NULL OR is_archived = false) AND brand IS NOT NULL
        GROUP BY brand
        ORDER BY views DESC, favorites DESC
        LIMIT 10
    `).all();

    brandTrends.forEach((t, i) => {
        const score = (Number(t.views || 0) * 0.5) + (Number(t.favorites || 0) * 2) + (Number(t.count) * 3);
        const trend = {
            keyword: t.brand,
            score,
            category: t.brand
        };
        trends.push(trend);
        db.prepare(`INSERT INTO ai_trends (keyword, score, category) VALUES (?, ?, ?)`)
            .run(trend.keyword, trend.score, trend.category);
    });

    // Detect trending cities
    const cityTrends = db.prepare(`
        SELECT city, COUNT(*) as count, SUM(views) as views
        FROM ads
        WHERE status = 'active' AND (is_archived IS NULL OR is_archived = false) AND city IS NOT NULL
        GROUP BY city
        ORDER BY views DESC
        LIMIT 10
    `).all();

    cityTrends.forEach((t, i) => {
        const score = (Number(t.views || 0) * 0.5) + (Number(t.count) * 3);
        const trend = {
            keyword: t.city,
            score,
            category: t.city
        };
        trends.push(trend);
        db.prepare(`INSERT INTO ai_trends (keyword, score, category) VALUES (?, ?, ?)`)
            .run(trend.keyword, trend.score, trend.category);
    });

    return trends.sort((a, b) => b.score - a.score).slice(0, 20);
}

// ===== 6. AI Fraud Detection =====
function aiDetectFraud(entityType, entityId) {
    const fraudFlags = [];
    let fraudScore = 0;

    if (entityType === 'review') {
        const review = db.prepare(`SELECT * FROM reviews WHERE id = ?`).get(entityId);
        if (review) {
            // Check for suspicious patterns
            if (review.review_text && review.review_text.length < 10) {
                fraudScore += 30;
                fraudFlags.push('Very short review text');
            }
            if (review.rating === 5 && review.review_text && review.review_text.length < 20) {
                fraudScore += 20;
                fraudFlags.push('High rating with minimal text');
            }
            // Check user's review history
            const userReviews = db.prepare(`SELECT COUNT(*) as count FROM reviews WHERE user_id = ?`).get(review.user_id);
            if (userReviews.count > 20) {
                fraudScore += 15;
                fraudFlags.push('Unusually high review count');
            }
        }
    } else if (entityType === 'ad') {
        const ad = db.prepare(`SELECT * FROM ads WHERE id = ?`).get(entityId);
        if (ad) {
            if (!ad.title || ad.title.length < 5) {
                fraudScore += 25;
                fraudFlags.push('Suspiciously short title');
            }
            if (ad.views > 10000 && ad.favorites === 0) {
                fraudScore += 20;
                fraudFlags.push('High views with no favorites');
            }
        }
    } else if (entityType === 'user') {
        const user = db.prepare(`SELECT * FROM users WHERE id = ?`).get(entityId);
        if (user) {
            const userAds = db.prepare(`SELECT COUNT(*) as count FROM ads WHERE advertiser_id = ?`).get(entityId);
            if (userAds.count > 50) {
                fraudScore += 20;
                fraudFlags.push('Unusually high ad count');
            }
        }
    }

    const result = {
        entity_type: entityType,
        entity_id: entityId,
        fraud_score: fraudScore,
        fraud_type: fraudScore > 50 ? 'high_risk' : fraudScore > 20 ? 'suspicious' : 'low_risk',
        details: JSON.stringify(fraudFlags),
        status: fraudScore > 20 ? 'flagged' : 'clean'
    };

    db.prepare(`INSERT INTO ai_fraud_detections (entity_type, entity_id, fraud_score, fraud_type, details, status) VALUES (?, ?, ?, ?, ?, ?)`)
        .run(result.entity_type, result.entity_id, result.fraud_score, result.fraud_type, result.details, result.status);

    return result;
}

// ===== 7. AI Spam Detection =====
function aiDetectSpam(contentType, contentId) {
    const spamFlags = [];
    let spamScore = 0;

    if (contentType === 'review') {
        const review = db.prepare(`SELECT * FROM reviews WHERE id = ?`).get(contentId);
        if (review && review.review_text) {
            const text = review.review_text.toLowerCase();
            const spamKeywords = ['buy now', 'click here', 'free money', 'make money', 'earn fast', 'limited offer', 'act now', 'guaranteed'];
            spamKeywords.forEach(keyword => {
                if (text.includes(keyword)) {
                    spamScore += 20;
                    spamFlags.push(`Contains spam keyword: ${keyword}`);
                }
            });
            if (text.includes('http') || text.includes('www.')) {
                spamScore += 15;
                spamFlags.push('Contains URL');
            }
            if (text.split(' ').length < 5) {
                spamScore += 10;
                spamFlags.push('Very short content');
            }
        }
    } else if (contentType === 'ad') {
        const ad = db.prepare(`SELECT * FROM ads WHERE id = ?`).get(contentId);
        if (ad && ad.description) {
            const text = ad.description.toLowerCase();
            const spamKeywords = ['buy now', 'click here', 'free money', 'make money', 'earn fast', 'limited offer', 'act now', 'guaranteed'];
            spamKeywords.forEach(keyword => {
                if (text.includes(keyword)) {
                    spamScore += 15;
                    spamFlags.push(`Contains spam keyword: ${keyword}`);
                }
            });
        }
    }

    const result = {
        content_type: contentType,
        content_id: contentId,
        spam_score: spamScore,
        spam_type: spamScore > 50 ? 'high_spam' : spamScore > 20 ? 'suspicious' : 'clean',
        details: JSON.stringify(spamFlags),
        status: spamScore > 20 ? 'flagged' : 'clean'
    };

    db.prepare(`INSERT INTO ai_spam_detections (content_type, content_id, spam_score, spam_type, details, status) VALUES (?, ?, ?, ?, ?, ?)`)
        .run(result.content_type, result.content_id, result.spam_score, result.spam_type, result.details, result.status);

    return result;
}

// ===== 8. AI Content Moderation =====
function aiModerateContent(contentType, contentId) {
    const categories = [];
    let moderationScore = 0;

    let content = '';
    if (contentType === 'ad') {
        const ad = db.prepare(`SELECT * FROM ads WHERE id = ?`).get(contentId);
        content = `${ad?.title || ''} ${ad?.description || ''}`.toLowerCase();
    } else if (contentType === 'review') {
        const review = db.prepare(`SELECT * FROM reviews WHERE id = ?`).get(contentId);
        content = (review?.review_text || '').toLowerCase();
    } else if (contentType === 'message') {
        const message = db.prepare(`SELECT * FROM messages WHERE id = ?`).get(contentId);
        content = (message?.message || '').toLowerCase();
    }

    const moderationRules = {
        'hate_speech': ['hate', 'racist', 'discriminate', 'nazi'],
        'violence': ['kill', 'attack', 'bomb', 'weapon', 'fight'],
        'sexual_content': ['sex', 'porn', 'nude', 'explicit'],
        'harassment': ['stupid', 'idiot', 'dumb', 'loser'],
        'misinformation': ['fake news', 'conspiracy', 'hoax'],
        'spam': ['buy now', 'click here', 'free money', 'make money']
    };

    Object.entries(moderationRules).forEach(([category, keywords]) => {
        const matches = keywords.filter(keyword => content.includes(keyword));
        if (matches.length > 0) {
            categories.push(category);
            moderationScore += matches.length * 20;
        }
    });

    const result = {
        content_type: contentType,
        content_id: contentId,
        moderation_score: moderationScore,
        categories: JSON.stringify(categories),
        status: moderationScore > 50 ? 'rejected' : moderationScore > 20 ? 'review' : 'approved'
    };

    db.prepare(`INSERT INTO ai_content_moderations (content_type, content_id, moderation_score, categories, status) VALUES (?, ?, ?, ?, ?)`)
        .run(result.content_type, result.content_id, result.moderation_score, result.categories, result.status);

    return result;
}

// ===== 9. AI Auto Categorization =====
function detectCategory(title = '', description = '') {
    const text = `${title} ${description}`.toLowerCase();
    const categoryKeywords = {
        'Electronics': ['phone', 'computer', 'laptop', 'tv', 'camera', 'electronic', 'gadget'],
        'Vehicles': ['car', 'vehicle', 'motorcycle', 'truck', 'bike'],
        'Real Estate': ['house', 'apartment', 'property', 'land', 'villa', 'rent'],
        'Fashion': ['clothing', 'dress', 'shirt', 'shoes', 'fashion', 'wear'],
        'Beauty': ['cosmetic', 'beauty', 'makeup', 'skincare', 'perfume'],
        'Home & Garden': ['furniture', 'home', 'garden', 'decor', 'kitchen'],
        'Sports': ['sport', 'fitness', 'gym', 'football', 'basketball'],
        'Books': ['book', 'novel', 'magazine', 'reading'],
        'Services': ['service', 'repair', 'cleaning', 'consulting'],
        'Jobs': ['job', 'work', 'employment', 'career'],
        'Tourism': ['travel', 'hotel', 'tour', 'vacation', 'trip'],
        'Restaurants': ['restaurant', 'food', 'cafe', 'coffee', 'meal'],
        'Education': ['course', 'education', 'training', 'learn', 'tutor'],
        'Gaming': ['game', 'gaming', 'console', 'playstation', 'xbox'],
        'Pets': ['pet', 'dog', 'cat', 'animal'],
        'Agriculture': ['agriculture', 'farm', 'crop', 'harvest'],
        'Industrial': ['industrial', 'machine', 'equipment', 'factory'],
        'Health': ['health', 'medical', 'medicine', 'clinic'],
        'Baby Products': ['baby', 'infant', 'toddler', 'diaper'],
        'Jewelry': ['jewelry', 'watch', 'ring', 'necklace', 'gold']
    };

    let bestCategory = 'Other';
    let bestScore = 0;
    Object.entries(categoryKeywords).forEach(([category, keywords]) => {
        let score = 0;
        keywords.forEach(keyword => {
            if (text.includes(keyword)) score += 2;
        });
        if (score > bestScore) {
            bestScore = score;
            bestCategory = category;
        }
    });
    return bestCategory;
}

function aiAutoCategorize(entityType, entityId) {
    let text = '';
    if (entityType === 'ad') {
        const ad = db.prepare(`SELECT * FROM ads WHERE id = ?`).get(entityId);
        text = `${ad?.title || ''} ${ad?.description || ''} ${ad?.product_name || ''}`.toLowerCase();
    } else if (entityType === 'product') {
        const product = db.prepare(`SELECT * FROM products WHERE id = ?`).get(entityId);
        text = `${product?.name || ''} ${product?.description || ''}`.toLowerCase();
    }

    const categoryKeywords = {
        'Electronics': ['phone', 'computer', 'laptop', 'tv', 'camera', 'electronic', 'gadget'],
        'Vehicles': ['car', 'vehicle', 'motorcycle', 'truck', 'bike'],
        'Real Estate': ['house', 'apartment', 'property', 'land', 'villa', 'rent'],
        'Fashion': ['clothing', 'dress', 'shirt', 'shoes', 'fashion', 'wear'],
        'Beauty': ['cosmetic', 'beauty', 'makeup', 'skincare', 'perfume'],
        'Home & Garden': ['furniture', 'home', 'garden', 'decor', 'kitchen'],
        'Sports': ['sport', 'fitness', 'gym', 'football', 'basketball'],
        'Books': ['book', 'novel', 'magazine', 'reading'],
        'Services': ['service', 'repair', 'cleaning', 'consulting'],
        'Jobs': ['job', 'work', 'employment', 'career'],
        'Tourism': ['travel', 'hotel', 'tour', 'vacation', 'trip'],
        'Restaurants': ['restaurant', 'food', 'cafe', 'coffee', 'meal'],
        'Education': ['course', 'education', 'training', 'learn', 'tutor'],
        'Gaming': ['game', 'gaming', 'console', 'playstation', 'xbox'],
        'Pets': ['pet', 'dog', 'cat', 'animal'],
        'Agriculture': ['agriculture', 'farm', 'crop', 'harvest'],
        'Industrial': ['industrial', 'machine', 'equipment', 'factory'],
        'Health': ['health', 'medical', 'medicine', 'clinic'],
        'Baby Products': ['baby', 'infant', 'toddler', 'diaper'],
        'Jewelry': ['jewelry', 'watch', 'ring', 'necklace', 'gold']
    };

    let bestCategory = 'Other';
    let bestScore = 0;
    const scores = [];

    Object.entries(categoryKeywords).forEach(([category, keywords]) => {
        let score = 0;
        keywords.forEach(keyword => {
            if (text.includes(keyword)) score += 2;
        });
        if (score > 0) {
            scores.push({ category, score });
            if (score > bestScore) {
                bestScore = score;
                bestCategory = category;
            }
        }
    });

    const confidence = bestScore > 0 ? Math.min(bestScore / 5, 1) : 0.1;

    const result = {
        entity_type: entityType,
        entity_id: entityId,
        suggested_category: bestCategory,
        confidence,
        applied: 0
    };

    db.prepare(`INSERT INTO ai_auto_categorizations (entity_type, entity_id, suggested_category, confidence, applied) VALUES (?, ?, ?, ?, ?)`)
        .run(result.entity_type, result.entity_id, result.suggested_category, result.confidence, result.applied);

    return result;
}

// ===== 10. AI Smart Tags =====
function aiGenerateSmartTags(entityType, entityId) {
    let text = '';
    if (entityType === 'ad') {
        const ad = db.prepare(`SELECT * FROM ads WHERE id = ?`).get(entityId);
        text = `${ad?.title || ''} ${ad?.description || ''} ${ad?.product_name || ''} ${ad?.brand || ''} ${ad?.category || ''}`.toLowerCase();
    } else if (entityType === 'product') {
        const product = db.prepare(`SELECT * FROM products WHERE id = ?`).get(entityId);
        text = `${product?.name || ''} ${product?.description || ''} ${product?.category || ''}`.toLowerCase();
    }

    const stopWords = new Set(['the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for', 'of', 'with', 'by', 'from', 'up', 'about', 'into', 'over', 'after']);
    const words = text.split(/\s+/).filter(w => w.length > 3 && !stopWords.has(w));
    const wordCount = {};
    words.forEach(w => {
        wordCount[w] = (wordCount[w] || 0) + 1;
    });

    const tags = Object.entries(wordCount)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 10)
        .map(([word, count]) => {
            const confidence = Math.min(count / 3, 1);
            db.prepare(`INSERT INTO ai_smart_tags (entity_type, entity_id, tag, confidence) VALUES (?, ?, ?, ?)`)
                .run(entityType, entityId, word, confidence);
            return { tag: word, confidence };
        });

    return tags;
}

// ===== 11. AI SEO Generator =====
function generateSeoTitle(title = '') {
    const cleanTitle = title.trim();
    if (!cleanTitle) return '';
    if (cleanTitle.length <= 60) return cleanTitle;
    return cleanTitle.slice(0, 57) + '...';
}

function generateSeoDescription(description = '') {
    const cleanDescription = description.trim();
    if (!cleanDescription) return '';
    if (cleanDescription.length <= 160) return cleanDescription;
    return cleanDescription.slice(0, 157) + '...';
}

function aiGenerateSeo(entityType, entityId) {
    let title = '';
    let description = '';
    let keywords = [];

    if (entityType === 'ad') {
        const ad = db.prepare(`SELECT * FROM ads WHERE id = ?`).get(entityId);
        title = ad?.title || '';
        description = ad?.description || '';
        keywords = [ad?.product_name, ad?.brand, ad?.category, ad?.city, ad?.country].filter(Boolean);
    } else if (entityType === 'product') {
        const product = db.prepare(`SELECT * FROM products WHERE id = ?`).get(entityId);
        title = product?.name || '';
        description = product?.description || '';
        keywords = [product?.name, product?.category].filter(Boolean);
    }

    const seoTitle = title.length > 60 ? title.slice(0, 57) + '...' : title;
    const metaDescription = description.length > 160 ? description.slice(0, 157) + '...' : description;
    const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

    const result = {
        entity_type: entityType,
        entity_id: entityId,
        title: seoTitle,
        meta_description: metaDescription,
        keywords: keywords.join(', '),
        slug
    };

    db.prepare(`INSERT INTO ai_seo_generations (entity_type, entity_id, title, meta_description, keywords, slug) VALUES (?, ?, ?, ?, ?, ?)`)
        .run(result.entity_type, result.entity_id, result.title, result.meta_description, result.keywords, result.slug);

    return result;
}

// ===== 12. AI Product Description Generator =====
function aiGenerateProductDescription(productId, tone = 'professional') {
    const product = db.prepare(`SELECT * FROM products WHERE id = ?`).get(productId);
    if (!product) return null;

    const name = product.name || 'this product';
    const category = product.category || 'product';
    const brand = product.brand_name || 'our brand';

    const templates = {
        professional: `Introducing ${name} from ${brand}. This premium ${category} is designed to deliver exceptional quality and performance. Perfect for those who demand the best, ${name} combines innovative features with reliable craftsmanship. Experience the difference that quality makes.`,
        casual: `Check out ${name}! It's a great ${category} that we're really excited about. Made by ${brand}, it's perfect for everyday use. You'll love how it looks and works.`,
        luxury: `Discover the exquisite ${name} by ${brand}. Crafted with meticulous attention to detail, this ${category} represents the pinnacle of luxury and sophistication. A true statement piece for discerning customers.`,
        eco: `Meet ${name} - an eco-friendly ${category} from ${brand}. We're committed to sustainability without compromising on quality. Choose ${name} for a greener tomorrow.`
    };

    const description = templates[tone] || templates.professional;

    db.prepare(`INSERT INTO ai_description_generations (entity_type, entity_id, description, tone) VALUES (?, ?, ?, ?)`)
        .run('product', productId, description, tone);

    return { entity_type: 'product', entity_id: productId, description, tone };
}

// ===== 13. AI Advertisement Description Generator =====
function aiGenerateAdDescription(adId, tone = 'persuasive') {
    const ad = db.prepare(`SELECT * FROM ads WHERE id = ?`).get(adId);
    if (!ad) return null;

    const title = ad.title || 'this offer';
    const product = ad.product_name || 'product';
    const brand = ad.brand || 'our brand';
    const category = ad.category || 'product';

    const templates = {
        persuasive: `Don't miss out on ${title}! This incredible ${product} from ${brand} is exactly what you've been looking for. With premium quality and unbeatable value, it's the smart choice for savvy shoppers. Act now before it's gone!`,
        informative: `${title} - ${product} by ${brand}. This ${category} offers excellent features and reliable performance. Available now at competitive prices. Contact us for more details.`,
        urgent: `LIMITED TIME OFFER! Get ${title} today. This ${product} from ${brand} won't last long at this price. Order now and take advantage of this exclusive deal!`,
        professional: `Presenting ${title} - a premium ${product} from ${brand}. Engineered for excellence, this ${category} delivers outstanding results. Trusted by professionals and consumers alike.`
    };

    const description = templates[tone] || templates.persuasive;

    db.prepare(`INSERT INTO ai_description_generations (entity_type, entity_id, description, tone) VALUES (?, ?, ?, ?)`)
        .run('ad', adId, description, tone);

    return { entity_type: 'ad', entity_id: adId, description, tone };
}

// ===== 14. AI Analytics Assistant =====
function aiAnalyticsAssistant(userId) {
    const userAds = db.prepare(`SELECT * FROM ads WHERE advertiser_id = ?`).all(userId);
    const totalViews = userAds.reduce((sum, ad) => sum + Number(ad.views || 0), 0);
    const totalClicks = userAds.reduce((sum, ad) => sum + Number(ad.clicks || 0), 0);
    const totalFavorites = userAds.reduce((sum, ad) => sum + Number(ad.favorites || 0), 0);
    const totalShares = userAds.reduce((sum, ad) => sum + Number(ad.shares || 0), 0);

    const insights = [];
    if (totalViews > 0) {
        const ctr = (totalClicks / totalViews) * 100;
        insights.push({
            metric: 'click_through_rate',
            value: ctr.toFixed(2) + '%',
            insight: ctr > 5 ? 'Excellent CTR! Your ads are performing well.' : ctr > 2 ? 'Good CTR. Consider optimizing your ad copy.' : 'Low CTR. Try improving your ad visuals and headlines.'
        });
    }
    if (totalFavorites > 0) {
        insights.push({
            metric: 'favorites',
            value: totalFavorites,
            insight: 'Your ads are being saved by users, indicating strong interest.'
        });
    }
    if (userAds.length > 0) {
        const bestAd = userAds.sort((a, b) => Number(b.views || 0) - Number(a.views || 0))[0];
        insights.push({
            metric: 'best_performing_ad',
            value: bestAd.title,
            insight: `Your best performing ad is "${bestAd.title}" with ${bestAd.views || 0} views.`
        });
    }

    const result = {
        user_id: userId,
        metrics: {
            total_ads: userAds.length,
            total_views: totalViews,
            total_clicks: totalClicks,
            total_favorites: totalFavorites,
            total_shares: totalShares
        },
        insights
    };

    db.prepare(`INSERT INTO ai_analytics (user_id, metric_type, metric_value, period) VALUES (?, ?, ?, ?)`)
        .run(userId, 'dashboard', JSON.stringify(result), 'all');

    return result;
}

// ===== 15. AI Chat Assistant =====
async function aiAssistant(message) {
    const msg = (message || '').toLowerCase();
    let answer = '';

    if (msg.includes('hello') || msg.includes('hi') || msg.includes('salam')) {
        answer = 'Hello! I\'m your AI assistant. I can help you with search, recommendations, analytics, and more. How can I assist you today?';
    } else if (msg.includes('search') || msg.includes('find')) {
        answer = 'I can help you search for ads, products, and brands. Try asking "search for phones" or "find cars in Casablanca".';
    } else if (msg.includes('recommend') || msg.includes('suggest')) {
        answer = 'I can provide personalized recommendations based on your interests and browsing history. Try asking "recommend products for me".';
    } else if (msg.includes('analytics') || msg.includes('performance') || msg.includes('stats')) {
        answer = 'I can analyze your ad performance and provide insights. Try asking "show my analytics" or "how are my ads performing?".';
    } else if (msg.includes('trend') || msg.includes('popular')) {
        answer = 'I can show you current market trends. Try asking "what are the trending categories?" or "what\'s popular right now?".';
    } else if (msg.includes('price') || msg.includes('cost')) {
        answer = 'I can help you understand pricing. Check our pricing page for subscription plans, or ask about specific product prices.';
    } else if (msg.includes('help') || msg.includes('support')) {
        answer = 'I can help with: 1) Searching ads and products 2) Getting recommendations 3) Analyzing performance 4) Detecting trends 5) Generating descriptions. What would you like to know?';
    } else if (msg.includes('thank')) {
        answer = 'You\'re welcome! Feel free to ask me anything else.';
    } else {
        answer = 'I understand you\'re asking about "' + message + '". I can help with search, recommendations, analytics, trends, and more. Try asking me something specific like "search for electronics" or "recommend products".';
    }

    return answer;
}

function aiChat(userId, message, sessionId = null) {
    if (!sessionId) {
        const sessionName = message.slice(0, 50);
        const session = db.prepare(`INSERT INTO ai_chat_sessions (user_id, session_name) VALUES (?, ?)`).run(userId, sessionName);
        sessionId = session.lastInsertRowid;
    }

    db.prepare(`INSERT INTO ai_chat_messages (session_id, sender, message) VALUES (?, ?, ?)`)
        .run(sessionId, 'user', message);

    const msg = message.toLowerCase();
    let response = '';

    if (msg.includes('hello') || msg.includes('hi') || msg.includes('salam')) {
        response = 'Hello! I\'m your AI assistant. I can help you with search, recommendations, analytics, and more. How can I assist you today?';
    } else if (msg.includes('search') || msg.includes('find')) {
        response = 'I can help you search for ads, products, and brands. Try asking "search for phones" or "find cars in Casablanca".';
    } else if (msg.includes('recommend') || msg.includes('suggest')) {
        response = 'I can provide personalized recommendations based on your interests and browsing history. Try asking "recommend products for me".';
    } else if (msg.includes('analytics') || msg.includes('performance') || msg.includes('stats')) {
        response = 'I can analyze your ad performance and provide insights. Try asking "show my analytics" or "how are my ads performing?".';
    } else if (msg.includes('trend') || msg.includes('popular')) {
        response = 'I can show you current market trends. Try asking "what are the trending categories?" or "what\'s popular right now?".';
    } else if (msg.includes('price') || msg.includes('cost')) {
        response = 'I can help you understand pricing. Check our pricing page for subscription plans, or ask about specific product prices.';
    } else if (msg.includes('help') || msg.includes('support')) {
        response = 'I can help with: 1) Searching ads and products 2) Getting recommendations 3) Analyzing performance 4) Detecting trends 5) Generating descriptions. What would you like to know?';
    } else if (msg.includes('thank')) {
        response = 'You\'re welcome! Feel free to ask me anything else.';
    } else {
        response = 'I understand you\'re asking about "' + message + '". I can help with search, recommendations, analytics, trends, and more. Try asking me something specific like "search for electronics" or "recommend products".';
    }

    db.prepare(`INSERT INTO ai_chat_messages (session_id, sender, message) VALUES (?, ?, ?)`)
        .run(sessionId, 'assistant', response);

    return { session_id: sessionId, response };
}

// ===== 16. AI Brand Intelligence =====
function aiBrandIntelligence(brandId) {
    const brand = db.prepare(`SELECT * FROM brands WHERE id = ?`).get(brandId);
    if (!brand) return null;

    const ads = db.prepare(`SELECT * FROM ads WHERE brand = ?`).all(brand.name);
    const totalViews = ads.reduce((sum, ad) => sum + Number(ad.views || 0), 0);
    const totalFavorites = ads.reduce((sum, ad) => sum + Number(ad.favorites || 0), 0);
    const totalClicks = ads.reduce((sum, ad) => sum + Number(ad.clicks || 0), 0);

    const products = db.prepare(`SELECT * FROM products WHERE brand_id = ?`).all(brandId);
    const followers = db.prepare(`SELECT COUNT(*) as count FROM followers WHERE following_type = 'brand' AND following_id = ?`).get(brandId);

    const insights = [];
    if (totalViews > 1000) insights.push('Strong brand visibility with high view counts');
    if (totalFavorites > 100) insights.push('High user engagement with strong favorite rates');
    if (products.length > 10) insights.push('Extensive product catalog');
    if (followers.count > 50) insights.push('Growing brand following');

    const result = {
        brand_id: brandId,
        brand_name: brand.name,
        metrics: {
            total_ads: ads.length,
            total_views: totalViews,
            total_favorites: totalFavorites,
            total_clicks: totalClicks,
            total_products: products.length,
            followers: followers.count
        },
        insights
    };

    db.prepare(`INSERT INTO ai_brand_intelligence (brand_id, brand_name, metrics, insights) VALUES (?, ?, ?, ?)`)
        .run(brandId, brand.name, JSON.stringify(result.metrics), JSON.stringify(insights));

    return result;
}

// ===== 17. AI Competitor Analysis =====
function aiCompetitorAnalysis(brandId) {
    const brand = db.prepare(`SELECT * FROM brands WHERE id = ?`).get(brandId);
    if (!brand) return null;

    const allBrands = db.prepare(`SELECT * FROM brands WHERE id != ?`).all(brandId);
    const competitors = allBrands.map(competitor => {
        const competitorAds = db.prepare(`SELECT * FROM ads WHERE brand = ?`).all(competitor.name);
        const totalViews = competitorAds.reduce((sum, ad) => sum + Number(ad.views || 0), 0);
        const totalFavorites = competitorAds.reduce((sum, ad) => sum + Number(ad.favorites || 0), 0);
        const totalClicks = competitorAds.reduce((sum, ad) => sum + Number(ad.clicks || 0), 0);

        const analysis = {
            competitor_id: competitor.id,
            competitor_name: competitor.name,
            metrics: {
                total_ads: competitorAds.length,
                total_views: totalViews,
                total_favorites: totalFavorites,
                total_clicks: totalClicks
            },
            strengths: [],
            weaknesses: []
        };

        if (totalViews > 5000) analysis.strengths.push('High visibility');
        if (competitorAds.length > 20) analysis.strengths.push('Large ad portfolio');
        if (totalFavorites > 500) analysis.strengths.push('Strong engagement');
        if (totalViews < 100) analysis.weaknesses.push('Low visibility');
        if (competitorAds.length < 5) analysis.weaknesses.push('Small ad portfolio');

        db.prepare(`INSERT INTO ai_competitor_analysis (brand_id, competitor_id, analysis_data) VALUES (?, ?, ?)`)
            .run(brandId, competitor.id, JSON.stringify(analysis));

        return analysis;
    });

    return competitors.sort((a, b) => b.metrics.total_views - a.metrics.total_views).slice(0, 10);
}

// ===== 18. AI Customer Behavior Analysis =====
function aiCustomerBehavior(userId) {
    const viewedAds = db.prepare(`SELECT * FROM ad_views WHERE user_id = ?`).all(userId);
    const favoritedAds = db.prepare(`SELECT * FROM favorites WHERE user_id = ?`).all(userId);
    const viewedProducts = db.prepare(`SELECT * FROM product_views WHERE user_id = ?`).all(userId);
    const favoritedProducts = db.prepare(`SELECT * FROM product_favorites WHERE user_id = ?`).all(userId);
    const searches = db.prepare(`SELECT * FROM search_logs WHERE user_id = ?`).all(userId);

    const behaviors = {
        user_id: userId,
        metrics: {
            ads_viewed: viewedAds.length,
            ads_favorited: favoritedAds.length,
            products_viewed: viewedProducts.length,
            products_favorited: favoritedProducts.length,
            searches: searches.length
        },
        patterns: [],
        recommendations: []
    };

    if (viewedAds.length > 10) behaviors.patterns.push('Active ad browsing behavior');
    if (favoritedAds.length > 5) behaviors.patterns.push('Strong interest in saving ads');
    if (searches.length > 10) behaviors.patterns.push('Frequent search activity');
    if (viewedProducts.length > 5) behaviors.patterns.push('Product exploration behavior');

    // Get favorite categories
    const adIds = favoritedAds.map(f => f.ad_id);
    if (adIds.length > 0) {
        const placeholders = adIds.map(() => '?').join(',');
        const ads = db.prepare(`SELECT category FROM ads WHERE id IN (${placeholders})`).all(...adIds);
        const categories = {};
        ads.forEach(ad => {
            if (ad.category) categories[ad.category] = (categories[ad.category] || 0) + 1;
        });
        const topCategories = Object.entries(categories).sort((a, b) => b[1] - a[1]).slice(0, 3);
        topCategories.forEach(([category, count]) => {
            behaviors.recommendations.push(`User shows strong interest in ${category} (${count} favorites)`);
        });
    }

    db.prepare(`INSERT INTO ai_customer_behavior (user_id, behavior_type, behavior_data) VALUES (?, ?, ?)`)
        .run(userId, 'analysis', JSON.stringify(behaviors));

    return behaviors;
}

// ===== 19. AI Demand Prediction =====
function aiPredictDemand(productId) {
    const product = db.prepare(`SELECT * FROM products WHERE id = ?`).get(productId);
    if (!product) return null;

    const views = db.prepare(`SELECT COUNT(*) as count FROM product_views WHERE product_id = ?`).get(productId);
    const favorites = db.prepare(`SELECT COUNT(*) as count FROM product_favorites WHERE product_id = ?`).get(productId);
    const ads = db.prepare(`SELECT COUNT(*) as count FROM ads WHERE product_name = ?`).all(product.name);

    // Simple demand prediction based on engagement
    const baseDemand = 50;
    const viewFactor = Math.min(Number(views.count) * 0.5, 30);
    const favoriteFactor = Math.min(Number(favorites.count) * 2, 20);
    const adFactor = Math.min(ads.length * 5, 20);
    const predictedDemand = baseDemand + viewFactor + favoriteFactor + adFactor;
    const confidence = Math.min((viewFactor + favoriteFactor + adFactor) / 70, 0.95);

    const result = {
        product_id: productId,
        predicted_demand: Math.round(predictedDemand),
        confidence: Math.round(confidence * 100) / 100,
        period: '30d',
        data: JSON.stringify({
            views: views.count,
            favorites: favorites.count,
            related_ads: ads.length,
            base_demand: baseDemand
        })
    };

    db.prepare(`INSERT INTO ai_demand_predictions (product_id, predicted_demand, confidence, period, data) VALUES (?, ?, ?, ?, ?)`)
        .run(result.product_id, result.predicted_demand, result.confidence, result.period, result.data);

    return result;
}

// ===== 20. AI Marketplace Insights =====
function aiMarketplaceInsights() {
    const insights = [];

    // Total marketplace stats
    const totalAds = db.prepare(`SELECT COUNT(*) as count FROM ads WHERE status = 'active'`).get();
    const totalProducts = db.prepare(`SELECT COUNT(*) as count FROM products`).get();
    const totalBrands = db.prepare(`SELECT COUNT(*) as count FROM brands`).get();
    const totalUsers = db.prepare(`SELECT COUNT(*) as count FROM users`).get();
    const totalViews = db.prepare(`SELECT COALESCE(SUM(views), 0) as total FROM ads`).get();

    insights.push({
        type: 'marketplace_overview',
        data: {
            total_ads: totalAds.count,
            total_products: totalProducts.count,
            total_brands: totalBrands.count,
            total_users: totalUsers.count,
            total_views: totalViews.total
        }
    });

    // Top categories
    const topCategories = db.prepare(`
        SELECT category, COUNT(*) as count, SUM(views) as views
        FROM ads WHERE status = 'active' AND category IS NOT NULL
        GROUP BY category ORDER BY views DESC LIMIT 5
    `).all();
    insights.push({ type: 'top_categories', data: topCategories });

    // Top cities
    const topCities = db.prepare(`
        SELECT city, COUNT(*) as count, SUM(views) as views
        FROM ads WHERE status = 'active' AND city IS NOT NULL
        GROUP BY city ORDER BY views DESC LIMIT 5
    `).all();
    insights.push({ type: 'top_cities', data: topCities });

    // Top brands
    const topBrands = db.prepare(`
        SELECT brand, COUNT(*) as count, SUM(views) as views
        FROM ads WHERE status = 'active' AND brand IS NOT NULL
        GROUP BY brand ORDER BY views DESC LIMIT 5
    `).all();
    insights.push({ type: 'top_brands', data: topBrands });

    // Engagement metrics
    const engagement = db.prepare(`
        SELECT COALESCE(SUM(favorites), 0) as favorites, COALESCE(SUM(clicks), 0) as clicks, COALESCE(SUM(shares), 0) as shares
        FROM ads WHERE status = 'active'
    `).get();
    insights.push({ type: 'engagement', data: engagement });

    // Save insights
    insights.forEach(insight => {
        db.prepare(`INSERT INTO ai_marketplace_insights (insight_type, insight_data) VALUES (?, ?)`)
            .run(insight.type, JSON.stringify(insight.data));
    });

    return insights;
}

// ===== Helper: String similarity =====
function similarity(str1, str2) {
    const s1 = str1.toLowerCase();
    const s2 = str2.toLowerCase();
    const words1 = new Set(s1.split(/\s+/));
    const words2 = new Set(s2.split(/\s+/));
    let common = 0;
    words1.forEach(w => {
        if (words2.has(w)) common++;
    });
    const total = Math.max(words1.size, words2.size);
    return total > 0 ? common / total : 0;
}

module.exports = {
    aiSearch,
    detectCategory,
    generateSeoTitle,
    generateSeoDescription,
    aiAssistant,
    aiRecommend,
    aiProductMatch,
    aiAdMatch,
    aiDetectTrends,
    aiDetectFraud,
    aiDetectSpam,
    aiModerateContent,
    aiAutoCategorize,
    aiGenerateSmartTags,
    aiGenerateSeo,
    aiGenerateProductDescription,
    aiGenerateAdDescription,
    aiAnalyticsAssistant,
    aiChat,
    aiBrandIntelligence,
    aiCompetitorAnalysis,
    aiCustomerBehavior,
    aiPredictDemand,
    aiMarketplaceInsights
};