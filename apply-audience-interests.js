const db = require('./db');

async function applyAudienceInterestsMigration() {
    console.log('=== Applying Audience Interests Migration ===\n');
    
    try {
        // Create audience_interests table
        await db.query(`
            CREATE TABLE IF NOT EXISTS audience_interests (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name VARCHAR(100) UNIQUE NOT NULL,
                name_ar VARCHAR(100) NOT NULL,
                category VARCHAR(50),
                is_active BOOLEAN DEFAULT true,
                sort_order INTEGER DEFAULT 0,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        `);
        console.log('✓ Created audience_interests table');

        // Create index
        await db.query(`
            CREATE INDEX IF NOT EXISTS idx_audience_interests_active 
            ON audience_interests(is_active, sort_order)
        `);
        console.log('✓ Created index on audience_interests');

        // Seed interests data
        const interests = [
            // Technology
            ['technology', 'التكنولوجيا', 'tech', 1, 1],
            ['gaming', 'الألعاب الإلكترونية', 'tech', 1, 2],
            ['mobile_apps', 'تطبيقات الجوال', 'tech', 1, 3],
            ['software', 'البرمجيات', 'tech', 1, 4],
            ['ai_ml', 'الذكاء الاصطناعي', 'tech', 1, 5],
            
            // Fashion & Beauty
            ['fashion', 'الأزياء', 'lifestyle', 1, 6],
            ['beauty', 'التجميل', 'lifestyle', 1, 7],
            ['skincare', 'العناية بالبشرة', 'lifestyle', 1, 8],
            ['makeup', 'المكياج', 'lifestyle', 1, 9],
            ['luxury', 'الرفاهية والفخامة', 'lifestyle', 1, 10],
            
            // Sports & Fitness
            ['sports', 'الرياضة', 'fitness', 1, 11],
            ['fitness', 'اللياقة البدنية', 'fitness', 1, 12],
            ['football', 'كرة القدم', 'fitness', 1, 13],
            ['basketball', 'كرة السلة', 'fitness', 1, 14],
            ['running', 'الجري', 'fitness', 1, 15],
            
            // Food & Dining
            ['food', 'الطعام', 'lifestyle', 1, 16],
            ['restaurants', 'المطاعم', 'lifestyle', 1, 17],
            ['cooking', 'الطبخ', 'lifestyle', 1, 18],
            ['healthy_eating', 'الأكل الصحي', 'lifestyle', 1, 19],
            ['coffee', 'القهوة', 'lifestyle', 1, 20],
            
            // Travel & Tourism
            ['travel', 'السفر', 'lifestyle', 1, 21],
            ['tourism', 'السياحة', 'lifestyle', 1, 22],
            ['adventure', 'المغامرات', 'lifestyle', 1, 23],
            ['hotels', 'الفنادق', 'lifestyle', 1, 24],
            
            // Business & Finance
            ['business', 'الأعمال', 'business', 1, 25],
            ['finance', 'التمويل', 'business', 1, 26],
            ['investment', 'الاستثمار', 'business', 1, 27],
            ['entrepreneurship', 'ريادة الأعمال', 'business', 1, 28],
            ['marketing', 'التسويق', 'business', 1, 29],
            
            // Entertainment
            ['movies', 'الأفلام', 'entertainment', 1, 30],
            ['music', 'الموسيقى', 'entertainment', 1, 31],
            ['series', 'المسلسلات', 'entertainment', 1, 32],
            ['streaming', 'البث المباشر', 'entertainment', 1, 33],
            ['podcasts', 'البودكاست', 'entertainment', 1, 34],
            
            // Shopping
            ['shopping', 'التسوق', 'lifestyle', 1, 35],
            ['ecommerce', 'التجارة الإلكترونية', 'lifestyle', 1, 36],
            ['deals', 'العروض والتخفيضات', 'lifestyle', 1, 37],
            ['online_shopping', 'التسوق الإلكتروني', 'lifestyle', 1, 38],
            
            // Education
            ['education', 'التعليم', 'education', 1, 39],
            ['online_courses', 'الدورات الإلكترونية', 'education', 1, 40],
            ['languages', 'اللغات', 'education', 1, 41],
            ['professional_development', 'التطوير المهني', 'education', 1, 42],
            
            // Health & Wellness
            ['health', 'الصحة', 'health', 1, 43],
            ['wellness', 'العافية', 'health', 1, 44],
            ['mental_health', 'الصحة النفسية', 'health', 1, 45],
            ['nutrition', 'التغذية', 'health', 1, 46],
            ['yoga', 'اليوغا', 'health', 1, 47],
            
            // Automotive
            ['automotive', 'السيارات', 'automotive', 1, 48],
            ['cars', 'السيارات', 'automotive', 1, 49],
            ['motorcycles', 'الدراجات النارية', 'automotive', 1, 50],
            ['car_accessories', 'إكسسوارات السيارات', 'automotive', 1, 51],
            
            // Real Estate
            ['real_estate', 'العقارات', 'business', 1, 52],
            ['property', 'العقارات', 'business', 1, 53],
            ['rent', 'الإيجار', 'business', 1, 54],
            ['home_decor', 'ديكور المنزل', 'lifestyle', 1, 55],
            
            // Family & Parenting
            ['family', 'العائلة', 'lifestyle', 1, 56],
            ['parenting', 'الأمومة والأبوة', 'lifestyle', 1, 57],
            ['kids', 'الأطفال', 'lifestyle', 1, 58],
            ['baby_products', 'منتجات الأطفال', 'lifestyle', 1, 59],
            
            // Pets
            ['pets', 'الحيوانات الأليفة', 'lifestyle', 1, 60],
            ['dogs', 'الكلاب', 'lifestyle', 1, 61],
            ['cats', 'القطط', 'lifestyle', 1, 62],
            ['pet_care', 'العناية بالحيوانات', 'lifestyle', 1, 63],
            
            // Hobbies
            ['photography', 'التصوير', 'hobbies', 1, 64],
            ['art', 'الفن', 'hobbies', 1, 65],
            ['music_production', 'إنتاج الموسيقى', 'hobbies', 1, 66],
            ['gardening', 'البستنة', 'hobbies', 1, 67],
            ['diy', 'الأعمال اليدوية', 'hobbies', 1, 68]
        ];

        for (const interest of interests) {
            await db.query(
                `INSERT OR IGNORE INTO audience_interests (name, name_ar, category, is_active, sort_order)
                 VALUES ($1, $2, $3, $4, $5)`,
                interest
            );
        }
        console.log(`✓ Seeded ${interests.length} audience interests`);

        // Create ad_interests junction table
        await db.query(`
            CREATE TABLE IF NOT EXISTS ad_interests (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                ad_id INT NOT NULL REFERENCES ads(id) ON DELETE CASCADE,
                interest_id INT NOT NULL REFERENCES audience_interests(id) ON DELETE CASCADE,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                UNIQUE(ad_id, interest_id)
            )
        `);
        console.log('✓ Created ad_interests junction table');

        // Create indexes
        await db.query(`
            CREATE INDEX IF NOT EXISTS idx_ad_interests_ad_id ON ad_interests(ad_id)
        `);
        await db.query(`
            CREATE INDEX IF NOT EXISTS idx_ad_interests_interest_id ON ad_interests(interest_id)
        `);
        console.log('✓ Created indexes on ad_interests');

        // Verify tables
        const interestsCount = await db.query("SELECT COUNT(*) as count FROM audience_interests");
        const adsInterestsCount = await db.query("SELECT COUNT(*) as count FROM ad_interests");
        
        console.log('\n=== Migration Summary ===');
        console.log(`Total interests: ${interestsCount.rows[0].count}`);
        console.log(`Total ad-interest links: ${adsInterestsCount.rows[0].count}`);
        console.log('\n✓ Audience interests migration applied successfully!');
        
    } catch (err) {
        console.error('Error applying migration:', err.message);
        throw err;
    }
}

applyAudienceInterestsMigration()
    .then(() => {
        console.log('\nDone!');
        process.exit(0);
    })
    .catch((err) => {
        console.error('Fatal error:', err);
        process.exit(1);
    });