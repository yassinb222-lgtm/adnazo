import { Dimensions } from 'react-native';
import { scale, BASE_WIDTH, ANIMATION, getPalette, PALETTE, SHADOW } from '../../theme/designSystem';

export { scale, BASE_WIDTH, getHomeTheme, shadowStyle } from '../../theme/designSystem';

const screenWidth = Dimensions.get('window').width;

/** Home screen layout dimensions only — colors/shadows live in designSystem. */
export const HOME_LAYOUT = {
  baseWidth: BASE_WIDTH,
  screenPaddingH: scale(20),
  contentWidth: screenWidth - scale(40),

  glass: {
    headerIcon: { borderWidth: 1 },
    search: { borderWidth: 1 },
    tabBar: { borderWidth: 1 },
  },

  header: {
    height: scale(88),
    paddingH: scale(20),
    paddingTop: scale(12),
    title: {
      text: 'الرئيسية',
      size: scale(28),
      weight: '700' as const,
      lineHeight: scale(32),
    },
    subtitle: {
      text: 'اكتشف أفضل الإعلانات',
      size: scale(13),
      weight: '500' as const,
      opacity: 0.75,
      marginTop: scale(2),
    },
    actions: {
      size: scale(44),
      radius: scale(22),
      gap: scale(8),
      iconBell: scale(18),
      iconTheme: scale(17),
    },
  },

  search: {
    marginTop: scale(20),
    marginH: scale(20),
    height: scale(52),
    radius: scale(16),
    padding: scale(16),
    filter: { size: scale(40), radius: scale(12), iconSize: scale(16) },
    placeholder: { size: scale(14), weight: '500' as const },
    searchIcon: { size: scale(16), opacity: 0.4 },
    iconGap: scale(8),
  },

  categories: {
    marginTop: scale(24),
    sectionTitle: {
      text: 'التصنيفات',
      size: scale(18),
      weight: '700' as const,
      marginBottom: scale(14),
    },
    items: [
      { id: 'electronics', label: 'إلكترونيات', colorKey: 'electronics' as const },
      { id: 'cars', label: 'سيارات', colorKey: 'cars' as const },
      { id: 'real-estate', label: 'عقارات', colorKey: 'realEstate' as const },
      { id: 'fashion', label: 'أزياء', colorKey: 'fashion' as const },
      { id: 'services', label: 'خدمات', colorKey: 'services' as const },
      { id: 'other', label: 'أخرى', colorKey: 'other' as const },
    ],
    card: { size: scale(56), radius: scale(18), gap: scale(12) },
    label: { size: scale(11), weight: '700' as const, marginTop: scale(10) },
    itemWidth: scale(72),
  },

  featured: {
    marginTop: scale(24),
    cardRadius: scale(24),
    imageHeight: scale(220),
    badge: {
      text: 'مميز اليوم ⭐',
      offset: scale(12),
      radius: scale(12),
      paddingH: scale(10),
      paddingV: scale(5),
      fontSize: scale(11),
      weight: '700' as const,
    },
    body: { paddingH: scale(16), paddingV: scale(16) },
    title: { size: scale(22), weight: '700' as const, lineHeight: scale(30), marginBottom: scale(8) },
    price: { size: scale(26), weight: '800' as const, marginBottom: scale(6) },
    location: { size: scale(13), weight: '500' as const },
    dots: {
      size: scale(8),
      gap: scale(8),
      marginTop: scale(12),
      activeWidth: scale(20),
      activeRadius: scale(4),
      inactiveOpacity: 0.3,
    },
    pressScale: 0.97,
    pressDuration: ANIMATION.pressCard,
  },

  latest: {
    marginTop: scale(28),
    sectionTitle: {
      text: 'أحدث الإعلانات',
      size: scale(18),
      weight: '700' as const,
      marginBottom: scale(14),
    },
    card: {
      width: scale(268),
      radius: scale(18),
      gap: scale(16),
      image: {
        padding: scale(12),
        height: scale(156),
        radius: scale(16),
      },
      overlay: {
        fav: { size: scale(36), radius: scale(18), offset: scale(12), iconSize: scale(16) },
        time: {
          offset: scale(12),
          radius: scale(10),
          paddingH: scale(8),
          paddingV: scale(4),
          fontSize: scale(10),
          weight: '600' as const,
        },
      },
      body: { paddingH: scale(14), paddingTop: scale(10), paddingBottom: scale(14) },
      category: {
        paddingH: scale(8),
        paddingV: scale(3),
        radius: scale(6),
        fontSize: scale(10),
        weight: '700' as const,
        marginBottom: scale(6),
      },
      title: { size: scale(15), weight: '800' as const, lineHeight: scale(21), marginBottom: scale(6), minHeight: scale(42) },
      price: { size: scale(17), weight: '900' as const, marginBottom: scale(4) },
      location: { size: scale(12), weight: '500' as const },
      pressScale: 0.97,
      pressDuration: ANIMATION.pressCard,
    },
    listPaddingBottom: scale(120),
  },

  tabBar: {
    height: scale(84),
    marginH: scale(16),
    radius: scale(28),
    paddingH: scale(4),
    icon: { size: scale(20), marginBottom: scale(2) },
    label: { size: scale(10), weight: '500' as const },
    center: {
      size: scale(64),
      radius: scale(32),
      color: getPalette(false).primary,
      gradientTop: getPalette(false).primaryGradientEnd,
      gradientBase: getPalette(false).primaryGradientBase,
      lift: scale(-30),
      iconSize: scale(30),
      border: scale(3),
      iconColor: getPalette(false).onPrimary,
      shadow: { offsetY: scale(8), opacity: SHADOW.featured.opacity, radius: scale(16), elevation: SHADOW.featured.elevation },
    },
    tabs: [
      { key: 'Profile', label: 'حسابي', icon: '👤', isCenter: false },
      { key: 'Favorites', label: 'المفضلة', icon: '❤️', isCenter: false },
      { key: 'Ads', label: 'إضافة', icon: '+', isCenter: true },
      { key: 'Search', label: 'بحث', icon: '🔍', isCenter: false },
      { key: 'Home', label: 'الرئيسية', icon: '🏠', isCenter: false },
    ],
  },

  ambient: {
    purpleOrbTop: { top: scale(-60), right: scale(-40), size: scale(260), opacity: 0.14 },
    blueOrbMid: { topRatio: 0.38, left: scale(-70), size: scale(220), opacity: 0.1 },
    purpleOrbBottom: { bottom: scale(80), right: scale(-30), size: scale(200), opacity: 0.08 },
  },

  animation: {
    categoryPressScale: 0.95,
    categoryPressDuration: ANIMATION.pressCategory,
    cardPressScale: 0.97,
    cardPressDuration: ANIMATION.pressCard,
    themeSwitchDuration: ANIMATION.themeSwitch,
    tabChangeDuration: ANIMATION.tabChange,
    favBounceDuration: ANIMATION.favBounce,
    centerPressScale: 0.94,
    centerPressDuration: ANIMATION.centerPress,
  },
} as const;

export type HomeCategoryKey = keyof typeof PALETTE.light.category;

export const HOME_CATEGORIES = HOME_LAYOUT.categories.items;
