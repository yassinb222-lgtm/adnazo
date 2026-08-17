const pool = require('./db');

// Brand categories
const brandCategories = {
  'Technology': 'تكنولوجيا',
  'Fashion': 'أزياء',
  'Food': 'طعام',
  'Automotive': 'سيارات',
  'Travel': 'سفر',
  'Finance': 'تمويل',
  'Education': 'تعليم',
  'Healthcare': 'صحة'
};

// Brand data by category
const brandData = {
  Technology: [
    { name: 'Apple Maroc', logo: '🍎', description: 'أفضل التقنيات المحمولة والحواسيب في المغرب' },
    { name: 'Samsung Maroc', logo: '📱', description: 'حلول التكنولوجيا الرائدة للمنزل والمكتب' },
    { name: 'Huawei Maroc', logo: '🔍', description: 'ابتكارات التكنولوجيا المتقدمة' },
    { name: 'Xiaomi Maroc', logo: '🔋', description: 'أجهزة ذكية بأسعار تنافسية' },
    { name: 'Oppo Maroc', logo: '📷', description: 'هواتف ذكية بجودة تصوير مميزة' },
    { name: 'Realme Maroc', logo: '⚡', description: 'أداء عالي بتصميم أنيق' },
    { name: 'Dell Maroc', logo: '💻', description: 'حواسيب محمولة وأجهزة للأعمال' },
    { name: 'HP Maroc', logo: '🖨️', description: 'حلول الطباعة والحوسبة المنزلية' },
    { name: 'Lenovo Maroc', logo: '⌨️', description: 'أجهزة كمبيوتر موثوقة ومتينة' },
    { name: 'Microsoft Maroc', logo: '☁️', description: 'برمجيات وخدمات سحابية متكاملة' },
    { name: 'Sony Maroc', logo: '🎵', description: 'أجهزة إلكترونية متميزة للترفيه المنزلي' },
    { name: 'LG Maroc', logo: '📺', description: 'أجهزة منزلية ذكية وموثوقة' },
    { name: 'Intel Maroc', logo: '🧠', description: 'معالجات وشرائح عالية الأداء' },
    { name: 'Nvidia Maroc', logo: '🎮', description: 'بطاقات رسوميات وحلول ذكاء اصطناعي' },
    { name: 'Google Maroc', logo: '🔍', description: 'خدمات سحابية وأدوات ذكاء اصطناعي' },
    { name: 'Amazon Maroc', logo: '📦', description: 'منصة تجارة إلكترونية شاملة' },
    { name: 'Meta Maroc', logo: '👁️', description: 'منصات التواصل الاجتماعي والواقع الافتراضي' },
    { name: 'Cisco Maroc', logo: '🌐', description: 'حلول شبكات وأمان سيبراني' },
    { name: 'Oracle Maroc', logo: '📊', description: 'قواعد بيانات وحلول سحابية للأعمال' },
    { name: 'IBM Maroc', logo: '💼', description: 'استشارات تكنولوجيا وحلول ذكاء اصطناعي' },
    { name: 'Accenture Maroc', logo: '📈', description: 'خدمات استشارية وتحويل رقمي' },
    { name: 'SAP Maroc', logo: '📋', description: 'برمجيات إدارة الموارد المؤسسية' },
    { name: 'Adobe Maroc', logo: '🎨', description: 'أدوات التصميم والتحرير الرقمي' },
    { name: 'Autodesk Maroc', logo: '🏗️', description: 'برمجيات التصميم والهندسة ثلاثية الأبعاد' },
    { name: 'Salesforce Maroc', logo: '📇', description: 'حلول إدارة علاقات العملاء السحابية' }
  ],
  Fashion: [
    { name: 'Zara Maroc', logo: '👗', description: 'أزياء عصرية بتصاميم أنيقة وموضة' },
    { name: 'H&M Maroc', logo: '👕', description: 'ملابس عصرية بأسعار منافسة' },
    { name: 'Mango Maroc', logo: '👖', description: 'أزياء راقية بتصاميم مميزة' },
    { name: 'Bershka Maroc', logo: '🛍️', description: 'ملابس شبابية عصرية ومميزة' },
    { name: 'Pull&Bear Maroc', logo: '🧥', description: 'ملابس رياضية وياقوتية عالية الجودة' },
    { name: 'Stradivarius Maroc', logo: '👝', description: 'إكسسوارات وأزياء راقية' },
    { name: 'Massimo Dutti Maroc', logo: '👞', description: 'أحذية وملابس رسمية أنيقة' },
    { name: 'Oysho Maroc', logo: '🧦', description: 'ملابس داخلية وأحذاء مريحة' },
    { name: 'Bershka Kids Maroc', logo: '👶', description: 'ملابس أطفال عصرية ومريحة' },
    { name: 'Zara Home Maroc', logo: '🏠', description: 'أثاث وديكور منزلي أنيق' },
    { name: 'H&M Home Maroc', logo: '🛏️', description: 'أثاث منزلي بتصاميم حديثة' },
    { name: 'Mango Man Maroc', logo: '👔', description: 'أزياء رجالية راقية وأنيقة' },
    { name: 'Mango Wedding Maroc', logo: '💍', description: 'أزياء مناسبات خاصة وفساتين زفاف' },
    { name: 'Bershka Sport Maroc', logo: '🏃', description: 'ملابس رياضية شبابية عالية الأداء' },
    { name: 'Pull&Bear Plus Maroc', logo: '🌟', description: 'ملابس عصرية لجميع الأحجام' },
    { name: 'Stradivarius Premium Maroc', logo: '💎', description: 'إكسسوارات راقية بجودة عالية' },
    { name: 'Massimo Dutti Premium Maroc', logo: '🎩', description: 'أزياء رسمية راقية للرجال' },
    { name: 'Oysho Lingerie Maroc', logo: '🌸', description: 'ملابس داخلية أنيقة ومريحة' },
    { name: 'Zara Kids Maroc', logo: '🧸', description: 'ملابس أطفال بتصاميم مميزة' },
    { name: 'H&M Conscious Maroc', logo: '🌱', description: 'ملابس صديقة للبيئة بأقمشة مستدامة' },
    { name: 'Mango Accessories Maroc', logo: '🎒', description: 'إكسسوارات يدية وساعات عصرية' },
    { name: 'Bershka Street Maroc', logo: '🎨', description: 'ملابس شارعية عصرية بتصاميم فريدة' },
    { name: 'Pull&Bear Denim Maroc', logo: '👖', description: 'مجموعة جينز متنوعة بجودة عالية' },
    { name: 'Stradivarius Shoes Maroc', logo: '👟', description: 'أحذاء راقية بتصاميم مميزة' },
    { name: 'Massimo Dutti Home Maroc', logo: '🕯️', description: 'أثاث وديكور منزلي راقي' }
  ],
  Food: [
    { name: 'McDonald\'s Maroc', logo: '🍟', description: 'وجبات سريعة ذات جودة عالية وطعم مميز' },
    { name: 'KFC Maroc', logo: '🍗', description: 'دجاج مقلي بأسلوب خاص وصلصات مميزة' },
    { name: 'Burger King Maroc', logo: '🍔', description: 'برغر طازج بجودة عالية ونكهات متنوعة' },
    { name: 'Pizza Hut Maroc', logo: '🍕', description: 'بيتزا أصلية إيطالية بحشوات متنوعة' },
    { name: 'Starbucks Maroc', logo: '☕', description: 'قهوة عربية ومشروبات منعشة بجودة عالية' },
    { name: 'Costa Coffee Maroc', logo: '☕', description: 'قهوة إسبانية غنية ومشروبات منزلية' },
    { name: 'Café Clock Maroc', logo: '🎵', description: 'مقهى ثقافي بأجواء مميزة ووجبات مغربية' },
    { name: 'La Sqala Maroc', logo: '🌿', description: 'مطعم تقليدي مغربي بأطباق أصيلة' },
    { name: 'Al Fassia Maroc', logo: '🍽️', description: 'مطعم مغربي راقي بأطباق تقليدية مميزة' },
    { name: 'Le Foundouk Maroc', logo: '🍷', description: 'مطعم فاخر بأجواء مميزة وطعام عالمي' },
    { name: 'Paul Maroc', logo: '🥐', description: 'مطعم فرنسي بخبز طازج ومعجنات مميزة' },
    { name: 'Brioche Dorée Maroc', logo: '🥖', description: 'مطعم فرنسي بوجبات خفيفة ورئيسية' },
    { name: 'Chez Chegrouni Maroc', logo: '🍲', description: 'مطعم مغربي تقليدي بأطباق شعبية' },
    { name: 'Dar Yacout Maroc', logo: '🍛', description: 'مطعم مغربي راقي بأطباق تقليدية أصيلة' },
    { name: 'Le Comptoir Darna Maroc', logo: '🎶', description: 'مطعم وملهى ترفيهي بأجواء مميزة' },
    { name: 'Nomad Maroc', logo: '🌆', description: 'مطعم عصري بأطباق مغربية حديثة' },
    { name: 'Café des Épices Maroc', logo: '🌶️', description: 'مطعم مغربي بأطباق نكهة مميزة' },
    { name: 'Atay Café Maroc', logo: '🍵', description: 'مقهى مغربي بقهوة وشاي أصلي' },
    { name: 'Bistro du Musée Maroc', logo: '🍷', description: 'مطعم فرنسي بأجواء فنية مميزة' },
    { name: 'Le Relais de l\'Entrecôte Maroc', logo: '🥩', description: 'مطعم فرنسي بلحوم عالية الجودة' },
    { name: 'La Cantine des Gazelles Maroc', logo: '🦒', description: 'مطعم مغربي بأطباق تقليدية مميزة' },
    { name: 'Café Maure de la Poste Maroc', logo: '📮', description: 'مطعم تقليدي مغربي بأجواء تراثية' },
    { name: 'Restaurant La Table du Marché Maroc', logo: '🛒', description: 'مطعم فرنسي بأطباق موسمية' },
    { name: 'Le Bistrot des Halles Maroc', logo: '🍷', description: 'مطعم فرنسي بأجواء مميزة وطعام طازج' },
    { name: 'Café des Arts Maroc', logo: '🎨', description: 'مطعم فني بأجواء فنية مميزة' }
  ],
  Automotive: [
    { name: 'Toyota Maroc', logo: '🚗', description: 'سيارات موثوقة واقتصادية للعائلة والأعمال' },
    { name: 'Renault Maroc', logo: '🚙', description: 'سيارات فرنسية بتصاميم عصرية وموثوقة' },
    { name: 'Peugeot Maroc', logo: '🚘', description: 'سيارات أوروبية بأداء عالي وتصميم أنيق' },
    { name: 'Citroën Maroc', logo: '🚕', description: 'سيارات فرنسية بتصميم مريح وموثوق' },
    { name: 'Nissan Maroc', logo: '🏁', description: 'سيارات يابانية بأداء عالي وموثوقة' },
    { name: 'Honda Maroc', logo: '🏍️', description: 'سيارات ودراجات نارية يابانية موثوقة' },
    { name: 'Hyundai Maroc', logo: '🚗', description: 'سيارات كورية بتصاميم عصرية وموثوقة' },
    { name: 'BMW Maroc', logo: '🚓', description: 'سيارات ألمانية فاخرة بأداء عالي' },
    { name: 'Mercedes-Benz Maroc', logo: '🚘', description: 'سيارات ألمانية راقية بتصميم أنيق' },
    { name: 'Audi Maroc', logo: '🚗', description: 'سيارات ألمانية فاخرة بتقنيات متقدمة' },
    { name: 'Volkswagen Maroc', logo: '🚐', description: 'سيارات ألمانية موثوقة وعملية' },
    { name: 'Ford Maroc', logo: '🚚', description: 'سيارات أمريكية قوية ومتينة' },
    { name: 'Kia Maroc', logo: '🚗', description: 'سيارات كورية بتصاميم عصرية وموثوقة' },
    { name: 'Mazda Maroc', logo: '🚗', description: 'سيارات يابانية بتصميم أنيق وأداء عالي' },
    { name: 'Suzuki Maroc', logo: '🏍️', description: 'دراجات نارية وسيارات يابانية موثوقة' },
    { name: 'Skoda Maroc', logo: '🚗', description: 'سيارات أوروبية عملية وموثوقة' },
    { name: 'Seat Maroc', logo: '🚗', description: 'سيارات إسبانية بتصاميم عصرية' },
    { name: 'Dacia Maroc', logo: '🚗', description: 'سيارات رومانية بأسعار منافسة' },
    { name: 'Opel Maroc', logo: '🚗', description: 'سيارات أوروبية بتصاميم مميزة' },
    { name: 'Jeep Maroc', logo: '🚙', description: 'سيارات رياضية واسعة النطاق' },
    { name: 'Chery Maroc', logo: '🚗', description: 'سيارات صينية بتصاميم عصرية' },
    { name: 'Geely Maroc', logo: '🚗', description: 'سيارات صينية بأسعار تنافسية' },
    { name: 'MG Maroc', logo: '🚗', description: 'سيارات بريطانية بتصاميم كلاسيكية' },
    { name: 'Land Rover Maroc', logo: '🚙', description: 'سيارات فاخرة واسعة النطاق' },
    { name: 'Jaguar Maroc', logo: '🐆', description: 'سيارات بريطانية فاخرة بتصميم أنيق' }
  ],
  Travel: [
    { name: 'Air France Maroc', logo: '✈️', description: 'رحلات جوية دولية ومحلية بخدمة مميزة' },
    { name: 'Royal Air Maroc', logo: '🛫', description: 'شركة طيران وطنية مغربية بوجهات عالمية' },
    { name: 'Emirates Maroc', logo: '✈️', description: 'رحلات جوية مريحة بخدمة عالية' },
    { name: 'Qatar Airways Maroc', logo: '✈️', description: 'رحلات جوية دولية بخدمة متميزة' },
    { name: 'Turkish Airlines Maroc', logo: '✈️', description: 'رحلات جوية إلى أوروبا والشرق الأوسط' },
    { name: 'Iberia Maroc', logo: '✈️', description: 'رحلات جوية إلى إسبانيا وأوروبا' },
    { name: 'Lufthansa Maroc', logo: '✈️', description: 'رحلات جوية ألمانية بخدمة مميزة' },
    { name: 'British Airways Maroc', logo: '✈️', description: 'رحلات جوية بريطانية إلى العالم' },
    { name: 'Delta Air Maroc', logo: '✈️', description: 'رحلات جوية أمريكية بخدمة عالية' },
    { name: 'Maroc Telecom Travel', logo: '📱', description: 'خدمات سفر متكاملة عبر التكنولوجيا' },
    { name: 'Booking.com Maroc', logo: '🏨', description: 'حجز فنادق وواجهات سفر عبر الإنترنت' },
    { name: 'Expedia Maroc', logo: '🏝️', description: 'رحلات سياحية وحجز فنادق بأسعار مميزة' },
    { name: 'Airbnb Maroc', logo: '🏠', description: 'إقامات فريدة وسكن مؤجر عبر الإنترنت' },
    { name: 'TripAdvisor Maroc', logo: '⭐', description: 'مراجعات فنادق ووجهات سياحية' },
    { name: 'GetYourGuide Maroc', logo: '🎫', description: 'تجارب سياحية ورحلات موجهة' },
    { name: 'Viator Maroc', logo: '🎪', description: 'رحلات سياحية وأنشطة ترفيهية' },
    { name: 'Lonely Planet Maroc', logo: '🗺️', description: 'دلائل سفر وكتب سياحية' },
    { name: 'National Geographic Traveler Maroc', logo: '📸', description: 'وجهات سياحية مميزة ومغامرات' },
    { name: 'Marriott Maroc', logo: '🏨', description: 'فنادق فاخرة بخدمة متميزة' },
    { name: 'Hilton Maroc', logo: '🏨', description: 'فنادق دولية بمعايير عالية' },
    { name: 'AccorHotels Maroc', logo: '🏨', description: 'فنادق ومنتجعات سياحية متميزة' },
    { name: 'InterContinental Maroc', logo: '🏨', description: 'فنادق فاخرة بخدمة راقية' },
    { name: 'Radisson Blu Maroc', logo: '🏨', description: 'فنادق حديثة بموقع مميز' },
    { name: 'Sofitel Maroc', logo: '🏨', description: 'فنادق فرنسية راقية بأجواء مميزة' },
    { name: 'Pullman Maroc', logo: '🏨', description: 'فنادق دولية بمعايير عالية' }
  ],
  Finance: [
    { name: 'Attijariwafa Bank Maroc', logo: '🏦', description: 'أفضل بنك مغربي بخدمات مالية شاملة' },
    { name: 'Banque Populaire Maroc', logo: '🏦', description: 'بنك مغربي بخدمات مالية متنوعة' },
    { name: 'BMCE Bank Maroc', logo: '🏦', description: 'بنك مغربي بحلول مالية مبتكرة' },
    { name: 'Société Générale Maroc', logo: '🏦', description: 'بنك فرنسي بخدمات مالية راقية' },
    { name: 'Crédit Agricole Maroc', logo: '🏦', description: 'بنك فرنسي بخدمات مالية موثوقة' },
    { name: 'BMCE Life Maroc', logo: '💼', description: 'شركة تأمين مالي وتقاعدية' },
    { name: 'AXA Maroc', logo: '🛡️', description: 'شركة تأمين دولية بخدمات متنوعة' },
    { name: 'Wafasurance Maroc', logo: '🛡️', description: 'تأمينات شاملة ومتنوعة' },
    { name: 'MA Assurance Maroc', logo: '🛡️', description: 'شركة تأمين مغربية موثوقة' },
    { name: 'CNIA Maroc', logo: '🛡️', description: 'تأمينات حياة وممتلكات' },
    { name: 'Reunica Maroc', logo: '🛡️', description: 'خدمات تأمينية متكاملة' },
    { name: 'Maroc Telecom Finance', logo: '📱', description: 'حلول مالية مبتكرة عبر التكنولوجيا' },
    { name: 'Inwi Pay Maroc', logo: '💳', description: 'خدمات دفع إلكتروني متكاملة' },
    { name: 'Orange Money Maroc', logo: '💰', description: 'حلول دفع وتحويل مالي عبر الهاتف' },
    { name: 'Western Union Maroc', logo: '💸', description: 'تحويلات مالية دولية بسرعة' },
    { name: 'MoneyGram Maroc', logo: '💸', description: 'خدمات تحويل أموال دولية' },
    { name: 'PayPal Maroc', logo: '💳', description: 'دفع إلكتروني آمن وموثوق' },
    { name: 'Visa Maroc', logo: '💳', description: 'بطاقات ائتمان وخدمات دفع' },
    { name: 'Mastercard Maroc', logo: '💳', description: 'بطاقات ائتمان دولية' },
    { name: 'American Express Maroc', logo: '💳', description: 'بطاقات ائتمان راقية وخدمات مالية' },
    { name: 'HSBC Maroc', logo: '🏦', description: 'بنك دولي بخدمات مالية شاملة' },
    { name: 'BNP Paribas Maroc', logo: '🏦', description: 'بنك فرنسي بخدمات مالية متكاملة' },
    { name: 'Barclays Maroc', logo: '🏦', description: 'بنك بريطاني بخدمات مالية راقية' },
    { name: 'Citibank Maroc', logo: '🏦', description: 'بنك أمريكي بخدمات مالية دولية' },
    { name: 'Standard Bank Maroc', logo: '🏦', description: 'بنك أفريقي بخدمات مالية متنوعة' }
  ],
  Education: [
    { name: 'Université Mohammed V Maroc', logo: '🎓', description: 'جامعة مغربية رائدة ببرامج أكاديمية متنوعة' },
    { name: 'Université Hassan II Maroc', logo: '📚', description: 'مؤسسة تعليمية مغربية بجودة عالية' },
    { name: 'Université Cadi Ayyad Maroc', logo: '🎓', description: 'جامعة مغربية ببرامج متخصصة' },
    { name: 'Université Ibn Zohr Maroc', logo: '🎓', description: 'مؤسسة تعليمية مغربية متميزة' },
    { name: 'Université Sultan Moulay Slimane Maroc', logo: '🎓', description: 'جامعة مغربية بأبحاث متقدمة' },
    { name: 'British Council Maroc', logo: '🇬🇧', description: 'تعليم اللغة الإنجليزية والثقافة البريطانية' },
    { name: 'Alliance Française Maroc', logo: '🇫🇷', description: 'تعليم اللغة الفرنسية والثقافة الفرنسية' },
    { name: 'Goethe-Institut Maroc', logo: '🇩🇪', description: 'تعليم اللغة الألمانية والثقافة الألمانية' },
    { name: 'Instituto Cervantes Maroc', logo: '🇪🇸', description: 'تعليم اللغة الإسبانية والثقافة الإسبانية' },
    { name: 'Japan Foundation Maroc', logo: '🇯🇵', description: 'تعليم اللغة اليابانية والثقافة اليابانية' },
    { name: 'American School of Tangier Maroc', logo: '🏫', description: 'مدرسة دولية بمنهجية أمريكية' },
    { name: 'Lycée Français Maroc', logo: '🏫', description: 'مدرسة فرنسية بمنهجية متميزة' },
    { name: 'British School Maroc', logo: '🏫', description: 'مدرسة بريطانية بمنهجية دولية' },
    { name: 'International School of Rabat Maroc', logo: '🏫', description: 'مدرسة دولية ببرامج متكاملة' },
    { name: 'Cours Privé Maroc', logo: '📖', description: 'دورات تكميلية وتعليم خاص' },
    { name: 'École de Management Maroc', logo: '💼', description: 'برامج إدارة الأعمال والتسويق' },
    { name: 'Polytechnique Maroc', logo: '🔬', description: 'تعليم هندسي وعلوم متقدم' },
    { name: 'École d\'Ingénieurs Maroc', logo: '⚙️', description: 'برامج هندسية متخصصة' },
    { name: 'Université de Lille Maroc', logo: '🎓', description: 'تعاون أكاديمي مع جامعة فرنسية' },
    { name: 'Université de Paris Maroc', logo: '🎓', description: 'برامج أكاديمية فرنسية متميزة' },
    { name: 'MIT Maroc', logo: '🎓', description: 'تعاون أكاديمي مع معهد ماساتشوستس' },
    { name: 'Stanford Maroc', logo: '🎓', description: 'برامج تعليمية مبتكرة ومتميزة' },
    { name: 'Harvard Business School Maroc', logo: '🎓', description: 'برامج إدارة أعمال عالية المستوى' },
    { name: 'INSEAD Maroc', logo: '🎓', description: 'برامج إدارة أعمال دولية متميزة' },
    { name: 'HEC Paris Maroc', logo: '🎓', description: 'برامج تجارة وإدارة أعمال متميزة' }
  ],
  Healthcare: [
    { name: 'Clinique Ibn Sina Maroc', logo: '🏥', description: 'عيادة متخصصة بخدمات طبية متكاملة' },
    { name: 'Hôpital Ibn Sina Maroc', logo: '🏥', description: 'مستشفى متخصص بخدمات طبية شاملة' },
    { name: 'Clinique Al Amal Maroc', logo: '🏥', description: 'عيادة متخصصة في علاج السرطان' },
    { name: 'Centre Hospitalier Universitaire Maroc', logo: '🏥', description: 'مستشفى جامعي بخدمات طبية متقدمة' },
    { name: 'Clinique El Farabi Maroc', logo: '🏥', description: 'عيادة متخصصة بخدمات طبية متميزة' },
    { name: 'Pharmacie Centrale Maroc', logo: '💊', description: 'صيدلية مركزية بأدوية متنوعة' },
    { name: 'Pharmacie de Garde Maroc', logo: '💊', description: 'صيدلية طارئة بخدمات صيدلانية' },
    { name: 'Laboratoire d\'Analyse Maroc', logo: '🔬', description: 'مختبر تحاليل طبية متخصص' },
    { name: 'Clinique de Radiologie Maroc', logo: '📷', description: 'عيادة تصوير طبي متخصصة' },
    { name: 'Centre de Chirurgie Esthétique Maroc', logo: '💄', description: 'مركز جراحة تجميلية متميز' },
    { name: 'Clinique Dentaire Maroc', logo: '🦷', description: 'عيادة طب أسنان متخصصة' },
    { name: 'Hôpital Psychiatrique Maroc', logo: '🧠', description: 'مستشفى نفسي بخدمات طبية متخصصة' },
    { name: 'Clinique Périnatale Maroc', logo: '🤱', description: 'عيادة توليدية بخدمات طبية متخصصة' },
    { name: 'Centre de Rééducation Maroc', logo: '🏋️', description: 'مركز إعادة تأهيل طبي متخصص' },
    { name: 'Clinique Cardiologique Maroc', logo: '❤️', description: 'عيادة قلب متخصصة بخدمات طبية متميزة' },
    { name: 'Hôpital des Spécialistes Maroc', logo: '🏥', description: 'مستشفى متخصص بخدمات طبية متنوعة' },
    { name: 'Clinique Internationale Maroc', logo: '🏥', description: 'عيادة دولية بخدمات طبية متميزة' },
    { name: 'Centre Médical Maroc', logo: '🏥', description: 'مركز طبي متكامل بخدمات متنوعة' },
    { name: 'Clinique de l\'Île Maroc', logo: '🏥', description: 'عيادة متخصصة بخدمات طبية راقية' },
    { name: 'Hôpital de la Paix Maroc', logo: '🏥', description: 'مستشفى متخصص بخدمات طبية شاملة' },
    { name: 'Clinique du Parc Maroc', logo: '🏥', description: 'عيادة متخصصة بخدمات طبية متميزة' },
    { name: 'Centre de Santé Maroc', logo: '🏥', description: 'مركز صحي متكامل بخدمات طبية' },
    { name: 'Clinique de la Corniche Maroc', logo: '🏥', description: 'عيادة متخصصة بخدمات طبية راقية' },
    { name: 'Hôpital de l\'Avenir Maroc', logo: '🏥', description: 'مستشفى متخصص بخدمات طبية متقدمة' },
    { name: 'Clinique de l\'Espérance Maroc', logo: '🏥', description: 'عيادة متخصصة بخدمات طبية متميزة' }
  ]
};

