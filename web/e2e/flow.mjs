// 실제 브라우저(시스템 Chrome)로 Next 앱의 주요 흐름을 확인한다.
// 먼저 `npm run build && npx next start -p 3100`을 띄운 뒤: node e2e/flow.mjs
import { chromium } from 'playwright-core';
import { deflateRawSync } from 'node:zlib';
import { readFileSync } from 'node:fs';

const URL_ = process.env.APP_URL || 'http://localhost:3100/';
const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('PASS', name); } else { fail++; console.log('FAIL', name, extra ?? ''); } };

function zip(name, data) {
  const n = Buffer.from(name), body = deflateRawSync(data);
  const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(8, 8);
  lh.writeUInt32LE(body.length, 18); lh.writeUInt32LE(data.length, 22); lh.writeUInt16LE(n.length, 26);
  const ch = Buffer.alloc(46); ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(8, 10);
  ch.writeUInt32LE(body.length, 20); ch.writeUInt32LE(data.length, 24); ch.writeUInt16LE(n.length, 28);
  const cd = Buffer.concat([ch, n]), off = 30 + n.length + body.length;
  const eo = Buffer.alloc(22); eo.writeUInt32LE(0x06054b50, 0); eo.writeUInt16LE(1, 8); eo.writeUInt16LE(1, 10); eo.writeUInt32LE(cd.length, 12); eo.writeUInt32LE(off, 16);
  return Buffer.concat([lh, n, body, cd, eo]);
}

const browser = await chromium.launch({ executablePath: CHROME });
const ctx = await browser.newContext({ acceptDownloads: true, permissions: ['clipboard-read', 'clipboard-write'] });
const page = await ctx.newPage();
const external = [];
page.on('request', (r) => { if (!r.url().startsWith(URL_) && !r.url().startsWith('data:') && !r.url().startsWith('blob:')) external.push(r.url()); });
const afterLoad = [];
await page.goto(URL_);
await page.waitForLoadState('networkidle');
page.on('request', (r) => afterLoad.push({ method: r.method(), url: r.url(), body: r.postData() || '' }));

