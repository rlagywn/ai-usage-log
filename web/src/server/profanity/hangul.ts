/* 한글 자모 조합과 두벌식 자판 변환. 욕설 엔진이 비튼 표기를 풀 때 쓴다. */

const CHO = ['ㄱ', 'ㄲ', 'ㄴ', 'ㄷ', 'ㄸ', 'ㄹ', 'ㅁ', 'ㅂ', 'ㅃ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅉ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'];
const JUNG = ['ㅏ', 'ㅐ', 'ㅑ', 'ㅒ', 'ㅓ', 'ㅔ', 'ㅕ', 'ㅖ', 'ㅗ', 'ㅘ', 'ㅙ', 'ㅚ', 'ㅛ', 'ㅜ', 'ㅝ', 'ㅞ', 'ㅟ', 'ㅠ', 'ㅡ', 'ㅢ', 'ㅣ'];
const JONG = ['', 'ㄱ', 'ㄲ', 'ㄳ', 'ㄴ', 'ㄵ', 'ㄶ', 'ㄷ', 'ㄹ', 'ㄺ', 'ㄻ', 'ㄼ', 'ㄽ', 'ㄾ', 'ㄿ', 'ㅀ', 'ㅁ', 'ㅂ', 'ㅄ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'];
const VOWEL_PAIR: Record<string, string> = { 'ㅗㅏ': 'ㅘ', 'ㅗㅐ': 'ㅙ', 'ㅗㅣ': 'ㅚ', 'ㅜㅓ': 'ㅝ', 'ㅜㅔ': 'ㅞ', 'ㅜㅣ': 'ㅟ', 'ㅡㅣ': 'ㅢ' };
const FINAL_PAIR: Record<string, string> = { 'ㄱㅅ': 'ㄳ', 'ㄴㅈ': 'ㄵ', 'ㄴㅎ': 'ㄶ', 'ㄹㄱ': 'ㄺ', 'ㄹㅁ': 'ㄻ', 'ㄹㅂ': 'ㄼ', 'ㄹㅅ': 'ㄽ', 'ㄹㅌ': 'ㄾ', 'ㄹㅍ': 'ㄿ', 'ㄹㅎ': 'ㅀ', 'ㅂㅅ': 'ㅄ' };

export const isJamo = (c: string) => /[ㄱ-ㅣ]/.test(c);
export const isSyllable = (c: string) => /[가-힣]/.test(c);
export const isHangul = (c: string) => isJamo(c) || isSyllable(c);
const isCho = (c: string) => CHO.includes(c);
const isJung = (c: string) => JUNG.includes(c);

/**
 * 자모 묶음을 글자로 조합한다. 예: ㅆㅣㅂㅏㄹ → 씨발.
 * 입력은 [글자, 원문 시작, 원문 끝] 배열. 조합한 글자는 앞 자모의 시작 ~ 뒤 자모의 끝을 가리킨다.
 * 모음이 없는 자음(ㅅㅂ 같은 줄임말)은 그대로 둔다.
 */
export function composeJamo(units: { ch: string; s: number; e: number }[]) {
  const out: { ch: string; s: number; e: number }[] = [];
  let i = 0;
  while (i < units.length) {
    const a = units[i];
    if (!isCho(a.ch) || i + 1 >= units.length || !isJung(units[i + 1].ch)) { out.push(a); i++; continue; }
    let v = units[i + 1].ch, j = i + 2;
    if (j < units.length && VOWEL_PAIR[v + units[j].ch]) { v = VOWEL_PAIR[v + units[j].ch]; j++; }
    let f = '';
    // 받침: 다음 자음 뒤에 모음이 오면 받침이 아니라 다음 글자의 첫소리
    if (j < units.length && JONG.includes(units[j].ch) && !(j + 1 < units.length && isJung(units[j + 1].ch))) {
      f = units[j].ch; j++;
      if (j < units.length && FINAL_PAIR[f + units[j].ch] && !(j + 1 < units.length && isJung(units[j + 1].ch))) { f = FINAL_PAIR[f + units[j].ch]; j++; }
    }
    const code = 0xac00 + (CHO.indexOf(a.ch) * 21 + JUNG.indexOf(v)) * 28 + JONG.indexOf(f);
    out.push({ ch: String.fromCharCode(code), s: a.s, e: units[j - 1].e });
    i = j;
  }
  return out;
}

/** 두벌식 자판: 한글을 영문 상태로 친 글자(tlqkf → 시발)를 되돌린다 */
const DUBEOL: Record<string, string> = {
  q: 'ㅂ', w: 'ㅈ', e: 'ㄷ', r: 'ㄱ', t: 'ㅅ', y: 'ㅛ', u: 'ㅕ', i: 'ㅑ', o: 'ㅐ', p: 'ㅔ',
  a: 'ㅁ', s: 'ㄴ', d: 'ㅇ', f: 'ㄹ', g: 'ㅎ', h: 'ㅗ', j: 'ㅓ', k: 'ㅏ', l: 'ㅣ',
  z: 'ㅋ', x: 'ㅌ', c: 'ㅊ', v: 'ㅍ', b: 'ㅠ', n: 'ㅜ', m: 'ㅡ',
  Q: 'ㅃ', W: 'ㅉ', E: 'ㄸ', R: 'ㄲ', T: 'ㅆ', O: 'ㅒ', P: 'ㅖ',
};
export function fromDubeol(latin: string): string {
  const units = Array.from(latin).map((c, k) => ({ ch: DUBEOL[c] ?? DUBEOL[c.toLowerCase()] ?? c, s: k, e: k + 1 }));
  return composeJamo(units).map((u) => u.ch).join('');
}
