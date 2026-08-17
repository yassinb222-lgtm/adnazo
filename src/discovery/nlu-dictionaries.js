/**
 * NLU entity dictionaries — Phase 17.7
 * Lightweight multilingual lookups (Arabic, French, English).
 * Keys are normalized at lookup time; values are canonical English display forms.
 */

const PLATFORMS = {
  facebook: 'meta', fb: 'meta', instagram: 'meta', insta: 'meta', meta: 'meta',
  google: 'google', 'google ads': 'google', youtube: 'google',
  tiktok: 'tiktok', 'tik tok': 'tiktok',
  snapchat: 'snapchat', snap: 'snapchat',
  pinterest: 'pinterest',
  linkedin: 'linkedin',
  twitter: 'x', x: 'x',
  telegram: 'telegram',
  whatsapp: 'whatsapp',
  فيسبوك: 'meta', 'فيس بوك': 'meta', فايسبوك: 'meta', انستغرام: 'meta',
  انستقرام: 'meta', انستاجرام: 'meta', ميتا: 'meta',
  جوجل: 'google', غوغل: 'google', قوقل: 'google',
  'تيك توك': 'tiktok', تيكتوك: 'tiktok',
  'سناب شات': 'snapchat', سناب: 'snapchat',
  'لينكد ان': 'linkedin', لينكدإن: 'linkedin',
  تويتر: 'x', اكس: 'x',
  تلغرام: 'telegram', تيليجرام: 'telegram',
  واتساب: 'whatsapp', 'واتس اب': 'whatsapp'
};

const GENDERS = {
  men: 'Men', man: 'Men', male: 'Men', mens: 'Men', "men's": 'Men', boys: 'Men',
  women: 'Women', woman: 'Women', female: 'Women', womens: 'Women', "women's": 'Women', girls: 'Women',
  kids: 'Kids', children: 'Kids', child: 'Kids', baby: 'Kids', babies: 'Kids',
  unisex: 'All', all: 'All',
  homme: 'Men', hommes: 'Men', masculin: 'Men',
  femme: 'Women', femmes: 'Women', feminin: 'Women',
  enfant: 'Kids', enfants: 'Kids', bebe: 'Kids', bébé: 'Kids',
  رجال: 'Men', رجل: 'Men', رجالي: 'Men', ذكور: 'Men', ذكر: 'Men', للرجال: 'Men',
  نساء: 'Women', نسائي: 'Women', امرأة: 'Women', اناث: 'Women', أنثى: 'Women', للنساء: 'Women',
  اطفال: 'Kids', أطفال: 'Kids', طفل: 'Kids', رضع: 'Kids', للاطفال: 'Kids',
  للجنسين: 'All', الكل: 'All'
};

const COLORS = {
  black: 'black', white: 'white', red: 'red', blue: 'blue', green: 'green',
  yellow: 'yellow', orange: 'orange', purple: 'purple', pink: 'pink',
  brown: 'brown', grey: 'grey', gray: 'grey', beige: 'beige', gold: 'gold',
  silver: 'silver', navy: 'navy', maroon: 'maroon',
  noir: 'black', blanc: 'white', rouge: 'red', bleu: 'blue', vert: 'green',
  jaune: 'yellow', violet: 'purple', rose: 'pink',
  marron: 'brown', gris: 'grey', or: 'gold', argent: 'silver',
  اسود: 'black', أسود: 'black', ابيض: 'white', أبيض: 'white',
  احمر: 'red', أحمر: 'red', ازرق: 'blue', أزرق: 'blue',
  اخضر: 'green', أخضر: 'green', اصفر: 'yellow', أصفر: 'yellow',
  برتقالي: 'orange', بنفسجي: 'purple', وردي: 'pink', زهري: 'pink',
  بني: 'brown', رمادي: 'grey', بيج: 'beige', ذهبي: 'gold', فضي: 'silver',
  سوداء: 'black', سود: 'black', بيضاء: 'white', حمراء: 'red', زرقاء: 'blue',
  خضراء: 'green', صفراء: 'yellow', وردية: 'pink',
  noire: 'black', blanche: 'white', rouge: 'red', bleue: 'blue', verte: 'green'
};

