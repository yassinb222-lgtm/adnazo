/**
 * Brand Identity System — Adnazo Launch Readiness (Phase 6)
 *
 * Central asset paths for logo, icon, splash screen, and brand colors.
 * Place files under public/branding/ — see public/branding/README.md.
 */
const company = require('./company');

const brandIdentity = {
  appName: company.appName,
  companyName: company.companyName,
  slogan: company.slogan,

  logo: {
    primary: '/public/branding/logo.svg',
    png: '/public/branding/logo.png',
    dark: '/public/branding/logo-dark.png',
    favicon: '/public/branding/favicon.ico',
    alt: `${company.appName} logo`,
  },

  icon: {
    app: '/public/branding/icon.png',
    appRound: '/public/branding/icon-round.png',
    notification: '/public/branding/notification-icon.png',
    sizes: [48, 72, 96, 144, 192, 512],
  },

  splash: {
    mobile: '/public/branding/splash.png',
    mobileDark: '/public/branding/splash-dark.png',
    backgroundColor: '#2563EB',
  },

  colors: {
    primary: '#2563EB',
    primaryDark: '#1D4ED8',
    primaryLight: '#DBEAFE',
    accent: '#F59E0B',
    background: '#F8FAFC',
    text: '#0F172A',
    textSecondary: '#64748B',
  },

  typography: {
    fontFamily: 'Inter, system-ui, -apple-system, sans-serif',
    headingWeight: 700,
    bodyWeight: 400,
  },

  /** Mobile app mirrors these paths in mobile-app/assets/branding/ */
  mobile: {
    icon: './assets/branding/icon.png',
    splash: './assets/branding/splash.png',
    adaptiveIcon: './assets/branding/adaptive-icon.png',
  },
};

module.exports = brandIdentity;
