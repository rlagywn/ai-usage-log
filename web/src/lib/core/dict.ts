import type { DictEntry, Mode } from './types';

/** 순화어로 쓸 수 없는 말 */
export const BANNED = ['존나', 'ㅅㅂ', '시발', '씨발', 'ㅈㄴ'];

/**
 * 앱에 들어 있는 기본 욕설 규칙. 서버 탐지(/api/detect)를 못 쓸 때만 쓴다(서버 엔진이 더 넓게 찾는다).
 * - 사이에 숫자·기호를 끼운 변형(ㅅ1ㅂ, ㅅ.ㅂ, 시1발, 씨8빨, 존1나, ㅈ.ㄴ)도 잡는다.
 * - 완성 글자 사이 공백은 허용하지 않는다("오후 3시 발표"를 욕설로 잡지 않게). 자음끼리는 공백도 허용("ㅅ ㅂ").
 * - "시발점", "시발역"은 제외한다.
 */
export const BUILTIN_PROFANITY: { label: string; re: RegExp; sug: string[] }[] = [
  { label: '존나 계열', re: /존[\d._\-*~^]{0,3}나(?:게)?|ㅈ[\s\d._\-*~^]{0,3}ㄴ/g, sug: ['너무', '정말', '매우'] },
  { label: '시발 계열', re: /[ㅅㅆ][\s\d._\-*~^]{0,3}[ㅂㅃ]|[시씨쒸][\d._\-*~^]{0,3}[발빨벌뻘](?![점역])/g, sug: ['아 진짜', '제발', '좀'] },
];

/** 욕설은 그대로·순화·삭제만 고른다(가림은 개인정보에만 쓴다) */
const PROFANITY_ALLOW: Mode[] = ['keep', 'soften', 'delete'];

export function profanityEntry(re: RegExp, sug: string[]): DictEntry {
  return { grp: 'profanity', cat: '욕설', re, sug, allow: PROFANITY_ALLOW };
}

/**
 * 개인정보 패턴. 안전을 위해 서버에서 바꿀 수 없게 코드에 둔다.
 * - 전화·이메일·주민번호 형식은 항상 자동으로 가린다.
 * - 학번 추정(8~10자리 숫자)은 확신이 낮아 학생이 고른다.
 */
export const PII: DictEntry[] = [
  { grp: 'phone', cat: '개인정보(전화)', re: /01[016789][-\s]?\d{3,4}[-\s]?\d{4}/g, sug: [], allow: ['mask'], auto: true },
  { grp: 'email', cat: '개인정보(이메일)', re: /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, sug: [], allow: ['mask'], auto: true },
  { grp: 'rrn', cat: '개인정보(주민번호 형식)', re: /\d{6}-?[1-4]\d{6}/g, sug: [], allow: ['mask'], auto: true },
  { grp: 'studentId', cat: '개인정보(학번 추정)', re: /\b\d{8,10}\b/g, sug: [], allow: ['keep', 'mask', 'delete'] },
];

/** 기본 사전(서버 없이 쓰는 것) */
export const DICT: DictEntry[] = [...BUILTIN_PROFANITY.map((e) => profanityEntry(e.re, e.sug)), ...PII];

export const MODE_LABEL: Record<Mode, string> = { keep: '그대로', mask: '가림', soften: '순화', delete: '삭제' };

export function hasBanned(v: string): boolean {
  return BANNED.some((b) => v.indexOf(b) >= 0);
}
