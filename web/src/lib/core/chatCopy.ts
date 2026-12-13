import type { Msg } from './types';

/*
  대화창을 통째로 복사(⌘A → ⌘C)한 글 다루기.
  - 화면 글자(안내 배너, 면책 문구, 버튼 이름)를 지운다.
  - 역할 표시가 없으면 문단 모양과 말투로 학생/AI를 추정해 나눈다.

  실제 Claude 웹 복사본에서 본 모양(fixtures/claude-web-copy.txt):
  - 학생 메시지: 빈 줄로 둘러싸인 한 줄 문단, 반말·질문("뭐야", "이냐", "뭔대", "은?", "이해안댐")
  - AI 답변: 여러 문단, 존댓말("~요", "~니다"), "핵심 포인트:"처럼 콜론으로 끝나는 줄, 코드 위 "java" 줄
*/

/** 줄 전체가 이것과 맞으면 지운다 */
const JUNK_LINE: RegExp[] = [
  /^Claude는 AI이므로 실수를 할 수 있습니다/,
  /^Claude can make mistakes/i,
  /^ChatGPT(는|가)? .*실수를 할 수 있습니다/,
  /^ChatGPT can make mistakes/i,
  /^Gemini(는|가)? .*(실수|부정확)/,
  /개인정보 보호 설정을 (잠시 )?검토해 보세요/,
  /^(설정 검토하기|복사|코드 복사|편집|다시 시도|재시도|공유|좋아요|싫어요|Copy|Copy code|Edit|Retry|Share)$/i,
  /^web$/i, // Claude 답변의 출처 표시가 글자로 복사된 것
  /^(Claude|ChatGPT|Gemini)?의? ?응답이 중단되었습니다\.?$/, // 답변을 멈췄을 때 남는 안내
  /^(Claude's )?response (was )?(interrupted|stopped)\.?$/i,
];

/** 지운 화면 글자에서 어느 서비스 화면인지 알아낸다 */
function serviceOf(line: string): string {
  if (/Claude/i.test(line)) return 'Claude';
  if (/ChatGPT/i.test(line)) return 'ChatGPT';
  if (/Gemini/i.test(line)) return 'Gemini';
  return '';
}

export function stripJunk(text: string): { text: string; removed: number; service: string } {
  let removed = 0, service = '';
  const lines = text.split('\n').filter((l) => {
    const t = l.trim();
    if (t && JUNK_LINE.some((re) => re.test(t))) { removed++; service = service || serviceOf(t); return false; }
    return true;
  });
  return { text: lines.join('\n'), removed, service };
}

const POLITE_END = /(요|니다|세요|죠|까요|에요|예요|해요|돼요|어요|아요)$/;
const USER_END = /(야|냐|냐고|대|데|래|줘|봐|노|댐|됨|임|음|함|어|아|해|라|듯|거|지|나|니|까|ㅋ+|ㅠ+|ㅜ+|ㄴ|\?)[\s.!?~…]*$/;
/** 학생 질문에 자주 나오는 말 */
const ASK = /(뭐야|뭐냐|뭔대|뭔데|뭔말|왜|어떻게|알려줘|해줘|설명해|모르겠|이해\s?안|무슨)/;
/** AI는 욕을 하지 않는다: 욕·부름말이 있으면 학생 말일 가능성이 높다 */
const CURSE = /(시발|씨발|ㅅㅂ|ㅆㅂ|존나|ㅈㄴ|병신|ㅂㅅ|지랄|새끼|세끼야|쌔끼|섀끼|미친놈|닥쳐|꺼져|야이\s|tlqkf|fuck)/i;

/** 한 줄(또는 문단)이 학생 메시지처럼 보이는 정도. 2 이상이면 학생 쪽 */
export function userScore(block: string): number {
  const t = block.trim();
  if (!t) return -9;
  if (t.includes('\n')) return -3; // 학생 메시지는 한 줄로 복사된다
  // 끝의 웃음·기호를 떼고 존댓말인지 본다 ("~싶죠 ㅋㅋ"는 AI)
  const core = t.replace(/[\sㅋㅎㅠㅜ!~.…)"'”]+$/u, '');
  let s = 0;
  if (USER_END.test(t)) s += 2;
  if (t.length <= 12) s += 1;
  if (ASK.test(t)) s += 1;
  if (CURSE.test(t)) s += 2;
  if (POLITE_END.test(core)) s -= 4;
  if (/[:：]$/.test(t)) s -= 3; // "핵심 포인트:"
  if (/^["“].*["”]$/.test(t)) s -= 3; // 따옴표로 감싼 소제목
  if (/^\S{1,30}\s*=\s/.test(t) && t.length < 60) s -= 2; // "참조변수 = …" 정의
  if (/다$/.test(core)) s -= 1; // 평서문
  return s;
}

/**
 * 역할 표시 없는 복사본을 학생/AI 메시지로 나눈다.
 * - 첫 문단은 학생 질문, 학생 말 다음 문단은 AI 답변으로 본다.
 * - AI 답변 뒤에 빈 줄 없이 붙은 학생 질문(문단의 마지막 줄)도 떼어 낸다. 잘못 떼지 않게 기준을 더 높게 둔다.
 */
export function splitPlainChat(text: string): Msg[] {
  const blocks = text.split(/\n[ \t]*\n/).map((b) => b.replace(/^\n+|\n+$/g, '')).filter((b) => b.trim());
  const msgs: Msg[] = [];
  const user = (t: string): Msg => ({ role: 'user', label: '(추정) 학생', text: t.trim(), excluded: false });
  const ai = (t: string): Msg => ({ role: 'ai', label: '(추정) AI', text: t.trim(), excluded: false });
  blocks.forEach((raw, bi) => {
    let b = raw, tail: string | null = null;
    const lines = raw.split('\n');
    if (lines.length > 1 && bi < blocks.length - 1 && userScore(lines[lines.length - 1]) >= 3) {
      tail = lines[lines.length - 1];
      b = lines.slice(0, -1).join('\n');
    }
    const cur = msgs[msgs.length - 1];
    if (!cur) msgs.push(user(b));
    else if (cur.role === 'user') msgs.push(ai(b));
    else if (userScore(b) >= 2) msgs.push(user(b));
    else cur.text += '\n\n' + b.trim();
    if (tail) msgs.push(user(tail));
  });
  return msgs;
}
