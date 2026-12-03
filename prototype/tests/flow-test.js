const { JSDOM } = require('jsdom');
const { TextEncoder, TextDecoder } = require('util');
const fs = require('fs');
const path = require('path').join(__dirname, '..', 'ai-log-mockup.html');
let pass = 0, fail = 0;
function ok(name, cond, extra) { if (cond) { pass++; console.log('PASS', name); } else { fail++; console.log('FAIL', name, extra !== undefined ? '=> ' + extra : ''); } }
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const html = fs.readFileSync(path, 'utf8').replace(/<link[^>]*>/g, '');
  const dom = new JSDOM(html, {
    runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://example.test/',
    beforeParse(w) { w.TextEncoder = TextEncoder; w.TextDecoder = TextDecoder; Object.defineProperty(w, 'crypto', { value: require('crypto').webcrypto, configurable: true }); w.HTMLElement.prototype.scrollIntoView = function () {}; }
  });
  const w = dom.window, d = w.document;
  const $ = s => d.querySelector(s), $$ = s => Array.from(d.querySelectorAll(s));
  const click = el => el.dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
  const txt = s => ($(s) ? $(s).textContent : '');
  const byAct = (act, extra) => $$('[data-act="' + act + '"]' + (extra || ''));
  await sleep(50);

  // 1. 초기 화면
  ok('1단계 드롭 영역 표시', !!$('#drop'));
  ok('1단계 허용 형식 안내', txt('#drop').includes('.md') && txt('#drop').includes('5MB'));

  // 2. 잘못된 파일 처리
  async function dropFile(name, content, size) {
    const f = new w.File([content], name, { type: 'text/plain' });
    if (size !== undefined) Object.defineProperty(f, 'size', { value: size });
    const ev = new w.Event('drop', { bubbles: true, cancelable: true });
    ev.dataTransfer = { files: [f] };
    $('#drop').dispatchEvent(ev);
    await sleep(80);
  }
  await dropFile('a.pdf', 'x');
  ok('PDF 거부 + 구체적 안내', txt('#step-body').includes('.md, .markdown, .txt'), txt('#step-body').slice(0, 200));
  await dropFile('empty.md', '', 0);
  ok('빈 파일 거부', txt('#step-body').includes('비어 있어요'));
  await dropFile('big.md', 'x', 6 * 1024 * 1024);
  ok('5MB 초과 거부', txt('#step-body').includes('5MB를 넘어요'));

  // 3. 역할 구분 없는 텍스트
  await dropFile('plain.txt', '그냥 한 덩어리 글입니다.\n두 번째 줄.');
  ok('역할 구분 없음 경고', txt('#step-body').includes('역할 구분 표시를 찾지 못해'));
  ok('역할 구분 없음 → 출처 수준 낮음', txt('#prov-box').includes('역할 구분 직접 지정'));

  // 4. 예시 파일 흐름
  click(byAct('replace')[0]);
  await sleep(20);
  click(byAct('sample')[0]);
  await sleep(120);
  ok('2단계로 이동', !!$('#step-title') && txt('#step-title').includes('제대로 나뉘었는지'));
  ok('파일 카드 + 해시 표시', txt('.filecard').includes('session-example.md') && txt('.filecard').includes('sha256:'));
  ok('메시지 수 사용자 3 / AI 3', txt('.filecard').includes('사용자 3') && txt('.filecard').includes('AI 3'), txt('.filecard'));
  ok('프론트매터 서비스/날짜 자동 읽음', $('#f-service').value === 'Claude' && $('#f-date').value === '2026-12-03');
  ok('출처 수준: 파일만', txt('#prov-box').includes('내보내기 파일만'));
  const link = $('#f-link'); link.value = 'https://claude.ai/share/abc'; link.dispatchEvent(new w.Event('input', { bubbles: true }));
  ok('링크 입력 → 원본 링크 첨부', txt('#prov-box').includes('원본 링크 첨부'));
  link.value = 'http://insecure'; link.dispatchEvent(new w.Event('input', { bubbles: true }));
  ok('http 링크는 인정 안 함', txt('#prov-box').includes('내보내기 파일만'));
  link.value = 'https://claude.ai/share/abc'; link.dispatchEvent(new w.Event('input', { bubbles: true }));

  // 5. 역할 바꾸기 / 제외
  click(byAct('role')[0]); await sleep(10);
  ok('역할 바꾸면 사용자 2 / AI 4', txt('.filecard').includes('사용자 2') && txt('.filecard').includes('AI 4'), txt('.filecard'));
  click(byAct('role')[0]); await sleep(10);
  ok('되돌리면 사용자 3', txt('.filecard').includes('사용자 3'));
  const ex = $('#ex-2'); ex.checked = true; ex.dispatchEvent(new w.Event('change', { bubbles: true })); await sleep(10);
  ok('제외하면 제외 1 표시', txt('.filecard').includes('제외 1'));
  const ex2 = $('#ex-2'); ex2.checked = false; ex2.dispatchEvent(new w.Event('change', { bubbles: true })); await sleep(10);
  ok('제외 해제하면 0', txt('.filecard').includes('제외 0'));

  // 6. 3단계 후보
  click($$('[data-act="goto"][data-step="3"]').pop()); await sleep(20);
  ok('3단계 이동', txt('#step-title').includes('가리거나 순화'));
  ok('후보 5건 탐지 (욕설2+학번+전화+이메일)', $$('.crow').length === 5, $$('.crow').length);
  ok('확인 필요 3건', txt('#counts').includes('확인 필요 3건'), txt('#counts'));
  ok('시발점은 후보에서 제외', !$$('.crow').some(e => e.textContent.includes('시발점')));
  ok('전화·이메일 자동 가림', txt('#clist').includes('자동 가림'));
  ok('후보 남으면 다음 단계 잠김', $('#to4').disabled === true);

  // 7. 개별 처리
  const rows = $$('.crow');
  click(rows[0]); await sleep(10);
  ok('에디터에 선택 항목 표시', txt('#editor').includes('존나'));
  click($('[data-act="mode-set"][data-m="soften"]')); await sleep(10);
  ok('순화 선택 시 추천어 표시', txt('#editor').includes('너무') && txt('#editor').includes('정말'));
  click($('[data-act="rep-set"][data-v="__custom"]')); await sleep(10);
  const cu = $('#cu'); cu.value = '존나'; cu.dispatchEvent(new w.Event('input', { bubbles: true })); await sleep(10);
  ok('비속어 직접 입력은 확정되지 않음(확인 필요 유지)', txt('#counts').includes('확인 필요 3건'), txt('#counts'));
  click($('[data-act="rep-set"][data-v="정말"]')); await sleep(10);
  ok('추천어 선택 → 확인 필요 2건', txt('#counts').includes('확인 필요 2건'), txt('#counts'));
  click($$('.crow')[1]); await sleep(10);
  click($('[data-act="mode-set"][data-m="soften"]')); await sleep(10);
  click($('[data-act="rep-set"][data-v="__custom"]')); await sleep(10);
  const cu2 = $('#cu'); cu2.value = '아이고'; cu2.dispatchEvent(new w.Event('input', { bubbles: true })); await sleep(10);
  ok('직접 입력 순화어 확정 + 학생 지정 집계', txt('#counts').includes('학생 지정 1건'), txt('#counts'));
  click($$('.crow')[2]); await sleep(10);
  ok('학번은 그대로/가림만 선택 가능', !!$('[data-act="mode-set"][data-m="keep"]') && !!$('[data-act="mode-set"][data-m="mask"]') && !$('[data-act="mode-set"][data-m="soften"]'));
  click($('[data-act="mode-set"][data-m="mask"]')); await sleep(10);
  ok('전부 확정 → 확인 필요 0건, 다음 단계 열림', txt('#counts').includes('확인 필요 0건') && $('#to4').disabled === false, txt('#counts'));
  click($('#mk-0')); await sleep(10);
  ok('본문 표시 클릭으로도 후보 선택', txt('#editor').includes('존나') || txt('#editor').includes('“존나”'));

  // 8. 4단계 제출
  click($('#to4')); await sleep(20);
  ok('4단계 이동', txt('#step-title').includes('제출하세요'));
  ok('요약에 출처 수준', txt('.side').includes('원본 링크 첨부'));
  const q1 = $('#q1'); q1.value = ''; q1.dispatchEvent(new w.Event('input', { bubbles: true }));
  ok('질문 비우면 제출 잠김', $('#btn-submit').disabled === true);
  q1.value = '이유'; q1.dispatchEvent(new w.Event('input', { bubbles: true }));
  ok('질문 채우면 제출 가능', $('#btn-submit').disabled === false);
  click($('#btn-submit')); await sleep(20);
  ok('제출 후 잠금 안내 + 링크 표시', !$('#done').hidden && txt('#done').includes('잠겼고'));
  ok('제출 후 버튼 비활성', $('#btn-submit').disabled === true);

  // 9. 교수 화면 및 원문 유출 검사
  click($('#tab-prof')); await sleep(10);
  const prof = $('#prof-body').innerHTML, profText = $('#prof-body').textContent;
  ok('교수 화면 제출됨 표시', profText.includes('제출됨 · 잠금'));
  ok('순화어 표시 (정말, 아이고)', profText.includes('정말') && profText.includes('아이고'));
  ok('순화 표시에 점선 밑줄 요소', prof.includes('class="soft"'));
  ok('가림 표시 (학번/전화/이메일)', profText.includes('가림: 개인정보(학번 추정)') && profText.includes('가림: 개인정보(전화)') && profText.includes('가림: 개인정보(이메일)'));
  ok('유출 검사: 학번 없음', !profText.includes('20231234'));
  ok('유출 검사: 전화 없음', !profText.includes('010-0000-0000'));
  ok('유출 검사: 이메일 없음', !profText.includes('student@example.com'));
  ok('유출 검사: 욕설 원문 없음', !profText.includes('존나') && !profText.includes('ㅅㅂ'), profText.match(/.{0,10}(존나|ㅅㅂ).{0,10}/));
  ok('시발점은 그대로 표시', profText.includes('시발점'));
  ok('제외 개수 표시', profText.includes('제외 0개'));
  ok('요약 집계 순화 2 · 가림 3', profText.includes('순화 2건') && profText.includes('가림 3건'), profText.match(/순화 \d건 · 가림 \d건/));
  ok('출처 수준 원본 링크 첨부 + 링크 표시', profText.includes('원본 링크 첨부') && profText.includes('https://claude.ai/share/abc'));
  ok('AI 응답은 변경 없이 표시', profText.includes('형상은 개별 사물 안에 있다고 보았습니다'));
  ok('면책 문구 표시', profText.includes('사실을 증명하는 문서가 아니에요'));

  // 10. 제출 후 잠금
  click($('#tab-student')); await sleep(10);
  click($$('[data-act="goto"][data-step="2"]').pop()); await sleep(10);
  ok('제출 후 2단계에 잠금 안내', txt('#step-body').includes('제출한 기록은 수정할 수 없어요'));
  ok('제출 후 역할 바꾸기 버튼 비활성', byAct('role').every(b => b.disabled));
  ok('제출 후 제외 체크박스 비활성', $$('input[data-act="exclude"]').every(b => b.disabled));
  click(byAct('role')[0]); await sleep(10);
  ok('제출 후 역할 변경 시도 무시', txt('.filecard').includes('사용자 3'));
  ok('제출 후 1단계 이동 불가', $$('.stepbtn')[0].disabled === true);
  // 새 버전
  click(byAct('new-version')[0]); await sleep(20);
  ok('새 버전 생성 시 수정 가능', byAct('role').every(b => !b.disabled));
  const exb = $('#ex-4'); exb.checked = true; exb.dispatchEvent(new w.Event('change', { bubbles: true })); await sleep(10);
  click($('#tab-prof')); await sleep(10);
  const p2 = $('#prof-body').textContent;
  ok('제외한 메시지 내용 비공개', p2.includes('학생이 제외한 메시지 (내용 비공개)') && !p2.includes('교재 3장 내용이랑'));
  ok('버전 2 표시 + 이전 제출본 보관 문구', p2.includes('버전 2') && p2.includes('이전 제출본 1개 보관'), p2.match(/버전 \d[^제]*/));
  ok('새 버전은 다시 제출 전 상태', p2.includes('미리보기: 학생이 제출하면'));

  console.log('\nRESULT pass=' + pass + ' fail=' + fail);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('ERR', e); process.exit(2); });