// ---- 1단계 ----
ok('1단계: 단계 막대 숨김, 붙여넣기 칸 보임', (await page.locator('[aria-label="진행 단계"]').count()) === 0 && (await page.locator('#paste').isVisible()));
ok('빈 칸이면 정리 시작 막힘', await page.locator('#start').isDisabled());
// ---- 붙여넣기: 역할 표시 없는 복사본 ----
await page.fill('#paste', '이데아론 정리해줘 ㅅㅂ\n내 번호 010-1111-2222\n\n아리스토텔레스는 형상이 사물 안에 있다고 보았습니다.');
await page.waitForTimeout(100);
ok('글자수 표시', (await page.locator('section[aria-label="대화 입력"]').textContent()).includes('공백 포함'));
ok('실시간 탐지 수', (await page.locator('section[aria-label="대화 입력"]').textContent()).includes('욕설 후보 1') && (await page.locator('section[aria-label="대화 입력"]').textContent()).includes('개인정보 1'));
await page.locator('#start').click();
ok('붙여넣기 → 2단계, 자동으로 학생 1 / AI 1', (await page.locator('.filecard').textContent()).includes('학생 1') && (await page.locator('.filecard').textContent()).includes('AI 1'));
await page.getByRole('button', { name: '위와 합치기' }).click();
ok('위와 합치기 → AI 0', (await page.locator('.filecard').textContent()).includes('AI 0'));
await page.getByRole('button', { name: '빈 줄마다 나누기' }).click();
await page.getByRole('button', { name: 'AI 말로 바꾸기' }).nth(1).click();
ok('빈 줄마다 나누기 + 역할 바꾸기 → 학생 1 / AI 1', (await page.locator('.filecard').textContent()).includes('학생 1') && (await page.locator('.filecard').textContent()).includes('AI 1'));
await page.getByRole('button', { name: '다른 파일로 바꾸기' }).click();
ok('돌아오면 붙여넣은 글 유지', (await page.inputValue('#paste')).includes('이데아론'));
// ---- 실제 Claude 대화창 통째 복사본 ----
const real = readFileSync(new URL('../src/lib/core/fixtures/claude-web-copy.txt', import.meta.url), 'utf8');
await page.fill('#paste', real);
await page.waitForTimeout(200);
ok('붙여넣는 순간 학생 8 · AI 8 미리 보기', (await page.locator('section[aria-label="대화 입력"]').textContent()).includes('학생 8 · AI 8로 나눌게요'));
await page.locator('#start').click();
ok('실제 복사본 → 학생 8 / AI 8', (await page.locator('.filecard').textContent()).includes('학생 8') && (await page.locator('.filecard').textContent()).includes('AI 8'), await page.locator('.filecard').textContent());
ok('복사본으로 알아봤다는 안내', (await page.locator('main').textContent()).includes('대화창 복사본으로 알아봤어요'));
await page.getByRole('button', { name: '다른 파일로 바꾸기' }).click();
// ---- 실제 복사본 2: 숫자를 끼운 욕설(ㅅ1ㅂ) ----
await page.fill('#paste', readFileSync(new URL('../src/lib/core/fixtures/claude-web-copy-2.txt', import.meta.url), 'utf8'));
await page.waitForTimeout(200);
ok('복사본 2: 학생 4 · AI 4, 욕설 후보 2 미리 보기', (await page.locator('section[aria-label="대화 입력"]').textContent()).includes('학생 4 · AI 4로 나눌게요') && (await page.locator('section[aria-label="대화 입력"]').textContent()).includes('욕설 후보 2'));
await page.locator('#start').click();
ok('복사본 2: 찾은 항목에 시발·ㅅ1ㅂ', (await page.locator('#findings').textContent()).includes('ㅅ1ㅂ') && (await page.locator('#findings').textContent()).includes('시발'));
await page.getByRole('button', { name: '다른 파일로 바꾸기' }).click();
// ---- 존댓말 질문이 AI 답변에 섞인 경우 → 직접 떼기 ----
await page.fill('#paste', '이데아론 정리해줘\n\n아리스토텔레스는 형상이 사물 안에 있다고 보았습니다.\n\n그럼 플라톤 쪽도 정리해 주세요.\n\n플라톤은 이데아가 따로 있다고 보았습니다.');
await page.locator('#start').click();
ok('물음표 없는 존댓말 요청은 놓침(학생 1 / AI 1)', (await page.locator('.filecard').textContent()).includes('학생 1'));
await page.getByRole('button', { name: '학생 질문으로 떼기' }).first().click();
ok('학생 질문으로 떼기 → 학생 2 / AI 2', (await page.locator('.filecard').textContent()).includes('학생 2') && (await page.locator('.filecard').textContent()).includes('AI 2'), await page.locator('.filecard').textContent());
await page.getByRole('button', { name: '다른 파일로 바꾸기' }).click();
await page.getByRole('tab', { name: '파일로 올리기' }).click();
await page.setInputFiles('#file-input', { name: 'a.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF') });
ok('잘못된 형식 → 안내', (await page.locator('main [role=alert]').textContent()).includes('이 형식은 아직 읽지 못해요'));

// ---- 예시 → 2단계 ----
await page.getByRole('button', { name: '예시 대화로 해 보기 →' }).click();
ok('2단계: 학생 3 / AI 3', (await page.locator('.filecard').textContent()).includes('학생 3'));
ok('2단계: 단계 제목에 포커스', await page.evaluate(() => document.activeElement?.id === 'step-title'));
ok('2단계: 세션 정보 칸 없음, 찾은 항목 표시', (await page.locator('#f-service').count()) === 0 && (await page.locator('#findings').textContent()).includes('ㅅㅂ'));
await page.getByRole('button', { name: '정리하기', exact: true }).click();