const CATEGORIES = {
  fashion: 'Fashion', clothing: 'Fashion', clothes: 'Fashion', apparel: 'Fashion',
  electronics: 'Electronics', electronic: 'Electronics', phone: 'Electronics',
  phones: 'Electronics', smartphone: 'Electronics', laptop: 'Electronics',
  laptops: 'Electronics', computer: 'Electronics', tv: 'Electronics',
  food: 'Food', restaurant: 'Food', restaurants: 'Food', grocery: 'Food',
  beauty: 'Beauty', cosmetics: 'Beauty', makeup: 'Beauty', skincare: 'Beauty',
  home: 'Home', furniture: 'Home', decor: 'Home', decoration: 'Home',
  automotive: 'Automotive', car: 'Automotive', cars: 'Automotive', vehicle: 'Automotive',
  sports: 'Sports', sport: 'Sports', fitness: 'Sports', gym: 'Sports',
  travel: 'Travel', tourism: 'Travel', hotel: 'Travel', hotels: 'Travel',
  realestate: 'Real Estate', 'real estate': 'Real Estate', property: 'Real Estate',
  services: 'Services', service: 'Services',
  mode: 'Fashion', vetement: 'Fashion', vêtement: 'Fashion', vêtements: 'Fashion',
  electronique: 'Electronics', électronique: 'Electronics', telephone: 'Electronics',
  téléphone: 'Electronics', ordinateur: 'Electronics', portable: 'Electronics',
  nourriture: 'Food', alimentation: 'Food',
  beaute: 'Beauty', beauté: 'Beauty', cosmetique: 'Beauty', cosmétique: 'Beauty',
  maison: 'Home', meuble: 'Home', meubles: 'Home', décoration: 'Home',
  automobile: 'Automotive', voiture: 'Automotive', vehicule: 'Automotive', véhicule: 'Automotive',
  voyage: 'Travel', hôtel: 'Travel',
  immobilier: 'Real Estate',
  موضة: 'Fashion', ملابس: 'Fashion', ازياء: 'Fashion', أزياء: 'Fashion',
  الكترونيات: 'Electronics', إلكترونيات: 'Electronics', هاتف: 'Electronics',
  جوال: 'Electronics', حاسوب: 'Electronics', كمبيوتر: 'Electronics',
  لابتوب: 'Electronics', تلفاز: 'Electronics',
  طعام: 'Food', مطعم: 'Food', مطاعم: 'Food', غذاء: 'Food',
  تجميل: 'Beauty', مستحضرات: 'Beauty', مكياج: 'Beauty',
  منزل: 'Home', اثاث: 'Home', أثاث: 'Home', ديكور: 'Home',
  سيارات: 'Automotive', سيارة: 'Automotive', مركبات: 'Automotive',
  رياضة: 'Sports', لياقة: 'Sports',
  سفر: 'Travel', سياحة: 'Travel', فندق: 'Travel', فنادق: 'Travel',
  عقارات: 'Real Estate', عقار: 'Real Estate', خدمات: 'Services'
};

const SUBCATEGORIES = {
  jacket: 'Jacket', jackets: 'Jacket', coat: 'Coat', coats: 'Coat',
  veste: 'Jacket', manteau: 'Coat', robe: 'Dress', dresses: 'Dress',
  shoes: 'Shoes', sneakers: 'Sneakers', shirt: 'Shirt', pants: 'Pants',
  stera: 'Jacket', سترة: 'Jacket', معطف: 'Coat', فستان: 'Dress',
  حذاء: 'Shoes', احذية: 'Shoes', أحذية: 'Shoes',
  chaussures: 'Shoes', pantalon: 'Pants', chemise: 'Shirt'
};

const SUBCATEGORY_TO_CATEGORY = {
  Jacket: 'Fashion', Coat: 'Fashion', Dress: 'Fashion', Shoes: 'Fashion',
  Sneakers: 'Fashion', Shirt: 'Fashion', Pants: 'Fashion'
};

const BRANDS = {
  nike: 'Nike', adidas: 'Adidas', puma: 'Puma', zara: 'Zara', hm: 'H&M', 'h&m': 'H&M',
  gucci: 'Gucci', louisvuitton: 'Louis Vuitton', 'louis vuitton': 'Louis Vuitton',
  apple: 'Apple', samsung: 'Samsung', huawei: 'Huawei', xiaomi: 'Xiaomi',
  toyota: 'Toyota', mercedes: 'Mercedes', bmw: 'BMW', renault: 'Renault',
  نايك: 'Nike', اديداس: 'Adidas', زara: 'Zara', ابل: 'Apple', سامسونج: 'Samsung'
};

