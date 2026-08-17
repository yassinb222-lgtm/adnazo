const pool = require('./db');

// Real Moroccan cities
const moroccanCities = [
  'الدار البيضاء', 'الرباط', 'سلا', 'طنجة', 'فاس', 'مراكش', 'أكادير',
  'وجدة', 'الناظور', 'تطوان', 'الحسيمة', 'مكناس', 'القنيطرة', 'الجديدة',
  'آسفي', 'بني ملال', 'خريبكة', 'الراشيدية', 'العيون', 'الداخلة',
  'كلميم', 'تازة', 'بركان', 'تاوريرت', 'ورزازات', 'تارودانت', 'سطات',
  'المحمدية', 'العرائش', 'القصر الكبير'
];

// Categories
const categories = [
  'إلكترونيات', 'ملابس', 'ألعاب', 'مكياج', 'سيارات', 'منازل', 'مطاعم',
  'خدمات', 'تعليم', 'صحة', 'رياضة', 'سفر', 'أدوات منزلية', 'كتب',
  'مجوهرات', 'أزياء', 'طعام', 'مشروبات', 'أدوات كهربائية', 'أثاث'
];

// Platforms
const platforms = ['Facebook', 'Instagram', 'TikTok', 'YouTube', 'Snapchat', 'Pinterest', 'X', 'LinkedIn'];

// Brands - mix of Moroccan and international
const brands = [
  'Marjane', 'Carrefour Maroc', "Label'Vie", 'Acima', 'Bim', 'Umniah',
  'Inwi', 'Orange', 'Maroc Telecom', 'Attijariwafa Bank', 'Banque Populaire',
  'BMCE Bank', 'Société Générale', 'Crédit Agricole', 'BMCE Life',
  'AXA', 'Wafasurance', 'MA Assurance', 'CNIA', 'Reunica',
  'Toyota', 'Renault', 'Peugeot', 'Citroën', 'Nissan', 'Honda', 'Hyundai',
  'BMW', 'Mercedes-Benz', 'Audi', 'Volkswagen', 'Ford', 'Kia',
  'Samsung', 'Apple', 'Xiaomi', 'Huawei', 'Oppo', 'Realme',
  'L\'Oréal', 'Lancôme', 'Maybelline', 'Nivea', 'Garnier', 'Vaseline',
  'Zara', 'H&M', 'Mango', 'Bershka', 'Pull&Bear', 'Stradivarius',
  'IKEA', 'Brico Dépôt', 'Leroy Merlin', 'Castorama',
  'McDonald\'s', 'KFC', 'Burger King', 'Pizza Hut', 'Starbucks',
  'Café Clock', 'La Sqala', 'Al Fassia', 'Le Foundouk',
  'Maroc Telecom', 'Inwi', 'Orange', 'Wana Telecom', 'Meditel'
];

// Ad types
const adTypes = ['image', 'video', 'carousel', 'story', 'reel', 'sponsored', 'banner', 'lead_generation', 'website_traffic', 'app_install'];

// Ad objectives
const objectives = ['brand_awareness', 'reach', 'traffic', 'engagement', 'lead_generation', 'sales', 'app_promotion', 'video_views', 'followers_growth', 'website_conversions'];

// Genders
const genders = ['all', 'male', 'female'];

// Age ranges
const ageRanges = ['18-24', '25-34', '35-44', '45-54', '55+'];

