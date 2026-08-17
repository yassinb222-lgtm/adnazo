/** @jest-environment node */
import {
  isValidEmail,
  isValidPassword,
  isValidName,
  validateLoginForm,
  validateRegisterForm,
  validateForgotPasswordForm,
  sanitizeSearchQuery
} from '../../src/utils/validators';

describe('validators', () => {
  test('isValidEmail accepts valid email', () => {
    expect(isValidEmail('user@test.com')).toBe(true);
  });

  test('isValidEmail rejects invalid email', () => {
    expect(isValidEmail('not-an-email')).toBe(false);
    expect(isValidEmail('')).toBe(false);
  });

  test('isValidPassword requires 6+ chars', () => {
    expect(isValidPassword('123456')).toBe(true);
    expect(isValidPassword('12345')).toBe(false);
  });

  test('isValidName requires 2+ chars', () => {
    expect(isValidName('Jo')).toBe(true);
    expect(isValidName('J')).toBe(false);
  });

  test('validateLoginForm valid input', () => {
    expect(validateLoginForm('user@test.com', 'password123')).toBeNull();
  });

  test('validateLoginForm missing email', () => {
    expect(validateLoginForm('', 'password123')).toBe('Email is required');
  });

  test('validateLoginForm invalid email', () => {
    expect(validateLoginForm('bad', 'password123')).toBe('Invalid email address');
  });

  test('validateLoginForm missing password', () => {
    expect(validateLoginForm('user@test.com', '')).toBe('Password is required');
  });

  test('validateLoginForm short password', () => {
    expect(validateLoginForm('user@test.com', '123')).toBe('Password must be at least 6 characters');
  });

  test('validateRegisterForm valid input', () => {
    expect(validateRegisterForm('John Doe', 'user@test.com', 'password123', 'password123')).toBeNull();
  });

  test('validateRegisterForm short name', () => {
    expect(validateRegisterForm('J', 'user@test.com', 'password123', 'password123')).toBeTruthy();
  });

  test('validateRegisterForm password mismatch', () => {
    expect(validateRegisterForm('John', 'user@test.com', 'password123', 'different')).toBe('Passwords do not match');
  });

  test('validateForgotPasswordForm valid', () => {
    expect(validateForgotPasswordForm('user@test.com')).toBeNull();
  });

  test('validateForgotPasswordForm invalid', () => {
    expect(validateForgotPasswordForm('bad')).toBe('Invalid email address');
  });

  test('sanitizeSearchQuery trims and limits', () => {
    expect(sanitizeSearchQuery('  phone  ')).toBe('phone');
    expect(sanitizeSearchQuery('a'.repeat(300)).length).toBe(200);
  });
});