const COUNTRIES = {
  morocco: 'Morocco', maroc: 'Morocco', ma: 'Morocco',
  france: 'France', fr: 'France',
  spain: 'Spain', españa: 'Spain', espana: 'Spain', es: 'Spain',
  algeria: 'Algeria', dz: 'Algeria',
  tunisia: 'Tunisia', tn: 'Tunisia',
  usa: 'United States', 'united states': 'United States', america: 'United States', us: 'United States',
  espagne: 'Spain', algerie: 'Algeria', algérie: 'Algeria',
  tunisie: 'Tunisia', 'etats-unis': 'United States', 'états-unis': 'United States',
  المغرب: 'Morocco', مغرب: 'Morocco', فرنسا: 'France', اسبانيا: 'Spain',
  إسبانيا: 'Spain', الجزائر: 'Algeria', تونس: 'Tunisia',
  امريكا: 'United States', أمريكا: 'United States', 'الولايات المتحدة': 'United States'
};

const CITIES = {
  casablanca: 'Casablanca', casa: 'Casablanca', rabat: 'Rabat', marrakech: 'Marrakech',
  marrakesh: 'Marrakech', fes: 'Fes', fès: 'Fes', fez: 'Fes', tangier: 'Tangier',
  tanger: 'Tangier', agadir: 'Agadir', meknes: 'Meknes', meknès: 'Meknes',
  oujda: 'Oujda', kenitra: 'Kenitra', kénitra: 'Kenitra', tetouan: 'Tetouan',
  tétouan: 'Tetouan', nador: 'Nador', safi: 'Safi', mohammedia: 'Mohammedia',
  'el jadida': 'El Jadida', eljadida: 'El Jadida', 'beni mellal': 'Beni Mellal',
  benimellal: 'Beni Mellal', essaouira: 'Essaouira', ifrane: 'Ifrane',
  chefchaouen: 'Chefchaouen', chaouen: 'Chefchaouen', dakhla: 'Dakhla',
  laayoune: 'Laayoune', 'laâyoune': 'Laayoune', 'el ayoun': 'Laayoune',
  paris: 'Paris', lyon: 'Lyon', marseille: 'Marseille', madrid: 'Madrid', barcelona: 'Barcelona',
  'الدار البيضاء': 'Casablanca', كازابلانكا: 'Casablanca', الرباط: 'Rabat',
  مراكش: 'Marrakech', فاس: 'Fes', طنجة: 'Tangier', اكادير: 'Agadir',
  أكادير: 'Agadir', مكناس: 'Meknes', وجدة: 'Oujda', القنيطرة: 'Kenitra',
  تطوان: 'Tetouan', الناظور: 'Nador', ناظور: 'Nador', اسفي: 'Safi',
  آسفي: 'Safi', المحمدية: 'Mohammedia', الجديدة: 'El Jadida',
  'بني ملال': 'Beni Mellal', الصويرة: 'Essaouira', افران: 'Ifrane',
  إفران: 'Ifrane', شفشاون: 'Chefchaouen', الداخلة: 'Dakhla', العيون: 'Laayoune'
};

const CITY_TO_COUNTRY = {
  Casablanca: 'Morocco', Rabat: 'Morocco', Marrakech: 'Morocco', Fes: 'Morocco',
  Tangier: 'Morocco', Agadir: 'Morocco', Meknes: 'Morocco', Oujda: 'Morocco',
  Kenitra: 'Morocco', Tetouan: 'Morocco', Nador: 'Morocco', Safi: 'Morocco',
  Mohammedia: 'Morocco', 'El Jadida': 'Morocco', 'Beni Mellal': 'Morocco',
  Essaouira: 'Morocco', Ifrane: 'Morocco', Chefchaouen: 'Morocco', Dakhla: 'Morocco',
  Laayoune: 'Morocco',
  Paris: 'France', Lyon: 'France', Marseille: 'France',
  Madrid: 'Spain', Barcelona: 'Spain'
};

