/*
  욕설 탐지 엔진(서버). 학생 메시지 글을 받아 욕설 위치를 돌려준다. 글은 저장하지 않는다.
  1) 비튼 표기 풀기: 한글 사이에 끼운 숫자·기호(ㅅ1ㅂ, 씨8빨), 자모 사이 띄어쓰기(ㅅ ㅂ), 풀어 쓴 자모(ㅆㅣㅂㅏㄹ)
  2) 푼 글에서 욕설 목록(lexicon)을 찾고, 원문 위치로 되돌린다
  3) 영문 자판으로 친 한글(tlqkf → 시발)도 찾는다
*/
import { composeJamo, fromDubeol, isHangul, isJamo, isSyllable } from './hangul';
import { LEXICON } from './lexicon';

export interface Span { start: number; end: number; text: string; group: string; label: string; sug: string[] }

const NOISE = /[\d._\-*~^!@#$%&+=|/\\'"`,:;?()[\]{}<>]/;
const COMPILED = LEXICON.map((g) => ({ g, res: g.words.map((w) => new RegExp(w, 'gu')) }));

/** 비튼 표기를 푼 글과, 푼 글의 각 글자가 원문 어디에서 왔는지 */
export function normalize(text: string): { s: string; map: { s: number; e: number }[] } {
  const units: { ch: string; s: number; e: number }[] = [];
  for (let i = 0; i < text.length; i++) units.push({ ch: text[i], s: i, e: i + 1 });
  // 1) 한글 사이에 낀 숫자·기호 덩어리(3자까지)는 지운다: ㅅ1ㅂ, 씨8빨, 존.나
  //    띄어쓰기는 자모 사이일 때만 지운다: ㅅ ㅂ (완성 글자 사이 띄어쓰기는 둔다: "3시 발표")
  const isGap = (c: string) => NOISE.test(c) || c === ' ';
  const kept: typeof units = [];
  for (let i = 0; i < units.length; i++) {
    if (!isGap(units[i].ch)) { kept.push(units[i]); continue; }
    let r = i;
    while (r < units.length && isGap(units[r].ch)) r++;
    const run = units.slice(i, r).map((u) => u.ch).join('');
    const left = kept.length ? kept[kept.length - 1].ch : '', right = r < units.length ? units[r].ch : '';
    const short = run.length <= 3;
    const noSpace = !run.includes(' ');
    if (short && isHangul(left) && isHangul(right) && (noSpace || (isJamo(left) && isJamo(right)))) { i = r - 1; continue; }
    for (let k = i; k < r; k++) kept.push(units[k]);
    i = r - 1;
  }
  // 2) 풀어 쓴 자모를 글자로
  const composed = composeJamo(kept);
  return { s: composed.map((u) => u.ch.toLowerCase()).join(''), map: composed.map(({ s, e }) => ({ s, e })) };
}

function overlaps(a: { start: number; end: number }, b: { start: number; end: number }) {
  return a.start < b.end && b.start < a.end;
}

export function findProfanity(text: string): Span[] {
  const { s, map } = normalize(text);
  const found: Span[] = [];
  for (const { g, res } of COMPILED) {
    for (const re of res) {
      re.lastIndex = 0;
      let m: RegExpExecArray | null;
      while ((m = re.exec(s))) {
        if (!m[0]) { re.lastIndex++; continue; }
        const a = map[m.index], z = map[m.index + m[0].length - 1];
        const start = a.s, end = z.e;
        found.push({ start, end, text: text.slice(start, end), group: g.id, label: g.label, sug: g.sug });
      }
    }
  }
  // 영문 자판으로 친 한글: 영문 덩어리를 한글로 바꿔 보고, 욕설이면 그 덩어리 전체를 잡는다
  const latin = /[A-Za-z]{3,}/g;
  let t: RegExpExecArray | null;
  while ((t = latin.exec(text))) {
    const ko = fromDubeol(t[0]);
    if (!Array.from(ko).every(isSyllable)) continue;
    for (const { g, res } of COMPILED) {
      if (g.id === 'english') continue;
      if (res.some((re) => { re.lastIndex = 0; return re.test(ko); })) {
        found.push({ start: t.index, end: t.index + t[0].length, text: t[0], group: g.id, label: g.label, sug: g.sug });
        break;
      }
    }
  }
  // 겹치면 앞에서 시작하고 더 긴 것을 남긴다
  found.sort((a, b) => a.start - b.start || b.end - a.end);
  const out: Span[] = [];
  for (const f of found) if (!out.some((o) => overlaps(o, f))) out.push(f);
  return out;
}