// Product names for different categories
const productNames = {
  'إلكترونيات': ['هاتف ذكي', 'لابتوب', 'تابلت', 'سماعات لاسلكية', 'شاحة شمسية', 'باور بنك', 'ساعة ذكية', 'كاميرا', 'تلفاز ذكي', 'ماوس لاسلكي'],
  'ملابس': ['قميص رجالي', 'بلوزة نسائية', 'جينز', 'تيشيرت', 'فستان', 'معطف', 'قبعة', 'حذاء رياضي', 'حذاء رسمي', 'أحذية رياضية'],
  'ألعاب': ['لعبة فيديو', 'لوحة ألعاب', 'كونسول ألعاب', 'لعبة هاتف', 'لوازم لعب', 'لعبة استراتيجية', 'لعبة أطفال', 'لعبة رياضية', 'لعبة مغامرة', 'لعبة شخصيات'],
  'مكياج': ['أحمر شفاه', 'أساس لون العاجل', 'مسحوق تلقائي', 'عينات مكياج', 'أظافر صناعية', 'كريم أساس', 'بلسم شفاه', 'قلم حلاقة', 'سيروم مضاد شيخوخة', 'أبريل ليموناد'],
  'سيارات': ['زيت سيارات', 'فلاتر هواء', 'إضاءة LED', 'مكياج سيارات', 'مكعب تنظيف', 'شاحن سيارات', 'مقعد سيارة', 'سترة مطر', 'أغطية مقعد', 'مكبر صوت سيارة'],
  'منازل': ['طاولة طعام', 'كرسي مكتب', 'خزانة ملابس', 'سرير مزدوج', 'مكتبة أرضية', 'مصباح طاولة', 'سجادة غرفة', 'أثاث خارجي', 'مطبخ منزلي', 'حوض غسيل'],
  'مطاعم': ['وجبة غداء', 'وجبة عشاء', 'وجبة فطور', 'سلطة طازجة', 'برغر لحم', 'بيتزا', 'أطباق مغربية', 'مشروب بارد', 'مشروب ساخن', 'حلويات تقليدية'],
  'خدمات': ['صيانة كهرباء', 'صيانة سباكة', 'نقل عفش', 'تنظيف منازل', 'صيانة أجهزة', 'قانوني', 'محاسبة', 'تسويق', 'تصميم جرافيك', 'برمجة مواقع'],
  'تعليم': ['دورة لغة عربية', 'دورة إنجليزية', 'دورة فرنسية', 'دورة برمجة', 'دورة تصميم', 'دورة رياضيات', 'دورة علوم', 'دورة تاريخ', 'دورة موسيقى', 'دورة رسم'],
  'صحة': ['فيتامينات', 'مكملات غذائية', 'شراب مناعة', 'كريم عناية', 'شامبو علاجي', 'قناع وجه', 'أقراص معدنية', 'شراب أعصاب', 'مكمل ألياف', 'عصير أعشاب'],
  'رياضة': ['معدات رياضية', 'ملابس رياضية', 'حذاء رياضي', 'حقيقة تمرين', 'بطانية رياضية', 'مقاومة حبل', 'دمية رياضية', 'ملعب أرضي', 'ملعب مصطنع', 'معدات جيم'],
  'سفر': ['رحلة سياحية', 'فندق فاخر', 'رحلة بحرية', 'رحلة جبلية', 'رحلة صحراء', 'تذاكر طيران', 'تأشيط سفر', 'حقيقة سفر', 'رحلة دينية', 'رحلة عمل'],
  'أدوات منزلية': ['ماكينة قهوة', 'خلاط', 'ميكروويف', 'ثلاجة صغيرة', 'غلاية كهربائية', 'مكواة حديدية', 'مكواة تيستر', 'مضيف أطباق', 'ماكينة عصير', 'ماكينة شاي'],
  'كتب': ['كتاب تطوير ذاتي', 'كتاب تاريخ', 'كتاب رواة', 'كتاب طبخ', 'كتاب أطفال', 'كتاب تكنولوجيا', 'كتاب فلاسفة', 'كتاب شعر', 'كتاب رياضيات', 'كتاب لغات'],
  'مجوهرات': ['سلسلة ذهب', 'أساور فضة', 'خاتم إبداعي', 'أقراط كريستال', 'ساعة يد', 'حزام جلدي', 'حقيقة يد', 'خوذة رياضية', 'نظارة شمسية', 'حزام معدني'],
  'أزياء': ['معطف شتوي', 'تيشيرت قطني', 'بلوزة صيفية', 'جاكيت جلدي', 'معطف شتوي', 'بلوزة ناعمة', 'تيشيرت طويل', 'جينز ملون', 'تيشيرت رسمي', 'بلوزة كلاسيكية'],
  'طعام': ['وجبة جاهزة', 'وجبة مجمدة', 'وجبة طازجة', 'وجبة شعبية', 'وجبة ديت', 'وجبة فطور', 'وجبة غداء', 'وجبة عشاء', 'وجبة خفيفة', 'وجبة رمضانية'],
  'مشروبات': ['قهوة عربية', 'قهوة إسبانية', 'شاي أخضر', 'مشروب طاقة', 'عصير طبيعي', 'مشروب نباتي', 'ماء معدني', 'عصير مركزي', 'مشروب ديتوكس', 'مشروب أعصاب'],
  'أدوات كهربائية': ['مكواة حديدية', 'ميكروويف', 'خلاط', 'مكواة تيستر', 'ماكينة قهوة', 'مكواة لحم', 'ماكينة خبز', 'مكواة بانكيه', 'ماكينة عصير', 'مكواة ريشة'],
  'أثاث': ['طاولة طعام', 'كرسي مكتب', 'خزانة ملابس', 'سرير مزدوج', 'مكتبة أرضية', 'مصباح طاولة', 'سجادة غرفة', 'أثاث خارجي', 'مطبخ منزلي', 'حوض غسيل']
};