// ---- 3단계 ----
ok('3단계: 확인 필요 3건', (await page.locator('#counts').textContent()).includes('확인 필요 3건'));
await page.locator('#to4').click();
ok('고르지 않고 넘어가면 경고창(남은 말 보여 줌)', (await page.getByRole('dialog').isVisible()) && (await page.getByRole('dialog').textContent()).includes('3개') && (await page.getByRole('dialog').textContent()).includes('존나'));
await page.getByRole('button', { name: '돌아가기' }).click();
ok('돌아가기 → 경고창 닫히고 3단계 그대로', !(await page.getByRole('dialog').isVisible()) && (await page.locator('#counts').count()) === 1);
ok('욕설 처리: 순화·삭제·그대로, 가림 없음', (await page.locator('#editor').getByRole('radio').count()) === 3 && (await page.locator('#editor').getByRole('radio', { name: /가림/ }).count()) === 0);
await page.locator('#editor').getByRole('radio', { name: /순화/ }).click();
await page.fill('#cu', '시발');
ok('순화어 금지어 경고', await page.locator('#cu-warn').isVisible());
await page.fill('#cu', '꽤');
ok('경고 사라짐', !(await page.locator('#cu-warn').isVisible()));
ok('직접 쓴 말이 대화에 바로 반영', (await page.locator('[data-body][data-msg="2"]').textContent()).includes('꽤'));
// 드래그 선택(학생 #1의 "이데아론")
await page.evaluate(() => {
  const body = document.querySelector('[data-body][data-msg="0"]');
  const t = body.querySelector('[data-s]').firstChild;
  const i = t.textContent.indexOf('이데아론');
  const r = document.createRange(); r.setStart(t, i); r.setEnd(t, i + 4);
  const s = window.getSelection(); s.removeAllRanges(); s.addRange(r);
  body.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
});
await page.waitForTimeout(50);
ok('드래그 선택이 선택한 글에 뜸', (await page.locator('#selbar').textContent()).includes('이데아론'));
await page.locator('#selbar').getByRole('button', { name: '가림' }).click();
ok('직접 가림 반영', (await page.locator('#clist').textContent()).includes('직접 선택'));
await page.getByRole('button', { name: '욕설: 추천 순화어로 모두 적용' }).click();
await page.getByRole('button', { name: '학번 추정: 모두 가림' }).click();
await page.locator('#to4').click();
ok('모두 처리했으면 경고 없이 4단계', (await page.locator('#btn-export').count()) === 1);

// ---- 4단계 ----
ok('4단계: AI 응답 이메일 남음 → 막힘', await page.locator('#btn-export').isDisabled());
await page.locator('#checks').getByRole('button', { name: '가림' }).click();
ok('남은 개인정보 가림 → 열림', !(await page.locator('#btn-export').isDisabled()));
ok('내보내기는 PDF만(형식 고르기·마크다운 없음)', (await page.locator('input[name="o-format"]').count()) === 0 && (await page.locator('#pv-md').count()) === 0);
const pv = await page.locator('#pv-pdf').textContent();
ok('결과에 원문 욕설·개인정보 없음', !['존나', 'ㅅㅂ', '20231234', '010-0000-0000', 'student@example.com', '이데아론'].some((w) => pv.includes(w)), pv);
const [pdfDl] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), page.locator('#btn-export').click()]);
const pdfBuf = readFileSync(await pdfDl.path());
ok('PDF 바로 내려받기(.pdf, 인쇄 창 없음)', pdfDl.suggestedFilename() === 'session-example-정리본.pdf' && pdfBuf.subarray(0, 5).toString() === '%PDF-' && pdfBuf.length > 10000, pdfDl.suggestedFilename() + ' ' + pdfBuf.length);
ok('PDF에 한글 글꼴이 들어감', pdfBuf.toString('latin1').includes('Pretendard'));
ok('저장 안내', (await page.locator('#done-note').textContent()).includes('내려받기를 시작했어요'));
ok('PDF 미리보기에 정리 내역 상자 없음', !pv.includes('정리 내역'));
ok('PDF 미리보기: 직접 쓴 말 유지', (await page.locator('#pv-pdf').textContent()).includes('{순화: 꽤}'));
await page.locator('#o-marks').click();
ok('고친 곳 표시 끄기 → 표시 없이 바뀐 글만', !(await page.locator('#pv-pdf').textContent()).includes('{순화'));
await page.locator('#btn-copy').click();
await page.waitForTimeout(100);
const copied = await page.evaluate(() => navigator.clipboard.readText());
ok('정리된 대화 통째 복사', copied.startsWith('학생: ') && copied.includes('Claude: ') && !['존나', 'ㅅㅂ', '010-0000-0000', '{순화'].some((w) => copied.includes(w)), copied.slice(0, 200));
ok('복사 완료 표시', (await page.locator('#btn-copy').textContent()).includes('복사했어요'));
await page.getByRole('button', { name: '작업 지우기' }).click();
ok('작업 지우기 → 첫 화면', await page.locator('#paste').isVisible());
await page.getByRole('tab', { name: '파일로 올리기' }).click();

