export function normalizePhoneNumber(phone: string): string {
  // حذف فاصله‌ها و علامت +
  let clean = phone.trim().replace(/\s+/g, '').replace(/^\+/, '');
  
  if (clean.startsWith('0098')) {
    clean = '0' + clean.substring(4);
  } else if (clean.startsWith('98')) {
    clean = '0' + clean.substring(2);
  } else if (!clean.startsWith('0') && clean.length === 10) {
    clean = '0' + clean;
  }
  
  return clean;
}
