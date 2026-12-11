import { describe, expect, it } from 'vitest';
import { normalizeWord } from './pattern';

describe('제보 단어 정리', () => {
  it('앞뒤 공백, 길이', () => {
    expect(normalizeWord('  씹  ')).toBe('씹');
    expect(normalizeWord('')).toBeNull();
    expect(normalizeWord('가'.repeat(21))).toBeNull();
    expect(normalizeWord(3)).toBeNull();
  });
});