// Generate random integer
function randomInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

// Generate random element from array
function randomElement(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

// Generate a unique brand name
function generateUniqueBrandName(baseName, index) {
  const suffixes = ['', ' Maroc', ' Group', ' International', ' Holding', ' Corporation', ' Industries'];
  const prefix = Math.random() > 0.7 ? 'شركة ' : '';
  return prefix + baseName + (suffixes[Math.floor(Math.random() * suffixes.length)]);
}

async function seedBrands() {
  try {
    console.log('Starting to seed 200 brand records...');

    // Clear existing brands
    await pool.query('DELETE FROM brands');
    console.log('Cleared existing brands');

    // Generate 200 brands
    const brands = [];
    const categoryKeys = Object.keys(brandData);

    for (let i = 0; i < 200; i++) {
      const categoryKey = categoryKeys[i % categoryKeys.length];
      const categoryBrands = brandData[categoryKey];
      const baseBrand = categoryBrands[i % categoryBrands.length];

      // Generate unique name
      const name = generateUniqueBrandName(baseBrand.name, i);

      // Generate realistic logo URL
      const logoUrl = 'https://api.dicebear.com/7.x/initials/svg?seed=' + encodeURIComponent(name.substring(0, 20));

      // Generate realistic website
      const websiteUrl = 'https://' + name.replace(/\s+/g, '').replace(/'/g, '').toLowerCase() + '.ma';

      // Generate realistic description
      const descriptions = [
        baseBrand.description,
        baseBrand.description + ' نحن الخيار الأفضل لك.',
        baseBrand.description + ' جودة مضمونة وسعر منافس.',
        baseBrand.description + ' خدمة عملاء متميزة ودعم فني.',
        baseBrand.description + ' نحن نقدم أفضل ما لدينا لعملائنا.',
        baseBrand.description + ' موثوقون من قبل آلاف العملاء.',
        baseBrand.description + ' نركز على الابتكار والجودة.',
        baseBrand.description + ' نحن نقدم حلولاً مبتكرة.',
        baseBrand.description + ' خبرة طويلة في المجال.',
        baseBrand.description + ' نلتزم بتقديم أفضل الخدمات.'
      ];
      const description = descriptions[Math.floor(Math.random() * descriptions.length)];

      // Generate realistic country
      const countries = ['المغرب', 'إسبانيا', 'فرنسا', 'السعودية', 'الإمارات', 'ألمانيا', 'الولايات المتحدة', 'اليابان'];
      const country = countries[Math.floor(Math.random() * countries.length)];

      brands.push({
        name: name,
        logo_url: logoUrl,
        website_url: websiteUrl,
        description: description,
        country: country
      });
    }

    // Insert in batches of 25 using parameterized queries
    const batchSize = 25;
    let inserted = 0;

    for (let i = 0; i < brands.length; i += batchSize) {
      const batch = brands.slice(i, i + batchSize);
      for (const brand of batch) {
        await pool.query(
          'INSERT INTO brands (name, logo_url, website_url, description, country) VALUES ($1, $2, $3, $4, $5)',
          [brand.name, brand.logo_url, brand.website_url, brand.description, brand.country]
        );
      }
      inserted += batch.length;
      console.log('Inserted ' + inserted + '/200 brands...');
    }

    // Verify
    const count = await pool.query('SELECT COUNT(*) as count FROM brands');
    console.log('\nTotal brands in database: ' + count.rows[0].count);

    // Show distribution by country
    const countryDist = await pool.query('SELECT country, COUNT(*) as count FROM brands GROUP BY country ORDER BY count DESC');
    console.log('\nCountry distribution:');
    countryDist.rows.forEach(r => console.log('  ' + r.country + ': ' + r.count));

    // Show sample brands
    const sampleBrands = await pool.query('SELECT * FROM brands ORDER BY id LIMIT 10');
    console.log('\nSample brands:');
    sampleBrands.rows.forEach(r => console.log('  ' + r.name + ' (' + r.country + ')'));

    console.log('\n✅ Successfully seeded 200 brand records!');
  } catch (error) {
    console.error('❌ Error:', error.message);
  }
}

seedBrands();