// Realistic ad titles by category
const adTitles = {
  'إلكترونيات': [
    'اكتشف أحدث الهواتف الذكية بأسعار مخفضة',
    'لابتوبات عالية الأداء بخصم 30%',
    'سماعات لاسلكية بجودة صوت مميزة',
    'شاحات شمسية مقاومة للمطر',
    'ساعات ذكية متوفرة بجميع الألوان',
    'كاميرات سيلفي بجودة 4K',
    'تلفازات ذكية بشاشة واسعة',
    'ماوس لاسلكي بتصميم أنيق'
  ],
  'ملابس': [
    'مجموعة ملابس شتوية جديدة',
    'تيشيرتات قطنية بأسعار مميزة',
    'فساتين صيفية أنيقة',
    'معاطف جلدية أصلية',
    'قمصان رجالية كلاسيكية',
    'بلوزات نسائية عصرية',
    'أحذية رياضية مريحة',
    'حذاء رسمي للرجال'
  ],
  'ألعاب': [
    'لعبة فيديو جديدة بخصم كبير',
    'كونسول ألعاب بأسعار تنافسية',
    'لوحة ألعاب احترافية',
    'لعبة هاتف ذكية مميزة',
    'لوازم لعبة كاملة',
    'لعبة استراتيجية عالمية',
    'لعبة أطفال تعليمية',
    'لعبة رياضية حية'
  ],
  'مكياج': [
    'مجموعة مكياج كاملة بخصم',
    'أحمر شفاه طبيعي للبشرة',
    'أساس لون عاجي بجودة عالية',
    'مسحوق تلقائي طبيعي',
    'عينات مكياج متنوعة',
    'أظافر صناعية أنيقة',
    'كريم أساس مرطب',
    'سيروم مضاد شيخوخة'
  ],
  'سيارات': [
    'زيت سيارات مركب عالي الجودة',
    'فلاتر هواء للسيارات',
    'إضاءة LED للسيارات',
    'مكياج سيارات احترافي',
    'مكعب تنظيف سيارات',
    'شاحن سيارات سريع',
    'مقعد سيارة مريح',
    'سترة مطر عالية الجودة'
  ],
  'منازل': [
    'طاولة طعام خشبية أنيقة',
    'كرسي مكتب مريح',
    'خزانة ملابس متعددة الدرجات',
    'سرير مزدوج فاخر',
    'مكتبة أرضية متينة',
    'مصباح طاولة بتصميم حديث',
    'سجادة غرفة نوم أنيقة',
    'أثاث خارجي مقاوم للعوامل'
  ],
  'مطاعم': [
    'وجبة غداء لحم مع صلصة طعمة',
    'وجبة عشاء ديت لحم',
    'وجبة فطور صحية',
    'سلطة طازجة بخلطة مميزة',
    'برغر لحم بجودة عالية',
    'بيتزا أصلية إيطالية',
    'أطباق مغربية تقليدية',
    'مشروب بارد منعش'
  ],
  'خدمات': [
    'صيانة كهرباء منزلية',
    'صيانة سباكة محترفة',
    'نقل عفش بأسعار منافسة',
    'تنظيف منازل شامل',
    'صيانة أجهزة إلكترونية',
    'خدمات قانونية موثوقة',
    'خدمات محاسبة وتوظيف',
    'تسويق إلكتروني فعال'
  ],
  'تعليم': [
    'دورة لغة عربية مكثفة',
    'دورة إنجليزية عامة',
    'دورة فرنسية متقدمة',
    'دورة برمجة للمبتدئين',
    'دورة تصميم جرافيك',
    'دورة رياضيات للثانوية',
    'دورة تاريخ المغرب',
    'دورة موسيقى تقليدية'
  ],
  'صحة': [
    'فيتامينات مناعة قوية',
    'مكملات غذائية طبيعية',
    'شراب مناعة مكونات طبيعية',
    'كريم عناية بالبشرة',
    'شامبو علاجي للشعر',
    'قناع وجه طبيعي',
    'أقراص معدنية معنية',
    'شراب أعصاب مركز'
  ],
  'رياضة': [
    'معدات رياضية احترافية',
    'ملابس رياضية مريحة',
    'حذاء رياضي متين',
    'حقيقة تمرين متعددة الجيوب',
    'بطانية رياضية مريحة',
    'مقاومة حبل رياضي',
    'لعبة رياضية متعددة',
    'ملعب أرضي متين'
  ],
  'سفر': [
    'رحلة سياحية إلى الصحراء',
    'حجز فندق فاخر بخصم',
    'رحلة بحرية ممتعة',
    'رحلة جبلية مميزة',
    'رحلة صحراء تقليدية',
    'تذاكر طيران داخلية',
    'تأشيط سفر كامل',
    'رحلة دينية إلى المدينة'
  ],
  'أدوات منزلية': [
    'ماكينة قهوة إسبريسو',
    'خلاط كهربائي قوي',
    'مايكروويف متعدد وظائف',
    'ثلاجة صغيرة منزلية',
    'غلاية كهربائية متينة',
    'مكواة حديدية غير لاصقة',
    'ماكينة عصير طبيعي',
    'ماكينة شاي متعددة الإعدادات'
  ],
  'كتب': [
    'كتاب تطوير ذاتي ملهم',
    'كتاب تاريخ المغرب',
    'رواة عربية شهيرة',
    'كتاب طبخ مغربي',
    'كتاب أطفال تعليمي',
    'كتاب تكنولوجيا حديثة',
    'كتاب فلاسفة عربي',
    'مجموعة قصص شعبية'
  ],
  'مجوهرات': [
    'سلسلة ذهب أصلي',
    'أساور فضة معقودة',
    'خاتم إبداعي مميز',
    'أقراط كريستال أنيقة',
    'ساعة يد فاخرة',
    'حزام جلدي أصلي',
    'حقيقة يد بتصميم عصري',
    'نظارة شمسية طبية'
  ],
  'أزياء': [
    'معطف شتوي داخلي',
    'تيشيرت قطني طبيعي',
    'بلوزة صيفية مريحة',
    'جاكيت جلدي أصلي',
    'معطف شتوي سميك',
    'بلوزة ناعمة أنيقة',
    'تيشيرت طويل بجودة',
    'جينز ملون عصري'
  ],
  'طعام': [
    'وجبة جاهزة صحية',
    'وجبة مجمدة تقليدية',
    'وجبة طازجة مميزة',
    'وجبة شعبية مغربية',
    'وجبة ديت لحم غنية',
    'وجبة فطور صحية',
    'وجبة غداء عربية',
    'وجبة عشاء متكاملة'
  ],
  'مشروبات': [
    'قهوة عربية أصلية',
    'قهوة إسبانية غنية',
    'شاي أخضر منعش',
    'مشروب طاقة مركز',
    'عصير طبيعي مميز',
    'مشروب نباتي صحي',
    'ماء معدني طبيعي',
    'عصير مركزي طازج'
  ],
  'أدوات كهربائية': [
    'مكواة حديدية متعددة الوظائف',
    'مايكروويف رقمية',
    'خلاط كهربائي قوي',
    'مكواة تيستر متعددة',
    'ماكينة قهوة إسبريسو',
    'مكواة لحم كهربائية',
    'ماكينة خبز منزلية',
    'ماكينة عصير طبيعي'
  ],
  'أثاث': [
    'طاولة طعام خشبية أنيقة',
    'كرسي مكتب مريح',
    'خزانة ملابس متعددة الدرجات',
    'سرير مزدوج فاخر',
    'مكتبة أرضية متينة',
    'مصباح طاولة بتصميم حديث',
    'سجادة غرفة نوم أنيقة',
    'أثاث خارجي مقاوم للعوامل'
  ]
};

