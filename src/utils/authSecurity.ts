export interface PasswordRuleStatus {
  minLength: boolean;
  maxLength: boolean;
  hasUpper: boolean;
  hasLower: boolean;
  hasNumber: boolean;
  hasSpecial: boolean;
  noWhitespaceEdges: boolean;
  notContainsIdentity: boolean;
  notCommonWeak: boolean;
}

export interface PasswordStrengthResult {
  score: 0 | 1 | 2 | 3 | 4;
  label: 'Very Weak' | 'Weak' | 'Fair' | 'Strong' | 'Very Strong';
  valid: boolean;
  rules: PasswordRuleStatus;
  error: string | null;
}

export interface EmailValidationResult {
  valid: boolean;
  normalized: string;
  error: string | null;
  typoSuggestion: string | null;
}

export interface NameValidationResult {
  valid: boolean;
  normalized: string;
  error: string | null;
}

export const MIN_PASSWORD_LENGTH = 10;
export const MAX_PASSWORD_LENGTH = 128;

// Well-known disposable / throwaway / placeholder domains blocked on Sign Up & Reset
const DISPOSABLE_OR_PLACEHOLDER_DOMAINS = new Set<string>([
  'mailinator.com',
  'mailinator.net',
  'mailinator.org',
  'tempmail.com',
  'tempmail.net',
  'tempmail.org',
  'temp-mail.org',
  'temp-mail.io',
  'tempmailo.com',
  'guerrillamail.com',
  'guerrillamail.org',
  'guerrillamail.net',
  'guerrillamail.biz',
  'sharklasers.com',
  'grr.la',
  'yopmail.com',
  'yopmail.fr',
  'yopmail.net',
  '10minutemail.com',
  '10minutemail.net',
  '10minmail.com',
  'minutemail.com',
  'trashmail.com',
  'trashmail.de',
  'trashmail.net',
  'throwawaymail.com',
  'getnada.com',
  'nada.email',
  'fakeinbox.com',
  'fakemailgenerator.com',
  'dispostable.com',
  'maildrop.cc',
  'emailondeck.com',
  'mintemail.com',
  'mohmal.com',
  'mailnesia.com',
  'spamgourmet.com',
  'mytemp.email',
  'dropmail.me',
  'burnermail.io',
  'anonaddy.me',
  'example.com',
  'example.org',
  'example.net',
  'test.com',
  'test.org',
  'invalid.com',
  'localhost',
  'localhost.localdomain',
]);

const RESERVED_TLDS = new Set<string>(['local', 'localhost', 'invalid', 'internal', 'test', 'example']);

const COMMON_DOMAIN_TYPOS: Record<string, string> = {
  'gamil.com': 'gmail.com',
  'gmial.com': 'gmail.com',
  'gmal.com': 'gmail.com',
  'gmail.co': 'gmail.com',
  'gmail.con': 'gmail.com',
  'gnail.com': 'gmail.com',
  'hotmal.com': 'hotmail.com',
  'hotmial.com': 'hotmail.com',
  'hotmail.con': 'hotmail.com',
  'outlok.com': 'outlook.com',
  'outllok.com': 'outlook.com',
  'outlook.con': 'outlook.com',
  'yaho.com': 'yahoo.com',
  'yahooo.com': 'yahoo.com',
  'yahoo.con': 'yahoo.com',
  'iclod.com': 'icloud.com',
  'icoud.com': 'icloud.com',
  'protonmal.com': 'protonmail.com',
};

const COMMON_WEAK_PASSWORDS = new Set<string>([
  'password',
  'password1',
  'password12',
  'password123',
  'password123!',
  'p@ssword',
  'p@ssword1',
  'p@ssw0rd',
  'passw0rd',
  '123456',
  '1234567',
  '12345678',
  '123456789',
  '1234567890',
  '123456789a!',
  'qwerty',
  'qwerty123',
  'qwertyuiop',
  'qwerty123!',
  'admin',
  'admin123',
  'admin@123',
  'administrator',
  'welcome',
  'welcome1',
  'welcome123',
  'welcome@123',
  'letmein',
  'iloveyou',
  'sunshine',
  'princess',
  'football',
  'baseball',
  'dragon',
  'monkey',
  'abc123',
  'abcd1234',
  'asdfghjkl',
  'zxcvbnm',
  '000000',
  '111111',
  'changeme',
  'pathfinder',
  'pathfinder123',
  'pathfinder@123',
]);

