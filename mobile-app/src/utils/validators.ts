const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isValidEmail(email: string): boolean {
  return EMAIL_REGEX.test(email.trim());
}

export function isValidPassword(password: string): boolean {
  return password.length >= 6;
}

export function isValidName(name: string): boolean {
  return name.trim().length >= 2;
}

export function validateLoginForm(email: string, password: string): string | null {
  if (!email.trim()) return 'Email is required';
  if (!isValidEmail(email)) return 'Invalid email address';
  if (!password) return 'Password is required';
  if (!isValidPassword(password)) return 'Password must be at least 6 characters';
  return null;
}

export function validateRegisterForm(
  fullName: string,
  email: string,
  password: string,
  confirmPassword: string
): string | null {
  if (!isValidName(fullName)) return 'Full name must be at least 2 characters';
  if (!isValidEmail(email)) return 'Invalid email address';
  if (!isValidPassword(password)) return 'Password must be at least 6 characters';
  if (password !== confirmPassword) return 'Passwords do not match';
  return null;
}

export function validateForgotPasswordForm(email: string): string | null {
  if (!email.trim()) return 'Email is required';
  if (!isValidEmail(email)) return 'Invalid email address';
  return null;
}

export function sanitizeSearchQuery(query: string): string {
  return query.trim().slice(0, 200);
}