// Realistic descriptions
const descriptions = [
  'عرض خاص لفترة محدودة! جودة عالية وسعر منافس.',
  'أفضل عرض في السوق المغربي. شحن مجاني وضمان 2 سنة.',
  'منتج أصلي مضمون. خصم فوري عند الدفع.',
  'عرض مميز لعملاء جدد. لا تفوت الفرصة!',
  'جودة عالية وموثوقة. سعر خاص لفترة محدودة.',
  'أفضل جودة بأفضل سعر. ضمان إرجاع 30 يوم.',
  'عرض موسمي خاص. توصيل سريع لجميع المدن.',
  'منتج مختار بعناية. جودة موثقة وسعر منافس.',
  'خصم كبير على جميع المنتجات. عرض اليوم فقط!',
  'ضمان جودة وأصالة. دعم فني مجاني.',
  'عرض جديد لفترة محدودة. أفضل عروض السوق.',
  'منتجات متميزة بأسعار خاصة. شحن مجاني فوق 500 درهم.',
  'جودة عالية وتصميم أنيق. عرض خاص للغير.',
  'أفضل عرض في المدينة. ضمان الجودة والسعر.',
  'عرض مميز وفريد. توصيل سريع وموثوق.',
  'منتجات أصلية مضمونة. خصم فوري عند الطلب.',
  'أفضل جودة بأفضل سعر. عرض اليوم فقط!',
  'عرض خاص لعملاء جدد. ضمان إرجاع 30 يوم.',
  'جودة عالية وسعر منافس. شحن مجاني.',
  'منتج مختار بعناية. دعم فني مجاني.'
];

