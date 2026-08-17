/** @jest-environment node */
import fs from 'fs';
import path from 'path';
import { APP_CONFIG, LEGAL_URLS, PROFILE_HUB_SECTIONS, PROFILE_HUB_ROUTES } from '../src/utils/constants';
import { NAV_PREFIXES, navigationLinking } from '../src/navigation/linking';
import { getAdDeepLink, getAdShareUrl, getStorefrontDeepLink, getStorefrontShareUrl } from '../src/utils/marketplaceActions';
import branding from '../src/config/branding';

const root = path.join(__dirname, '..');

describe('Phase 9 app store and UX readiness', () => {
  test('version metadata is present', () => {
    expect(APP_CONFIG.APP_VERSION).toBe('1.0.0');
    expect(APP_CONFIG.BUILD_NUMBER).toBe('1');
    expect(branding.version.marketing).toBe('1.0.0');
  });

  test('privacy and terms links are absolute https', () => {
    expect(LEGAL_URLS.privacy).toMatch(/^https:\/\/adnazo\.com\/privacy/);
    expect(LEGAL_URLS.terms).toMatch(/^https:\/\/adnazo\.com\/terms/);
    expect(branding.legalPages.privacy).toContain('privacy');
    expect(branding.legalPages.terms).toContain('terms');
  });

  test('deep link prefixes cover custom scheme and https', () => {
    expect(NAV_PREFIXES).toContain('adnazo://');
    expect(NAV_PREFIXES).toContain('https://adnazo.com');
    expect(navigationLinking.config.screens.Main.screens.AdDetails).toBe('ad/:adId');
    expect(navigationLinking.config.screens.Main.screens.Store).toBe('store/:advertiserId');
  });

  test('share links use public site URLs', () => {
    const ad = { id: 42, title: 'Test' } as { id: number; title: string };
    expect(getAdDeepLink(ad as never)).toBe('adnazo://ad/42');
    expect(getAdShareUrl(ad as never)).toBe('https://adnazo.com/ad/42');
    expect(getStorefrontDeepLink(9)).toBe('adnazo://store/9');
    expect(getStorefrontShareUrl(9)).toBe('https://adnazo.com/store/9');
  });

  test('profile hub sections cover every hub route', () => {
    const fromSections = PROFILE_HUB_SECTIONS.flatMap((s) => [...s.routes]);
    expect(fromSections).toEqual([...PROFILE_HUB_ROUTES]);
  });

  test('screen state and list styles exist', () => {
    expect(fs.existsSync(path.join(root, 'src/components/ScreenState.tsx'))).toBe(true);
    expect(fs.existsSync(path.join(root, 'src/theme/listStyles.ts'))).toBe(true);
    expect(fs.existsSync(path.join(root, 'src/assets/branding/app-icon.png'))).toBe(true);
    expect(fs.existsSync(path.join(root, 'src/assets/branding/splash.png'))).toBe(true);
  });

  test('AppNavigator wires linking', () => {
    const src = fs.readFileSync(path.join(root, 'src/navigation/AppNavigator.tsx'), 'utf8');
    expect(src).toContain('linking={navigationLinking}');
  });

  test('profile screen exposes legal links and version', () => {
    const src = fs.readFileSync(path.join(root, 'src/screens/ProfileScreen.tsx'), 'utf8');
    expect(src).toContain('LEGAL_URLS.privacy');
    expect(src).toContain('LEGAL_URLS.terms');
    expect(src).toContain('app-version');
  });
});
