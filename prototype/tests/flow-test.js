const { JSDOM } = require('jsdom');
const { TextEncoder, TextDecoder } = require('util');
const fs = require('fs');
const path = require('path');
const FILE = process.env.MOCK_FILE || path.join(__dirname, '..', 'ai-log-mockup.html');
let pass = 0, fail = 0;
function ok(name, cond, extra) { if (cond) { pass++; console.log('PASS', name); } else { fail++; console.log('FAIL', name, extra !== undefined ? '=> ' + String(extra).slice(0, 300) : ''); } }
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const html = fs.readFileSync(FILE, 'utf8').replace(/<link[^>]*>/g, '');
  const net = { fetch: 0, xhr: 0, beacon: 0 };
  const dom = new JSDOM(html, {
    runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://example.test/',
    beforeParse(w) {
      w.TextEncoder = TextEncoder; w.TextDecoder = TextDecoder;
      Object.defineProperty(w, 'crypto', { value: require('crypto').webcrypto, configurable: true });
      w.HTMLElement.prototype.scrollIntoView = function () {};
      w.fetch = function () { net.fetch++; return Promise.reject(new Error('blocked')); };
      const X = w.XMLHttpRequest; w.XMLHttpRequest = function () { net.xhr++; return new X(); };
      w.navigator.sendBeacon = function () { net.beacon++; return false; };
    }
  });
  const w = dom.window, d = w.document;
  const $ = s => d.querySelector(s), $$ = s => Array.from(d.querySelectorAll(s));
  const click = el => el.dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
  const txt = s => ($(s) ? $(s).textContent : '');
  const byAct = (act, extra) => $$('[data-act="' + act + '"]' + (extra || ''));
  const change = (el, v) => { if (v !== undefined) el.value = v; el.dispatchEvent(new w.Event('change', { bubbles: true })); };
  const input = (el, v) => { el.value = v; el.dispatchEvent(new w.Event('input', { bubbles: true })); };
  let captured = { downloads: [], blobs: [] };
  w.URL.createObjectURL = b => { captured.blobs.push(b); return 'blob:test'; };
  w.URL.revokeObjectURL = () => {};
  w.HTMLAnchorElement.prototype.click = function () { captured.downloads.push({ name: this.download, href: this.href, idx: captured.blobs.length - 1 }); };
  const blobText = b => new Promise(res => { const r = new w.FileReader(); r.onload = () => res(r.result); r.readAsText(b); });
  async function drop(name, content, size) {
    const f = new w.File([content], name, { type: 'text/plain' });
    if (size !== undefined) Object.defineProperty(f, 'size', { value: size });
    const ev = new w.Event('drop', { bubbles: true, cancelable: true });
    ev.dataTransfer = { files: [f] };
    $('#drop').dispatchEvent(ev);
    await sleep(100);
  }
  await sleep(50);

  // ===== 1단계 =====
  ok('1단계: 드롭 영역과 형식·크기 안내', !!$('#drop') && txt('#drop').includes('.md') && txt('#drop').includes('5MB까지'));
  ok('1단계: 드롭 영역이 버튼 역할(키보드)', $('#drop').getAttribute('role') === 'button' && $('#drop').tabIndex === 0);
  ok('1단계: 신뢰 문구 3개(전송 안 함, 실제로 지움, 전부 못 찾을 수 있음)', txt('.trust').includes('서버로 보내지 않아요') && txt('.trust').includes('실제로 지워요') && txt('.trust').includes('전부 찾지 못할 수 있어요'));
  ok('1단계: 서비스별 받는 법 3개 탭', $$('.svc .chip').length === 3);
  click($$('.svc .chip')[1]); await sleep(10);
  ok('1단계: ChatGPT 탭 안내로 바뀜', txt('.how').includes('데이터 제어'));
  await drop('a.pdf', 'x');
  ok('오류: PDF 거부 + 해결 안내', txt('[role="alert"]').includes('이 형식은 아직 읽지 못해요') && txt('[role="alert"]').includes('.zip') && txt('[role="alert"]').includes('.md'));
  await drop('empty.md', '', 0);
  ok('오류: 빈 파일', txt('#step-body').includes('비어 있어요'));
  await drop('big.md', 'x', 6 * 1024 * 1024);
  ok('오류: 5MB 초과', txt('#step-body').includes('5MB를 넘어요'));
  await drop('bin.txt', '����abc');
  ok('오류: 글자 깨진 파일', txt('#step-body').includes('글자로 읽히지 않는 파일'));
  await drop('plain.txt', '그냥 한 덩어리 글입니다.\n두 번째 줄.');
  ok('역할 구분 없음 → 경고', txt('#step-body').includes('역할 구분 표시를 찾지 못해'));

  // ===== 2단계: 예시 파일 =====
  click(byAct('replace')[0]); await sleep(20);
  ok('파일 바꾸기 → 1단계 복귀', !!$('#drop'));
  click(byAct('sample')[0]); await sleep(120);
  ok('2단계로 이동', txt('#step-title').includes('제대로 나뉘었는지'));
  ok('파일 카드: 이름, 해시', txt('.filecard').includes('session-example.md') && txt('.filecard').includes('sha256:'));
  ok('메시지 수 학생 3 / AI 3', txt('.filecard').includes('학생 3') && txt('.filecard').includes('AI 3'), txt('.filecard'));
  ok('프론트매터에서 서비스·날짜 읽음', $('#f-service').value === 'Claude' && $('#f-date').value === '2026-12-03');
  ok('공유 링크·출처 수준 같은 폐기된 UI가 없다', !txt('#step-body').includes('공유 링크') && !txt('#step-body').includes('출처 수준') && !txt('#step-body').includes('교수 화면'));
  click(byAct('role')[0]); await sleep(10);
  ok('역할 바꾸기 → 학생 2 / AI 4', txt('.filecard').includes('학생 2') && txt('.filecard').includes('AI 4'));
  click(byAct('role')[0]); await sleep(10);
  const ex = $('#ex-1'); ex.checked = true; change(ex); await sleep(10);
  ok('제외 → 제외 1', txt('.filecard').includes('제외 1'));
  const ex2 = $('#ex-1'); ex2.checked = false; change(ex2); await sleep(10);
  ok('제외 해제 → 0', txt('.filecard').includes('제외 0'));

  // ===== 3단계: 정리 =====
  click($$('[data-act="goto"][data-step="3"]').pop()); await sleep(20);
  ok('3단계 이동', txt('#step-title').includes('지우거나 바꿀'));
  ok('후보 5건(욕설2 + 학번 + 전화 + 이메일)', $$('.crow').length === 5, $$('.crow').length);
  ok('확인 필요 3건, 다음 단계 잠김', txt('#counts').includes('확인 필요 3건') && $('#to4').disabled === true);
  ok('시발점은 후보에서 제외', !$$('.crow').some(e => e.textContent.includes('시발점')));
  ok('전화·이메일은 자동 가림', $$('.crow').filter(e => e.textContent.includes('자동 가림')).length === 2);
  // 항목 토글
  const tgp = $('#tg-profanity'); tgp.checked = false; change(tgp); await sleep(10);
  ok('욕설 찾기 끄면 후보 3건, 확인 필요 1건', $$('.crow').length === 3 && txt('#counts').includes('확인 필요 1건'), txt('#counts'));
  const tgp2 = $('#tg-profanity'); tgp2.checked = true; change(tgp2); await sleep(10);
  ok('다시 켜면 5건', $$('.crow').length === 5);
  // 개별 처리
  click($$('.crow')[0]); await sleep(10);
  ok('에디터: 선택 후보 표시', txt('#editor').includes('존나'));
  click($('[data-act="mode-set"][data-m="soften"]')); await sleep(10);
  ok('순화 선택 → 추천어 표시', txt('#editor').includes('너무') && txt('#editor').includes('정말'));
  click($('[data-act="rep-set"][data-v="__custom"]')); await sleep(10);
  input($('#cu'), '존나'); await sleep(10);
  ok('비속어 직접 입력은 확정되지 않음', txt('#counts').includes('확인 필요 3건'), txt('#counts'));
  ok('비속어 직접 입력 경고가 입력 중에 바로 보임', !!$('#cu-warn') && $('#cu-warn').hidden === false);
  input($('#cu'), '아이'); await sleep(5);
  ok('정상 단어로 바꾸면 경고가 사라짐', $('#cu-warn').hidden === true);
  input($('#cu'), '존나'); await sleep(5);
  click($('[data-act="rep-set"][data-v="너무"]')); await sleep(10);
  ok('추천어 선택 → 확인 필요 2건', txt('#counts').includes('확인 필요 2건'));
  click($$('.crow')[1]); await sleep(10);
  click($('[data-act="mode-set"][data-m="soften"]')); await sleep(10);
  click($('[data-act="rep-set"][data-v="__custom"]')); await sleep(10);
  input($('#cu'), '아이고'); await sleep(10);
  ok('직접 입력 순화어 확정 + 학생 지정', txt('#counts').includes('학생 지정 1건'), txt('#counts'));
  click($$('.crow')[2]); await sleep(10);
  ok('학번은 그대로/가림만', !!$('[data-act="mode-set"][data-m="keep"]') && !!$('[data-act="mode-set"][data-m="mask"]') && !$('[data-act="mode-set"][data-m="soften"]'));
  click($('[data-act="mode-set"][data-m="mask"]')); await sleep(10);
  ok('후보 모두 확정 → 다음 단계 열림', txt('#counts').includes('확인 필요 0건') && $('#to4').disabled === false);
  click(d.getElementById('mk-' + $$('.crow')[0].getAttribute('data-key'))); await sleep(10);
  ok('본문 표시 클릭 → 에디터 선택', txt('#editor').includes('존나'));

  // ===== 직접 선택 =====
  function selectIn(msgIdx, spanIdx, a, z) {
    const body = $('.body[data-msg="' + msgIdx + '"]');
    const span = body.querySelectorAll('.t')[spanIdx];
    const range = d.createRange(); range.setStart(span.firstChild, a); range.setEnd(span.firstChild, z);
    const sel = w.getSelection(); sel.removeAllRanges(); sel.addRange(range);
    body.dispatchEvent(new w.MouseEvent('mouseup', { bubbles: true }));
    return body;
  }
  selectIn(0, 0, 0, 7); await sleep(15);
  ok('직접 선택: 선택 바에 글 표시', txt('#selbar').includes('아리스토텔') && !!$('[data-act="sel-add"][data-m="mask"]'), txt('#selbar'));
  click($('[data-act="sel-add"][data-m="mask"]')); await sleep(15);
  ok('직접 선택 가림 → 정리 목록에 "직접 선택"', $$('.crow').some(e => e.textContent.includes('직접 선택') && e.textContent.includes('가림')));
  ok('직접 선택은 확인 필요에 포함되지 않음', txt('#counts').includes('확인 필요 0건'));
  // 겹침
  const b2 = $('.body[data-msg="2"]');
  const firstSpan = b2.querySelectorAll('.t')[0];
  const mkBtn = b2.querySelector('.mk');
  const range = d.createRange(); range.setStart(firstSpan.firstChild, 3); range.setEnd(mkBtn.firstChild, 1);
  const sel = w.getSelection(); sel.removeAllRanges(); sel.addRange(range);
  b2.dispatchEvent(new w.MouseEvent('mouseup', { bubbles: true })); await sleep(15);
  click($('[data-act="sel-add"][data-m="delete"]')); await sleep(15);
  ok('후보와 겹치는 선택은 거절 + 안내', txt('#selbar').includes('겹쳐요'), txt('#selbar'));
  // 삭제 후 해제
  selectIn(0, 0, 0, 4) /* 가림 버튼 뒤에 남은 글 조각(유일한 .t) */; await sleep(15);
  click($('[data-act="sel-add"][data-m="delete"]')); await sleep(15);
  ok('직접 선택 삭제 → 삭제 1건 집계', txt('#counts').includes('삭제 1건'), txt('#counts'));
  click($('[data-act="manual-remove"]')); await sleep(15);
  ok('선택 해제 → 삭제 0건', txt('#counts').includes('삭제 0건'));
  // AI 메시지 안 직접 선택은 4단계에서 확인

  // ===== 4단계: 내보내기 =====
  click($('#to4')); await sleep(20);
  ok('4단계 이동', txt('#step-title').includes('내려받을 내용'));
  ok('AI 응답에 남은 이메일 형식 경고', txt('#checks').includes('AI 응답에 개인정보 형식이') && txt('#checks').includes('student@example.com'));
  ok('잔여 개인정보가 있으면 내보내기 비활성', $('#btn-export').disabled === true);
  click($('[data-act="resid-mask"]')); await sleep(20);
  ok('AI 응답 이메일 가림 후 내보내기 활성', $('#btn-export').disabled === false && txt('#checks').includes('남은 개인정보 형식이 없어요'), txt('#checks'));
  ok('AI 응답 직접 수정 건수 표시', txt('#checks').includes('AI 응답을 직접 고친 곳이'));
  const md = $('#pv-md').textContent;
  ok('Markdown 미리보기: 머리말', md.startsWith('---\ncleaned_by: AI 활용 기록장') && md.includes('service: Claude') && md.includes('date: 2026-12-03') && md.includes('original_sha256: '));
  ok('Markdown 미리보기: 역할 제목', md.includes('## User') && md.includes('## Assistant'));
  ok('Markdown: 순화·가림 표시', md.includes('{순화: 너무}') && md.includes('{순화: 아이고}') && md.includes('{가림: 개인정보}'), md);
  ok('Markdown: 요약 키(순화 2, 가림 6)', md.includes('cleaned_softened: 2') && /cleaned_masked: \d+/.test(md));
  ok('유출 검사: 학번·전화·이메일·욕설 원문 없음', !/20231234|010-0000-0000|student@example\.com|존나|ㅅㅂ/.test(md), md.match(/.{0,12}(20231234|010-0000-0000|student@example\.com|존나|ㅅㅂ).{0,12}/));
  ok('시발점은 그대로 남음', md.includes('시발점'));
  ok('AI 응답 본문은 그대로(가림한 이메일 외)', md.includes('형상은 개별 사물 안에 있다고 보았습니다.'));
  // 변경 표시 안 함
  change($('#o-marks'), 'hide'); await sleep(15);
  const md2 = $('#pv-md').textContent;
  ok('표시 안 함: 머리말과 중괄호 표시 없음', !md2.startsWith('---') && !md2.includes('{') && md2.includes('너무') && md2.includes('○○○'), md2);
  ok('표시 안 함에서도 원문 유출 없음', !/20231234|010-0000-0000|student@example\.com|존나|ㅅㅂ/.test(md2));
  ok('표시 안 함: 해시 옵션이 사라짐', !$('#o-hash'));
  change($('#o-marks'), 'show'); await sleep(15);
  const hashBox = $('#o-hash'); hashBox.checked = false; change(hashBox); await sleep(15);
  ok('해시 포함 끄면 머리말에서 빠짐', !$('#pv-md').textContent.includes('original_sha256'));
  // PDF 미리보기
  change($('#o-format'), 'pdf'); await sleep(15);
  ok('PDF 선택 → 종이 미리보기와 버튼 문구', !!$('#pv-pdf') && !$('#pv-md') && txt('#btn-export').includes('PDF로 저장'));
  ok('PDF 미리보기: 학생/서비스 라벨, 변경 표시 강조', txt('#pv-pdf').includes('학생') && !!$('#pv-pdf .chg'));
  ok('PDF 미리보기 유출 없음', !/20231234|010-0000-0000|student@example\.com|존나|ㅅㅂ/.test($('#pv-pdf').textContent));
  click($('#btn-export')); await sleep(60);
  const fr = d.querySelector('iframe');
  ok('PDF 저장: 인쇄용 문서(iframe)가 만들어짐', !!fr && (fr.getAttribute('srcdoc') || '').includes('@page') && (fr.getAttribute('srcdoc') || '').includes('정리본'));
  ok('PDF 인쇄용 문서 유출 없음', !/20231234|010-0000-0000|student@example\.com|존나|ㅅㅂ/.test(fr ? fr.getAttribute('srcdoc') : 'x'));
  // Markdown 내려받기
  change($('#o-format'), 'md'); await sleep(15);
  input($('#o-name'), 'a/b:c*?정리'); await sleep(5);
  click($('#btn-export')); await sleep(60);
  const dl = captured.downloads[captured.downloads.length - 1];
  ok('Markdown 내려받기: 파일명에서 금지 문자 제거 + 확장자', dl && dl.name === 'abc정리.md', dl && dl.name);
  const saved = captured.blobs.length ? await blobText(captured.blobs[captured.blobs.length - 1]) : '';
  ok('내려받은 파일 내용이 미리보기와 같음', saved.trim() === $('#pv-md').textContent.trim());
  ok('내려받은 파일 유출 없음', !/20231234|010-0000-0000|student@example\.com|존나|ㅅㅂ/.test(saved));
  ok('저장 시작 안내 표시', txt('#done-note').includes('저장을 시작했어요'));
  // 왕복(round trip)
  click($('[data-act="reset"]')); await sleep(15);
  await drop('cleaned.md', saved);
  ok('왕복: 정리본을 다시 올리면 파싱됨(학생 3 / AI 3)', txt('.filecard').includes('학생 3') && txt('.filecard').includes('AI 3'), txt('.filecard'));
  ok('왕복: 머리말에서 서비스·날짜 읽음', $('#f-service').value === 'Claude' && $('#f-date').value === '2026-12-03');
  // 작업 지우기
  click($$('[data-act="goto"][data-step="3"]').pop()); await sleep(10);
  click($$('[data-act="goto"][data-step="4"]').pop()); await sleep(10);
  const rs = $('[data-act="reset"]'); if (rs) click(rs); await sleep(15);
  ok('작업 지우기 → 1단계, 이전 파일명 흔적 없음', !!$('#drop') && !txt('#step-body').includes('cleaned.md'));

  // ===== 네트워크 =====
  ok('네트워크 요청 0건(fetch, XHR, beacon)', net.fetch === 0 && net.xhr === 0 && net.beacon === 0, JSON.stringify(net));

  console.log('\nRESULT pass=' + pass + ' fail=' + fail);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('ERR', e); process.exit(2); });