// Generate random integer
function randomInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

// Generate random element from array
function randomElement(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

// Generate realistic ad data
function generateAd(index) {
  const category = randomElement(categories);
  const city = randomElement(moroccanCities);
  const platform = randomElement(platforms);
  const brand = randomElement(brands);
  const adType = randomElement(adTypes);
  const objective = randomElement(objectives);
  const gender = randomElement(genders);
  const ageRange = randomElement(ageRanges);
  const productName = randomElement(productNames[category] || ['منتج متميز']);
  const title = randomElement(adTitles[category] || ['عرض خاص مميز']);
  const description = randomElement(descriptions);
  const status = randomElement(['active', 'active', 'active', 'paused', 'pending_review', 'completed', 'archived', 'expired']);

  return {
    advertiser_id: randomInt(1, 10),
    product_name: productName,
    title: title,
    description: description,
    image_url: 'https://images.unsplash.com/photo-' + randomInt(1400000000000, 1800000000000) + '?auto=format&fit=crop&w=800&q=80',
    video_url: Math.random() > 0.7 ? 'https://example.com/video-' + index + '.mp4' : null,
    country: 'المغرب',
    city: city,
    category: category,
    brand: brand,
    website_link: 'https://' + brand.replace(/\s+/g, '').toLowerCase() + '.ma',
    platform: platform,
    platform_source: platform.toLowerCase(),
    status: status,
    views: randomInt(100, 50000),
    clicks: randomInt(10, 5000),
    favorites: randomInt(5, 2000),
    shares: randomInt(2, 1000),
    is_archived: status === 'archived' ? 1 : 0,
    is_draft: status === 'pending_review' ? 1 : 0,
    gender_target: gender,
    language: 'arabic',
    ad_type: adType,
    ad_objective: objective
  };
}

async function seedAds() {
  try {
    console.log('Starting to seed 500 advertisement records...');

    // Clear existing test ads
    await pool.query('DELETE FROM ads WHERE title LIKE $1', ['Test Ad%']);
    console.log('Cleared existing test ads');

    // Generate 500 ads
    const ads = [];
    for (let i = 0; i < 500; i++) {
      ads.push(generateAd(i));
    }

    // Insert in batches of 50 using parameterized queries
    const batchSize = 50;
    let inserted = 0;

    for (let i = 0; i < ads.length; i += batchSize) {
      const batch = ads.slice(i, i + batchSize);
      for (const ad of batch) {
        await pool.query(
          `INSERT INTO ads (
            advertiser_id, product_name, title, description, image_url, video_url,
            country, city, category, brand, website_link, platform, platform_source,
            status, views, clicks, favorites, shares, is_archived, is_draft,
            gender_target, language, ad_type, ad_objective
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23, $24)`,
          [
            ad.advertiser_id,
            ad.product_name,
            ad.title,
            ad.description,
            ad.image_url,
            ad.video_url,
            ad.country,
            ad.city,
            ad.category,
            ad.brand,
            ad.website_link,
            ad.platform,
            ad.platform_source,
            ad.status,
            ad.views,
            ad.clicks,
            ad.favorites,
            ad.shares,
            ad.is_archived,
            ad.is_draft,
            ad.gender_target,
            ad.language,
            ad.ad_type,
            ad.ad_objective
          ]
        );
      }
      inserted += batch.length;
      console.log('Inserted ' + inserted + '/500 ads...');
    }

    // Verify
    const count = await pool.query('SELECT COUNT(*) as count FROM ads');
    console.log('\nTotal ads in database: ' + count.rows[0].count);

    // Show distribution
    const statusDist = await pool.query('SELECT status, COUNT(*) as count FROM ads GROUP BY status ORDER BY count DESC');
    console.log('\nStatus distribution:');
    statusDist.rows.forEach(r => console.log('  ' + r.status + ': ' + r.count));

    const typeDist = await pool.query('SELECT ad_type, COUNT(*) as count FROM ads GROUP BY ad_type ORDER BY count DESC');
    console.log('\nAd type distribution:');
    typeDist.rows.forEach(r => console.log('  ' + r.ad_type + ': ' + r.count));

    const objectiveDist = await pool.query('SELECT ad_objective, COUNT(*) as count FROM ads GROUP BY ad_objective ORDER BY count DESC');
    console.log('\nObjective distribution:');
    objectiveDist.rows.forEach(r => console.log('  ' + r.ad_objective + ': ' + r.count));

    const cityDist = await pool.query('SELECT city, COUNT(*) as count FROM ads GROUP BY city ORDER BY count DESC LIMIT 10');
    console.log('\nTop 10 cities:');
    cityDist.rows.forEach(r => console.log('  ' + r.city + ': ' + r.count));

    const categoryDist = await pool.query('SELECT category, COUNT(*) as count FROM ads GROUP BY category ORDER BY count DESC');
    console.log('\nCategory distribution:');
    categoryDist.rows.forEach(r => console.log('  ' + r.category + ': ' + r.count));

    const platformDist = await pool.query('SELECT platform, COUNT(*) as count FROM ads GROUP BY platform ORDER BY count DESC');
    console.log('\nPlatform distribution:');
    platformDist.rows.forEach(r => console.log('  ' + r.platform + ': ' + r.count));

    const genderDist = await pool.query('SELECT gender_target, COUNT(*) as count FROM ads GROUP BY gender_target ORDER BY count DESC');
    console.log('\nGender distribution:');
    genderDist.rows.forEach(r => console.log('  ' + r.gender_target + ': ' + r.count));

    console.log('\nSuccessfully seeded 500 advertisement records!');
  } catch (error) {
    console.error('Error:', error.message);
  }
}

seedAds();