export function validateFullName(rawName: string): NameValidationResult {
  const normalized = (rawName || '').trim().replace(/\s+/g, ' ');
  if (normalized.length < 2) {
    return {
      valid: false,
      normalized,
      error: 'Please enter your full name (at least 2 characters).',
    };
  }
  if (normalized.length > 80) {
    return {
      valid: false,
      normalized,
      error: 'Full name must be 80 characters or fewer.',
    };
  }
  if (/[<>[\]{}\\]/.test(normalized) || /https?:\/\//i.test(normalized)) {
    return {
      valid: false,
      normalized,
      error: 'Full name contains unsupported characters or links.',
    };
  }
  const letterCount = (normalized.match(/\p{L}/gu) || []).length;
  if (letterCount < 2) {
    return {
      valid: false,
      normalized,
      error: 'Full name must include at least 2 alphabetic letters.',
    };
  }
  return { valid: true, normalized, error: null };
}

export function validateEmailAddress(
  rawEmail: string,
  options?: { blockDisposable?: boolean }
): EmailValidationResult {
  const normalized = (rawEmail || '').trim().toLowerCase();
  const blockDisposable = options?.blockDisposable ?? true;

  if (!normalized) {
    return {
      valid: false,
      normalized,
      error: 'Email address is required.',
      typoSuggestion: null,
    };
  }
  if (normalized.length > 254) {
    return {
      valid: false,
      normalized,
      error: 'Email address is too long (maximum 254 characters).',
      typoSuggestion: null,
    };
  }
  if (/\s/.test(normalized) || normalized.includes('..')) {
    return {
      valid: false,
      normalized,
      error: 'Please enter a valid email address without spaces or consecutive dots.',
      typoSuggestion: null,
    };
  }

  const parts = normalized.split('@');
  if (parts.length !== 2) {
    return {
      valid: false,
      normalized,
      error: 'Please enter a valid email address (for example, name@domain.com).',
      typoSuggestion: null,
    };
  }

  const [localPart, domain] = parts;
  if (
    !localPart ||
    localPart.length > 64 ||
    localPart.startsWith('.') ||
    localPart.endsWith('.') ||
    !/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+$/i.test(localPart)
  ) {
    return {
      valid: false,
      normalized,
      error: 'Please enter a valid email username before the @ symbol.',
      typoSuggestion: null,
    };
  }

  const domainLabels = domain.split('.');
  if (
    !domain ||
    domain.length > 253 ||
    domainLabels.length < 2 ||
    domainLabels.some((lbl) => !lbl || lbl.startsWith('-') || lbl.endsWith('-') || !/^[a-z0-9-]+$/i.test(lbl))
  ) {
    return {
      valid: false,
      normalized,
      error: 'Please enter a valid email domain (for example, gmail.com or company.org).',
      typoSuggestion: null,
    };
  }

  const tld = domainLabels[domainLabels.length - 1];
  if (!/^[a-z]{2,24}$/i.test(tld) || RESERVED_TLDS.has(tld)) {
    return {
      valid: false,
      normalized,
      error: 'Please use a real email domain with a valid extension.',
      typoSuggestion: null,
    };
  }

  if (blockDisposable) {
    for (const blocked of DISPOSABLE_OR_PLACEHOLDER_DOMAINS) {
      if (domain === blocked || domain.endsWith(`.${blocked}`)) {
        return {
          valid: false,
          normalized,
          error:
            'Disposable or placeholder email addresses are not permitted. Please use your permanent email address.',
          typoSuggestion: null,
        };
      }
    }
  }

  const suggestedDomain = COMMON_DOMAIN_TYPOS[domain];
  const typoSuggestion = suggestedDomain ? `${localPart}@${suggestedDomain}` : null;

  return {
    valid: true,
    normalized,
    error: null,
    typoSuggestion,
  };
}

function hasSequentialOrRepeatedPattern(pw: string): boolean {
  const lower = pw.toLowerCase();
  if (/(.)\1{4,}/.test(lower)) return true;
  if (COMMON_WEAK_PASSWORDS.has(lower)) return true;
  const strippedDigitsSymbols = lower.replace(/[^a-z]/g, '');
  if (strippedDigitsSymbols.length >= 4 && COMMON_WEAK_PASSWORDS.has(strippedDigitsSymbols)) {
    return true;
  }
  return false;
}