const DATE_RANGES = {
  'last week': 'last_7_days', 'this week': 'last_7_days', 'past week': 'last_7_days',
  'last 7 days': 'last_7_days', '7 days': 'last_7_days', 'a week ago': 'last_7_days',
  'last month': 'last_30_days', 'this month': 'last_30_days', 'past month': 'last_30_days',
  'last 30 days': 'last_30_days', '30 days': 'last_30_days', 'a month ago': 'last_30_days',
  'last 3 months': 'last_90_days', 'last 90 days': 'last_90_days', '90 days': 'last_90_days',
  'this year': 'this_year', 'last year': 'this_year', recently: 'last_30_days',
  yesterday: 'last_7_days', today: 'last_7_days',
  'la semaine derniere': 'last_7_days', 'la semaine dernière': 'last_7_days',
  'cette semaine': 'last_7_days', '7 jours': 'last_7_days', 'il y a une semaine': 'last_7_days',
  'le mois dernier': 'last_30_days', 'ce mois': 'last_30_days', '30 jours': 'last_30_days',
  'il y a un mois': 'last_30_days', '3 mois': 'last_90_days', '90 jours': 'last_90_days',
  'cette annee': 'this_year', 'cette année': 'this_year', recemment: 'last_30_days',
  récemment: 'last_30_days', hier: 'last_7_days', "aujourd'hui": 'last_7_days',
  'aujourdhui': 'last_7_days',
  'semaine derniere': 'last_7_days', 'semaine dernière': 'last_7_days',
  'mois dernier': 'last_30_days',
  'الاسبوع الماضي': 'last_7_days', 'الأسبوع الماضي': 'last_7_days',
  'هذا الاسبوع': 'last_7_days', 'هذا الأسبوع': 'last_7_days', '7 ايام': 'last_7_days',
  'سبعة ايام': 'last_7_days', 'قبل اسبوع': 'last_7_days', 'قبل أسبوع': 'last_7_days',
  'الشهر الماضي': 'last_30_days', 'هذا الشهر': 'last_30_days', '30 يوم': 'last_30_days',
  'قبل شهر': 'last_30_days', '3 اشهر': 'last_90_days', 'ثلاثة اشهر': 'last_90_days',
  '90 يوم': 'last_90_days', 'هذه السنة': 'this_year', 'هذا العام': 'this_year',
  مؤخرا: 'last_30_days', مؤخراً: 'last_30_days', امس: 'last_7_days',
  أمس: 'last_7_days', اليوم: 'last_7_days'
};

const DATE_RANGE_DAYS = {
  last_7_days: 7,
  last_30_days: 30,
  last_90_days: 90,
  this_year: 365,
  any: Infinity
};

const INTENT_TRIGGERS = {
  recover_ad: [
    'saw', 'seen', 'lost', 'find', 'looking for', 'searching for', 'recover',
    'remember', 'recall', 'i saw', "i've seen", 'help me find', 'can you find',
    'vu', 'vue', 'perdu', 'trouver', 'cherche', 'recherche', 'je cherche',
    'j ai vu', "j'ai vu", 'retrouver', 'aide moi', 'aide-moi',
    'شفت', 'رأيت', 'رايت', 'شاهدت', 'ضاع', 'ابحث', 'أبحث', 'ابحث عن', 'أبحث عن',
    'لقيت', 'وجدت', 'تذكر', 'ساعدني', 'عايز', 'بغيت', 'كنقلب'
  ],
  browse_store: [
    'store', 'shop', 'boutique', 'magasin', 'stores', 'shops',
    'متجر', 'محل', 'دكان', 'بوتيك', 'مغازة'
  ],
  browse_category: [
    'show me', 'browse', 'category', 'categories', 'what do you have',
    'montre moi', 'montre-moi', 'parcourir', 'categorie', 'catégorie',
    'وريني', 'أرني', 'اعرض', 'تصفح', 'فئة', 'قسم'
  ]
};

module.exports = {
  PLATFORMS,
  GENDERS,
  COLORS,
  CATEGORIES,
  SUBCATEGORIES,
  SUBCATEGORY_TO_CATEGORY,
  BRANDS,
  COUNTRIES,
  CITIES,
  CITY_TO_COUNTRY,
  DATE_RANGES,
  DATE_RANGE_DAYS,
  INTENT_TRIGGERS
};
