/** 제보 단어 정리: 앞뒤 공백 제거, 1~20자 */
export const REPORT_MAX = 20;
export function normalizeWord(w: unknown): string | null {
  if (typeof w !== 'string') return null;
  const t = w.replace(/\s+/g, ' ').trim();
  if (!t || t.length > REPORT_MAX) return null;
  return t;
}