export function evaluatePasswordStrength(
  password: string,
  context?: { email?: string; fullName?: string }
): PasswordStrengthResult {
  const raw = typeof password === 'string' ? password : '';
  const minLength = raw.length >= MIN_PASSWORD_LENGTH;
  const maxLength = raw.length <= MAX_PASSWORD_LENGTH;
  const hasUpper = /[A-Z]/.test(raw);
  const hasLower = /[a-z]/.test(raw);
  const hasNumber = /[0-9]/.test(raw);
  const hasSpecial = /[^A-Za-z0-9\s]/.test(raw);
  const noWhitespaceEdges = raw.length === 0 || (raw === raw.trim() && !/\s/.test(raw));

  const lower = raw.toLowerCase();
  const emailLocal = (context?.email || '').trim().toLowerCase().split('@')[0] || '';
  const nameTokens = (context?.fullName || '')
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter((t) => t.length >= 3);

  const containsEmailLocal = emailLocal.length >= 3 && lower.includes(emailLocal);
  const containsNameToken = nameTokens.some((tok) => lower.includes(tok));
  const notContainsIdentity = !containsEmailLocal && !containsNameToken;
  const notCommonWeak = raw.length === 0 ? true : !hasSequentialOrRepeatedPattern(raw);

  const rules: PasswordRuleStatus = {
    minLength,
    maxLength,
    hasUpper,
    hasLower,
    hasNumber,
    hasSpecial,
    noWhitespaceEdges,
    notContainsIdentity,
    notCommonWeak,
  };

  let error: string | null = null;
  if (!raw) {
    error = 'Password is required.';
  } else if (!maxLength) {
    error = `Password must be ${MAX_PASSWORD_LENGTH} characters or fewer.`;
  } else if (!noWhitespaceEdges) {
    error = 'Password cannot contain spaces.';
  } else if (!minLength) {
    error = `Password must be at least ${MIN_PASSWORD_LENGTH} characters long.`;
  } else if (!hasUpper || !hasLower || !hasNumber || !hasSpecial) {
    error =
      'Password must include uppercase, lowercase, a number, and a special character (e.g. !@#$%).';
  } else if (!notContainsIdentity) {
    error = 'Password must not contain your name or email username.';
  } else if (!notCommonWeak) {
    error = 'This password is too common or predictable. Choose a stronger passphrase.';
  }

  let points = 0;
  if (minLength) points += 1;
  if (raw.length >= 14) points += 1;
  if (hasUpper && hasLower) points += 1;
  if (hasNumber && hasSpecial) points += 1;
  if (!notCommonWeak || !notContainsIdentity || !noWhitespaceEdges) {
    points = Math.min(points, 1);
  }

  const score = Math.max(0, Math.min(4, points)) as 0 | 1 | 2 | 3 | 4;
  const labels: Record<0 | 1 | 2 | 3 | 4, PasswordStrengthResult['label']> = {
    0: 'Very Weak',
    1: 'Weak',
    2: 'Fair',
    3: 'Strong',
    4: 'Very Strong',
  };

  return {
    score,
    label: labels[score],
    valid: error === null,
    rules,
    error,
  };
}

// ============================================================================
// Client-side Progressive Brute-Force Lockout Helper
// ============================================================================
const AUTH_ATTEMPT_STORAGE_KEY = 'pf_auth_throttle_v1';
const MAX_FAILED_BEFORE_LOCKOUT = 5;

interface AuthThrottleState {
  failures: number;
  lockoutLevel: number;
  lockedUntil: number;
}

function readThrottleState(): AuthThrottleState {
  if (typeof window === 'undefined') {
    return { failures: 0, lockoutLevel: 0, lockedUntil: 0 };
  }
  try {
    const raw = window.localStorage.getItem(AUTH_ATTEMPT_STORAGE_KEY);
    if (!raw) return { failures: 0, lockoutLevel: 0, lockedUntil: 0 };
    const parsed = JSON.parse(raw) as Partial<AuthThrottleState>;
    return {
      failures: Number(parsed.failures) || 0,
      lockoutLevel: Number(parsed.lockoutLevel) || 0,
      lockedUntil: Number(parsed.lockedUntil) || 0,
    };
  } catch {
    return { failures: 0, lockoutLevel: 0, lockedUntil: 0 };
  }
}

function writeThrottleState(state: AuthThrottleState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(AUTH_ATTEMPT_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage quota failures
  }
}

export function getAuthLockoutRemainingSeconds(): number {
  const st = readThrottleState();
  if (!st.lockedUntil || st.lockedUntil <= Date.now()) return 0;
  return Math.max(1, Math.ceil((st.lockedUntil - Date.now()) / 1000));
}

export function recordFailedAuthAttempt(): {
  failures: number;
  lockedSeconds: number;
} {
  const prev = readThrottleState();
  const nextFailures = prev.failures + 1;
  if (nextFailures >= MAX_FAILED_BEFORE_LOCKOUT) {
    const nextLevel = Math.min(3, prev.lockoutLevel + 1);
    const durationsSec = [60, 180, 300];
    const lockSec = durationsSec[nextLevel - 1] || 300;
    writeThrottleState({
      failures: 0,
      lockoutLevel: nextLevel,
      lockedUntil: Date.now() + lockSec * 1000,
    });
    return { failures: nextFailures, lockedSeconds: lockSec };
  }
  writeThrottleState({
    failures: nextFailures,
    lockoutLevel: prev.lockoutLevel,
    lockedUntil: prev.lockedUntil,
  });
  return { failures: nextFailures, lockedSeconds: 0 };
}

export function clearFailedAuthAttempts(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(AUTH_ATTEMPT_STORAGE_KEY);
  } catch {
    // ignore
  }
}
