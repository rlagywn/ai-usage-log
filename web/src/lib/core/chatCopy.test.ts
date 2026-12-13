import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseSession } from './parser';
import { detect } from './detect';
import { stripJunk, userScore } from './chatCopy';

/* 실제 Claude 웹 대화창을 ⌘A → ⌘C로 복사한 글(사용자 제공) */
const REAL = readFileSync(join(__dirname, 'fixtures', 'claude-web-copy.txt'), 'utf8');

/** 사람이 직접 확인한 정답: 학생 메시지 8개(순서대로)와 각 AI 답변의 첫 줄 */
const USER_TURNS = [
  /^class Tv \{.*이거 실행 결과가 뭐야$/,
  /^기본값이 왜 0이냐\?$/,
  /^객체는 참조변수를 통해서만 다룰 수 있으며.*이게 ㄴ뭔말이냐$/,
  /^참조변수가 뭔대$/,
  /^Tv t1 = new Tv\(\);.*여기서 참조변수가 뭐냐고$/,
  /^객체는 참조변수를 통해서만 다룰 수 있으며.*당연한 말이엿노$/,
  /^static 은\?$/,
  /^이해안댐$/,
];
const AI_FIRST_LINES = [
  '실행 결과는 다음과 같아요:',
  'Java에서 인스턴스 변수(멤버변수) 는 객체 생성 시 JVM이 자동으로 기본값을 할당하기 때문이에요.',
  '쉽게 풀어서 설명할게요.',
  '참조변수 = 객체의 주소를 저장하는 변수',
  't1 이 참조변수예요.',
  'ㅋㅋㅋㅋ 맞아요 사실 그냥 당연한 말이에요.',
  'static = 객체 생성 없이 사용할 수 있는 것',
  '예시로 설명할게요.',
];

describe('대화창 통째 복사본 (실제 Claude)', () => {
  const p = parseSession(REAL);

  it('역할 표시가 없어 추정으로 나눴다고 알린다', () => {
    expect(p.found).toBe(0);
    expect(p.guessed).toBe(true);
  });

  it('학생 8 / AI 8, 학생·AI가 번갈아 나온다', () => {
    expect(p.msgs.map((m) => m.role)).toEqual(Array.from({ length: 16 }, (_, i) => (i % 2 ? 'ai' : 'user')));
  });

  it('학생 메시지가 정답과 같다', () => {
    const users = p.msgs.filter((m) => m.role === 'user').map((m) => m.text);
    users.forEach((t, i) => expect(t).toMatch(USER_TURNS[i]));
  });

  it('AI 답변의 시작이 정답과 같다', () => {
    const ais = p.msgs.filter((m) => m.role === 'ai').map((m) => m.text.split('\n')[0]);
    expect(ais).toEqual(AI_FIRST_LINES);
  });

  it('AI 답변 안의 소제목·코드·표가 끊기지 않는다', () => {
    const ai1 = p.msgs[1].text;
    expect(ai1).toContain('핵심 포인트:');
    expect(ai1).toContain('완전히 별개예요.');
    const ai2 = p.msgs[3].text;
    expect(ai2).toContain('boolean    false');
    expect(ai2).toContain('지역변수는 직접 초기화해야 한다는 차이가 있어요.');
    const last = p.msgs[15].text;
    expect(last).toContain('static 없을 때');
    expect(last).toContain('static 있을 때');
    expect(last.trim().endsWith('static을 붙이는 거예요.')).toBe(true);
  });

  it('화면 글자(안내 배너·면책 문구)를 지운다', () => {
    const all = p.msgs.map((m) => m.text).join('\n');
    expect(all).not.toContain('Claude는 AI이므로 실수를 할 수 있습니다');
    expect(all).not.toContain('설정 검토하기');
    expect(p.junk).toBe(2);
    expect(p.meta.service).toBe('Claude');
  });

  it('학생 메시지의 욕설을 찾는다', () => {
    const c = detect(p.msgs, [], { profanity: true, studentId: true });
    expect(c.map((x) => x.text)).toContain('ㅅㅂ');
    expect(c.every((x) => p.msgs[x.msg].role === 'user')).toBe(true);
  });
});

describe('말투 점수', () => {
  it.each([
    ['기본값이 왜 0이냐?', true], ['참조변수가 뭔대', true], ['이해안댐', true], ['static 은?', true],
    ['이거 좀 정리해줘', true], ['그럼 다시 설명해봐', true],
    ['내 번호는 010-1234-5678 이고 학번은 20231234야. 존나 급해', true], ['확실하지 않음', true], ['그냥 이렇게 하면 될 듯', true],
    ['그럼 플라톤은 어떻게 생각했나요?', true], ['이 부분 다시 설명해 주실 수 있나요?', true],
    ['핵심 포인트:', false], ['예시로 설명할게요.', false], ['"참조변수의 타입은 객체의 타입과 일치해야 한다"', false],
    ['static 없을 때', false], ['그럼 플라톤 쪽도 정리해 주세요.', false], ['갤럭시 버즈를 찾는 방법을 정리해 드릴게요.', false], ['연락처가 필요하면 알려 주세요.', false], ['기본형 변수 - 값 자체를 저장', false], ['단, 지역변수는 기본값이 없어요.', false],
  ])('%s → 학생? %s', (t, want) => {
    expect(userScore(t) >= 2).toBe(want);
  });
});

describe('다른 복사 모양', () => {
  it('ChatGPT 통째 복사(나의 말: / ChatGPT의 말:)', () => {
    const p = parseSession('나의 말:\n퀵정렬 설명해줘\nChatGPT의 말:\n퀵정렬은 분할 정복 알고리즘입니다.\n\n피벗을 고릅니다.\n나의 말:\n고마워\nChatGPT의 말:\n천만에요.');
    expect(p.guessed).toBeFalsy();
    expect(p.msgs.map((m) => [m.role, m.text.split('\n')[0]])).toEqual([
      ['user', '퀵정렬 설명해줘'], ['ai', '퀵정렬은 분할 정복 알고리즘입니다.'], ['user', '고마워'], ['ai', '천만에요.'],
    ]);
  });
  it('역할 표시가 있는 .md는 추정하지 않는다', () => {
    expect(parseSession('## User\n안녕\n## Assistant\n네').guessed).toBeFalsy();
  });
  it('한 문단뿐이면 추정하지 않는다', () => {
    const p = parseSession('그냥 메모 한 줄');
    expect(p.guessed).toBeFalsy();
    expect(p.msgs.length).toBe(1);
  });
  it('버튼 글자 줄만 지우고 본문 속 단어는 남긴다', () => {
    const r = stripJunk('파일을 복사해 주세요\n복사\n다시 시도');
    expect(r.text).toBe('파일을 복사해 주세요');
    expect(r.removed).toBe(2);
  });
});

/* 두 번째 실제 복사본: 출처 표시("web") 줄, 숫자를 끼운 욕설("ㅅ1ㅂ"), "~잖아"로 끝나는 질문 */
const REAL2 = readFileSync(join(__dirname, 'fixtures', 'claude-web-copy-2.txt'), 'utf8');
describe('대화창 통째 복사본 2 (실제 Claude, CSR/SSR)', () => {
  const p = parseSession(REAL2);
  it('학생 4 / AI 4, 번갈아 나온다', () => {
    expect(p.msgs.map((m) => m.role)).toEqual(['user', 'ai', 'user', 'ai', 'user', 'ai', 'user', 'ai']);
  });
  it('학생 메시지가 정답과 같다', () => {
    expect(p.msgs.filter((m) => m.role === 'user').map((m) => m.text)).toEqual([
      'csr, ssr의 차이점에 대해서 알려줘',
      '아 그럼 csr이 초기 렌더링이 더 빠르겠네??',
      '왜 시발 초기 렌더링이 csr이 더빠른거아니야??',
      '왜 ㅅ1ㅂ 내 말이 맞잖아',
    ]);
  });
  it('AI 답변이 끝까지 이어지고, 출처 표시 줄은 빠진다', () => {
    expect(p.msgs[1].text).toContain('Next.js: 한 프로젝트에서');
    expect(p.msgs[7].text.trim().endsWith('눈으로 비교할 수 있습니다.')).toBe(true);
    expect(p.msgs.some((m) => /^web$/m.test(m.text))).toBe(false);
  });
  it('숫자를 끼운 욕설까지 학생 메시지에서 찾는다', () => {
    const c = detect(p.msgs, [], { profanity: true, studentId: true });
    expect(c.map((x) => x.text)).toEqual(['시발', 'ㅅ1ㅂ']);
  });
});

describe('욕설 변형', () => {
  const find = (t: string) => detect([{ role: 'user', label: '', text: t, excluded: false }], [], { profanity: true, studentId: false }).map((c) => c.text);
  it.each(['ㅅ1ㅂ', 'ㅆㅂ', 'ㅅ.ㅂ', 'ㅅ ㅂ', '시1발', '씨8빨', '존1나', 'ㅈ.ㄴ', '존나게'])('%s → 잡음', (w) => {
    expect(find('아 ' + w + ' 어렵네')).toEqual([w]);
  });
  it.each(['시발점부터 알려줘', '시발역에서 만나', '오후 3시 발표야', '존재 이유', '나 시 발표 준비해'])('%s → 안 잡음', (t) => {
    expect(find(t)).toEqual([]);
  });
});

/* AI 답변 사이에 끼어든 짧은 학생 말(욕설 포함)과 "응답 중단" 안내 */
describe('답변 중간에 끼어든 학생 말', () => {
  const text = [
    '라온시큐어 팔아줘',
    '',
    '모니터링이 멈춰 있어서, 지금은 자동으로 팔리지 않습니다. 다시 지켜보며 매매하길 원하시면 "계속"이라고 보내주세요.',
    '',
    '야이 세끼야 !!!!',
    '',
    '단타분 라온시큐어를 지금 바로 팔겠습니다.',
    '',
    'Claude의 응답이 중단되었습니다.',
  ].join('\n');
  const p = parseSession(text);
  it('"야이 세끼야 !!!!"를 학생 말로 나눈다', () => {
    expect(p.msgs.map((m) => [m.role, m.text])).toEqual([
      ['user', '라온시큐어 팔아줘'],
      ['ai', '모니터링이 멈춰 있어서, 지금은 자동으로 팔리지 않습니다. 다시 지켜보며 매매하길 원하시면 "계속"이라고 보내주세요.'],
      ['user', '야이 세끼야 !!!!'],
      ['ai', '단타분 라온시큐어를 지금 바로 팔겠습니다.'],
    ]);
  });
  it('"응답이 중단되었습니다" 안내 줄은 지운다', () => {
    expect(p.msgs.some((m) => /응답이 중단/.test(m.text))).toBe(false);
  });
});

/* 욕설 없는 시연용 대화(포트폴리오 사진용) */
describe('시연용 대화 (3 + 4)', () => {
  const p = parseSession(readFileSync(join(__dirname, 'fixtures', 'clean-demo.txt'), 'utf8'));
  it('학생 3 / AI 3', () => {
    expect(p.msgs.map((m) => m.role)).toEqual(['user', 'ai', 'user', 'ai', 'user', 'ai']);
    expect(p.msgs.filter((m) => m.role === 'user').map((m) => m.text)).toEqual(['3 + 4가 뭐야?', '7아닌것같은데?', '왜 7인지 좀 더 자세하게 설명해줘.']);
    expect(p.msgs[5].text.trim().endsWith('근거: 페아노 공리계 (위키백과)')).toBe(true);
  });
});
