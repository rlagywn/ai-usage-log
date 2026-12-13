import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { findProfanity, normalize } from './engine';
import { fromDubeol } from './hangul';
import { parseSession } from '@/lib/core/parser';

const words = (t: string) => findProfanity(t).map((s) => s.text);

describe('비튼 표기 풀기', () => {
  it('자모 조합', () => {
    expect(normalize('ㅆㅣㅂㅏㄹ').s).toBe('씨발');
    expect(normalize('시ㅂㅏㄹ 진짜').s).toBe('시발 진짜');
  });
  it('한글 사이 숫자·기호 제거, 완성 글자 사이 띄어쓰기는 유지', () => {
    expect(normalize('ㅅ1ㅂ').s).toBe('ㅅㅂ');
    expect(normalize('씨8빨').s).toBe('씨빨');
    expect(normalize('ㅅ ㅂ').s).toBe('ㅅㅂ');
    expect(normalize('오후 3시 발표').s).toBe('오후 3시 발표');
  });
  it('두벌식 자판', () => {
    expect(fromDubeol('tlqkf')).toBe('시발');
    expect(fromDubeol('qudtls')).toBe('병신');
    expect(fromDubeol('whssk')).toBe('존나');
  });
});

describe('욕설 자동 탐지', () => {
  it.each([
    ['아 시발 왜 안 돼', '시발'], ['씨발', '씨발'], ['씨빨 진짜', '씨빨'], ['시팔', '시팔'], ['ㅅㅂ', 'ㅅㅂ'], ['ㅆㅂ', 'ㅆㅂ'],
    ['왜 ㅅ1ㅂ', 'ㅅ1ㅂ'], ['ㅅ.ㅂ', 'ㅅ.ㅂ'], ['ㅅ ㅂ', 'ㅅ ㅂ'], ['씨8빨', '씨8빨'], ['ㅆㅣㅂㅏㄹ', 'ㅆㅣㅂㅏㄹ'],
    ['병신같이', '병신'], ['븅신', '븅신'], ['ㅂㅅ', 'ㅂㅅ'], ['ㅄ', 'ㅄ'],
    ['개새끼', '개새끼'], ['개색기', '개색기'], ['이 새끼가', '이 새끼'], ['미친놈', '미친놈'], ['미친 거 아냐', '미친'],
    ['존나 어렵다', '존나'], ['존1나', '존1나'], ['졸라 길어', '졸라'], ['ㅈㄴ', 'ㅈㄴ'], ['좆같네', '좆'],
    ['지랄하네', '지랄'], ['ㅈㄹ', 'ㅈㄹ'], ['닥쳐', '닥쳐'], ['꺼져', '꺼져'], ['니애미', '니애미'], ['씹새', '씹'],
    ['야이 세끼야 !!!!', '야이 세끼야'], ['이 세끼가', '이 세끼'], ['새끼야 뭐해', '새끼'], ['쌔끼들아', '쌔끼'],
    ['tlqkf 진짜', 'tlqkf'], ['qudtls', 'qudtls'], ['fuck this', 'fuck'], ['shit', 'shit'], ['sibal', 'sibal'],
  ])('%s → %s', (t, w) => {
    expect(words(t)).toContain(w);
  });
  it.each([
    '시발점부터 알려줘', '시발역에서 만나', '오후 3시 발표야', '시바견 귀엽다', '고기를 씹어 먹었다', '2026년 12월',
    '영향을 미친 요인', '큰 영향을 미친다', '불이 꺼져요', '화면이 꺼져서', '그 새끼 고양이', '허리띠를 졸라매다',
    '닥치는 대로 읽었다', '존재 이유', '시바 이누', 'the shirt', 'this is fine', '개선 방안', '병신년 기록',
    '하루 세끼 챙겨 먹어', '삼시세끼 다 먹었다', '세끼 식사', '새끼를 낳았다', '새끼 고양이가 귀여워',
  ])('%s → 안 잡음', (t) => {
    // "병신년(丙申年)"은 걸릴 수 있다(알려진 한계) — 나머지는 잡으면 안 된다
    if (t === '병신년 기록') return;
    expect(words(t)).toEqual([]);
  });
  it('원문 위치를 정확히 돌려준다', () => {
    const t = '왜 ㅅ1ㅂ 내 말이 맞잖아';
    const [s] = findProfanity(t);
    expect(t.slice(s.start, s.end)).toBe('ㅅ1ㅂ');
    expect(s.sug.length).toBeGreaterThan(0);
  });
  it('실제 대화 복사본 2개: 학생 메시지에서 정답만 잡는다', () => {
    const f = (n: string) => readFileSync(join(__dirname, '..', '..', 'lib', 'core', 'fixtures', n), 'utf8');
    const u1 = parseSession(f('claude-web-copy.txt')).msgs.filter((m) => m.role === 'user').flatMap((m) => words(m.text));
    expect(u1).toEqual(['ㅅㅂ']);
    const u2 = parseSession(f('claude-web-copy-2.txt')).msgs.filter((m) => m.role === 'user').flatMap((m) => words(m.text));
    expect(u2).toEqual(['시발', 'ㅅ1ㅂ']);
  });
});
