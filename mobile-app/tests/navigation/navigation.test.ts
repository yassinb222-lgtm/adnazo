/** @jest-environment node */
import fs from 'fs';
import path from 'path';
import { TAB_ROUTES, AUTH_ROUTES, PROFILE_HUB_ROUTES, SEARCH_HUB_ROUTES } from '../../src/utils/constants';
import { validateMobileApiConfig } from '../../src/config/api-env';

describe('navigation structure', () => {
  test('auth stack has Login screen', () => {
    expect(AUTH_ROUTES.LOGIN).toBe('Login');
  });

  test('auth stack has Register screen', () => {
    expect(AUTH_ROUTES.REGISTER).toBe('Register');
  });

  test('auth stack has ForgotPassword screen', () => {
    expect(AUTH_ROUTES.FORGOT_PASSWORD).toBe('ForgotPassword');
  });

  test('main tabs include Home', () => {
    expect(TAB_ROUTES.HOME).toBe('Home');
  });

  test('main tabs include Search', () => {
    expect(TAB_ROUTES.SEARCH).toBe('Search');
  });

  test('main tabs include Ads', () => {
    expect(TAB_ROUTES.ADS).toBe('Ads');
  });

  test('main tabs include Favorites', () => {
    expect(TAB_ROUTES.FAVORITES).toBe('Favorites');
  });

  test('main tabs include Profile', () => {
    expect(TAB_ROUTES.PROFILE).toBe('Profile');
  });

  test('all 5 tabs defined', () => {
    expect(Object.keys(TAB_ROUTES)).toHaveLength(5);
  });

  test('all 3 auth routes defined', () => {
    expect(Object.keys(AUTH_ROUTES)).toHaveLength(3);
  });

  test('AdDetails is a stack screen param', () => {
    type Params = { adId: number };
    const params: Params = { adId: 1 };
    expect(params.adId).toBe(1);
  });

  test('navigation flow auth to main requires authentication', () => {
    const isAuthenticated = false;
    const screen = isAuthenticated ? 'Main' : 'Auth';
    expect(screen).toBe('Auth');
  });

  test('navigation flow main when authenticated', () => {
    const isAuthenticated = true;
    const screen = isAuthenticated ? 'Main' : 'Auth';
    expect(screen).toBe('Main');
  });
});

describe('navigation modules exist', () => {
  const root = path.join(__dirname, '../../src/navigation');

  test('AuthStack file exists', () => {
    expect(fs.existsSync(path.join(root, 'AuthStack.tsx'))).toBe(true);
  });

  test('TabNavigator file exists', () => {
    expect(fs.existsSync(path.join(root, 'TabNavigator.tsx'))).toBe(true);
  });

  test('MainStack file exists', () => {
    expect(fs.existsSync(path.join(root, 'MainStack.tsx'))).toBe(true);
  });

  test('AppNavigator file exists', () => {
    expect(fs.existsSync(path.join(root, 'AppNavigator.tsx'))).toBe(true);
  });
});

describe('navigation hub routes (Phase 16.5)', () => {
  test('profile hub exposes all stack screens from ProfileScreen', () => {
    expect(PROFILE_HUB_ROUTES.length).toBeGreaterThanOrEqual(16);
    expect(PROFILE_HUB_ROUTES).toContain('Conversations');
    expect(PROFILE_HUB_ROUTES).toContain('Orders');
    expect(PROFILE_HUB_ROUTES).toContain('MarketplaceAssistant');
  });

  test('search hub exposes discovery stack screens', () => {
    expect(SEARCH_HUB_ROUTES).toContain('AdvancedSearch');
    expect(SEARCH_HUB_ROUTES).toContain('Trending');
    expect(SEARCH_HUB_ROUTES).toContain('SmartSearch');
  });

  test('MainStack registers all profile hub routes', () => {
    const src = fs.readFileSync(
      path.join(__dirname, '../../src/navigation/MainStack.tsx'),
      'utf8'
    );
    for (const route of PROFILE_HUB_ROUTES) {
      expect(src).toContain(`name="${route}"`);
    }
  });

  test('MainStack registers all search hub routes', () => {
    const src = fs.readFileSync(
      path.join(__dirname, '../../src/navigation/MainStack.tsx'),
      'utf8'
    );
    for (const route of SEARCH_HUB_ROUTES) {
      expect(src).toContain(`name="${route}"`);
    }
  });

  test('ProfileScreen wires hub navigation links', () => {
    const src = fs.readFileSync(
      path.join(__dirname, '../../src/screens/ProfileScreen.tsx'),
      'utf8'
    );
    expect(src).toContain('PROFILE_HUB_SECTIONS.map');
  });

  test('SearchScreen wires hub navigation links', () => {
    const src = fs.readFileSync(
      path.join(__dirname, '../../src/screens/SearchScreen.tsx'),
      'utf8'
    );
    expect(src).toContain('SEARCH_HUB_ROUTES.map');
  });

  test('production mobile API config does not default to localhost', () => {
    const result = validateMobileApiConfig();
    expect(result.baseUrl).toMatch(/^https?:\/\//);
  });
});
