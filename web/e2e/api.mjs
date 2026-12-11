// API 테스트: 실제 서버에 요청을 보내 욕설 탐지와 제보를 확인한다.
// 서버를 띄운 뒤: APP_URL=http://localhost:3220/ node e2e/api.mjs
import { chromium } from 'playwright-core';

const BASE = (process.env.APP_URL || 'http://localhost:3220/').replace(/\/$/, '');
const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('PASS', name); } else { fail++; console.log('FAIL', name, extra ?? ''); } };
const call = async (path, body) => {
  const res = await fetch(BASE + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: typeof body === 'string' ? body : JSON.stringify(body) });
  return { status: res.status, data: await res.json().catch(() => null), headers: res.headers };
};

// ---- 욕설 탐지 ----
let r = await call('/api/detect', { texts: ['아 tlqkf 진짜', '영향을 미친 요인', '왜 ㅅ1ㅂ 내 말이 맞잖아', ''] });
ok('POST /api/detect 200, 요청 순서대로 결과', r.status === 200 && r.data.results.length === 4, JSON.stringify(r.data));
ok('영문 자판 욕설 탐지', r.data.results[0][0]?.text === 'tlqkf');
ok('욕이 아닌 말은 안 잡음', r.data.results[1].length === 0);
ok('원문 위치를 돌려줌', r.data.results[2][0]?.start === 2 && r.data.results[2][0]?.end === 5);
ok('추천 순화어 포함', r.data.results[2][0]?.sug.length > 0);
ok('응답을 캐시하지 않음', (r.headers.get('cache-control') || '').includes('no-store'));
r = await call('/api/detect', { texts: 'not array' });
ok('잘못된 형식 → 400', r.status === 400);
r = await call('/api/detect', '{깨진');
ok('깨진 JSON → 400', r.status === 400);
r = await call('/api/detect', { texts: Array(301).fill('a') });
ok('301개 → 400', r.status === 400);
r = await call('/api/detect', { texts: Array(5).fill('가'.repeat(45_000)) });
ok('전체 200,000자 초과 → 413', r.status === 413);
const get = await fetch(BASE + '/api/detect');
ok('GET은 허용 안 함 → 405', get.status === 405);

// ---- 제보 ----
const WORD = '테스트욕' + Date.now().toString(36).slice(-4);
r = await call('/api/reports', { word: '' });
ok('빈 단어 제보 → 400', r.status === 400);
r = await call('/api/reports', { word: WORD, text: '대화 전체를 몰래 보내기' });
ok('정상 제보 → 201', r.status === 201 && r.data.ok);
r = await call('/api/reports', { word: WORD });
ok('같은 단어 → 중복 표시', r.data?.duplicate === true);

// ---- 예전 관리자 API는 없어야 한다 ----
for (const p of ['/api/dictionary', '/api/admin/entries', '/admin']) {
  const res = await fetch(BASE + p);
  ok(`${p} 없음(404)`, res.status === 404, res.status);
}

// ---- 학생 앱이 서버 엔진 결과를 씀 ----
const browser = await chromium.launch({ executablePath: CHROME });
const page = await browser.newPage();
await page.goto(BASE + '/');
await page.fill('#paste', '이거 왜 안 돼 tlqkf qudtls\n\n확인해 보겠습니다.');
await page.waitForTimeout(1200);
ok('학생 앱: 서버 엔진으로 영문 자판 욕설 2개 잡음(기본 규칙은 못 잡는 것)', (await page.locator('section[aria-label="대화 입력"]').textContent()).includes('욕설 후보 2'));
await browser.close();

console.log(`\nRESULT pass=${pass} fail=${fail}`);
process.exit(fail ? 1 : 0);
