/** @jest-environment node */
import fs from 'fs';
import path from 'path';
import { Ad, AuthState, MobileEnvelope } from '../../src/types';

describe('types', () => {
  test('Ad type shape', () => {
    const ad: Ad = {
      id: 1,
      title: 'Test',
      description: 'Description',
      category: 'Fashion',
      views: 100
    };
    expect(ad.id).toBe(1);
    expect(ad.recommendationScore).toBeUndefined();
  });

  test('Ad with recommendation metadata', () => {
    const ad: Ad = {
      id: 2,
      title: 'Rec',
      description: 'D',
      recommendationScore: 0.85,
      recommendationType: 'personalized'
    };
    expect(ad.recommendationType).toBe('personalized');
  });

  test('AuthState initial shape', () => {
    const state: AuthState = {
      user: null,
      tokens: null,
      isAuthenticated: false,
      isLoading: false,
      error: null
    };
    expect(state.isAuthenticated).toBe(false);
  });

  test('MobileEnvelope success shape', () => {
    const envelope: MobileEnvelope<{ count: number }> = {
      success: true,
      data: { count: 5 },
      meta: { apiVersion: 'v1', timestamp: '2026-08-12T00:00:00.000Z' },
      error: null
    };
    expect(envelope.success).toBe(true);
    expect(envelope.data.count).toBe(5);
  });

  test('MobileEnvelope error shape', () => {
    const envelope: MobileEnvelope<null> = {
      success: false,
      data: null as never,
      meta: { apiVersion: 'v1', timestamp: '2026-08-12T00:00:00.000Z' },
      error: { code: 'UNAUTHORIZED', message: 'Invalid token', statusCode: 401 }
    };
    expect(envelope.error?.statusCode).toBe(401);
  });
});

describe('screen modules exist', () => {
  const screensDir = path.join(__dirname, '../../src/screens');
  const screens = [
    'LoginScreen.tsx',
    'RegisterScreen.tsx',
    'ForgotPasswordScreen.tsx',
    'HomeScreen.tsx',
    'SearchScreen.tsx',
    'AdDetailsScreen.tsx',
    'AdsScreen.tsx',
    'FavoritesScreen.tsx',
    'ProfileScreen.tsx'
  ];

  for (const screen of screens) {
    test(`${screen} exists`, () => {
      expect(fs.existsSync(path.join(screensDir, screen))).toBe(true);
    });
  }
});

describe('component modules exist', () => {
  const componentsDir = path.join(__dirname, '../../src/components');
  const components = [
    'AdCard.tsx',
    'SearchBar.tsx',
    'LoadingSpinner.tsx',
    'EmptyState.tsx',
    'CategoryFilter.tsx',
    'SectionHeader.tsx'
  ];

  for (const component of components) {
    test(`${component} exists`, () => {
      expect(fs.existsSync(path.join(componentsDir, component))).toBe(true);
    });
  }
});

describe('hook modules', () => {
  test('useStore hooks export', () => {
    const hooks = require('../../src/hooks/useStore');
    expect(hooks.useAppDispatch).toBeDefined();
    expect(hooks.useAppSelector).toBeDefined();
  });

  test('useAuth hook file exists', () => {
    expect(fs.existsSync(path.join(__dirname, '../../src/hooks/useAuth.ts'))).toBe(true);
  });
});

describe('api modules exist', () => {
  const apiDir = path.join(__dirname, '../../src/api');
  const modules = ['client.ts', 'auth.ts', 'ads.ts', 'search.ts', 'recommendations.ts', 'mobile.ts'];

  for (const mod of modules) {
    test(`${mod} exists`, () => {
      expect(fs.existsSync(path.join(apiDir, mod))).toBe(true);
    });
  }
});

describe('store modules exist', () => {
  const storeDir = path.join(__dirname, '../../src/store');
  const slices = ['authSlice.ts', 'adsSlice.ts', 'recommendationsSlice.ts', 'notificationsSlice.ts', 'profileSlice.ts', 'index.ts'];

  for (const slice of slices) {
    test(`${slice} exists`, () => {
      expect(fs.existsSync(path.join(storeDir, slice))).toBe(true);
    });
  }
});
