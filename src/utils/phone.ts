/**
 * Helpers for Vietnamese 10-digit phone numbers formatted as 0xxx.xxx.xxx.
 */

export function extractPhoneDigits(value: string): string {
  return value.replace(/\D/g, '').slice(0, 10);
}

export function formatPhoneNumber(value: string): string {
  const digits = extractPhoneDigits(value);
  if (digits.length <= 4) return digits;
  if (digits.length <= 7) return `${digits.slice(0, 4)}.${digits.slice(4)}`;
  return `${digits.slice(0, 4)}.${digits.slice(4, 7)}.${digits.slice(7, 10)}`;
}

export function isValidVietnamPhone(value: string): boolean {
  return /^0\d{9}$/.test(extractPhoneDigits(value));
}

export function getPhoneValidationError(value: string, required = false): string | null {
  const digits = extractPhoneDigits(value);
  if (!digits) {
    return required ? 'Vui lòng nhập số điện thoại (đủ 10 số, bắt đầu bằng số 0).' : null;
  }
  if (!digits.startsWith('0')) {
    return 'Số điện thoại phải bắt đầu bằng số 0 và đủ 10 số (ví dụ: 0912.345.678).';
  }
  if (digits.length !== 10) {
    return `Số điện thoại phải đủ 10 số (hiện mới có ${digits.length}/10 số).`;
  }
  return null;
}

export function matchesPhoneSearch(phone: string, query: string): boolean {
  const q = query.trim();
  if (!q) return false;
  if (phone.includes(q)) return true;
  const queryDigits = q.replace(/\D/g, '');
  if (!queryDigits) return false;
  return extractPhoneDigits(phone).includes(queryDigits);
}