// ---- 경고창에서 "모두 삭제하고 넘어가기" ----
await page.getByRole('tab', { name: '대화 붙여넣기' }).click();
await page.fill('#paste', readFileSync(new URL('../src/lib/core/fixtures/claude-web-copy-2.txt', import.meta.url), 'utf8'));
await page.locator('#start').click();
await page.getByRole('button', { name: '정리하기', exact: true }).click();
await page.locator('#to4').click();
await page.getByRole('button', { name: '모두 삭제' }).click();
const pv2 = await page.locator('#pv-pdf').textContent();
ok('모두 삭제 → 4단계, 시발·ㅅ1ㅂ이 문장에서 빠짐', !pv2.includes('시발') && !pv2.includes('ㅅ1ㅂ') && pv2.includes('왜 초기 렌더링이') && pv2.includes('왜 내 말이 맞잖아'), pv2.slice(0, 300));
await page.getByRole('button', { name: '작업 지우기' }).click();
await page.fill('#paste', readFileSync(new URL('../src/lib/core/fixtures/claude-web-copy-2.txt', import.meta.url), 'utf8'));
await page.locator('#start').click();
await page.getByRole('button', { name: '정리하기', exact: true }).click();
await page.locator('#to4').click();
await page.getByRole('button', { name: '그냥 넘어가기' }).click();
const pv3 = await page.locator('#pv-pdf').textContent();
ok('그냥 넘어가기 → 남은 말은 원문 그대로', pv3.includes('왜 ㅅ1ㅂ') && pv3.includes('왜 시발'), pv3.slice(0, 300));
await page.getByRole('button', { name: '작업 지우기' }).click();
await page.getByRole('tab', { name: '파일로 올리기' }).click();

// ---- 공식 내보내기 ZIP ----
const convs = [
  { uuid: 'a', name: '플라톤 과제', created_at: '2026-11-20T00:00:00Z', updated_at: '2026-11-20T00:00:00Z', chat_messages: [
    { sender: 'human', content: [{ type: 'text', text: '이데아 정리해줘 ㅅㅂ' }] }, { sender: 'assistant', content: [{ type: 'text', text: '네' }] }] },
  { uuid: 'b', name: '여행', created_at: '2026-11-25T00:00:00Z', updated_at: '2026-11-25T00:00:00Z', chat_messages: [
    { sender: 'human', content: [{ type: 'text', text: '부산' }] }, { sender: 'assistant', content: [{ type: 'text', text: '좋아요' }] }] },
];
await page.setInputFiles('#file-input', { name: 'export.zip', mimeType: 'application/zip', buffer: zip('conversations.json', Buffer.from(JSON.stringify(convs))) });
await page.waitForSelector('#pk-list');
ok('ZIP → 대화 2개 목록', (await page.locator('#step-title').textContent()).includes('2개'));
await page.fill('#pk-q', '이데아');
ok('검색', (await page.locator('#pk-list button').count()) === 1);
await page.locator('#pk-list button').first().click();
ok('고른 대화로 2단계', (await page.locator('.filecard').textContent()).includes('플라톤 과제'));

ok('외부 요청 없음(글꼴 포함)', external.length === 0, external.join(', '));
// 서버로 가는 요청은 정적 파일(GET), 욕설 검사(POST /api/detect), 제보(POST /api/reports)뿐이어야 한다
const sent = afterLoad.filter((r) => !(r.url.startsWith('blob:') || r.url.startsWith('data:')) &&
  !(r.method === 'GET' && (r.url.startsWith(URL_ + '_next/static/') || r.url.startsWith(URL_ + 'fonts/') || r.url.includes('/favicon.ico'))) &&
  !(r.method === 'POST' && (r.url === URL_ + 'api/detect' || r.url === URL_ + 'api/reports')));
ok('정해진 요청 말고는 보내지 않음', sent.length === 0, JSON.stringify(sent.map((r) => r.method + ' ' + r.url)));
// 욕설 검사 요청에는 학생 메시지만: 예시·실제 대화의 AI 답변 문장이 들어 있으면 안 된다
const detectBodies = afterLoad.filter((r) => r.url === URL_ + 'api/detect').map((r) => r.body).join('\n');
ok('욕설 검사는 서버 엔진으로 함', detectBodies.length > 0);
ok('욕설 검사 요청에 AI 답변은 없음', !['아리스토텔레스는 이데아가 개별 사물과', '쉽게 말하면, 플라톤은', '실행 결과는 다음과 같아요', 'CSR과 SSR은 HTML 화면을'].some((w) => detectBodies.includes(w)));

await browser.close();
console.log(`\nRESULT pass=${pass} fail=${fail}`);
process.exit(fail ? 1 : 0);
