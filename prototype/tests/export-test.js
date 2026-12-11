// 공식 데이터 내보내기 파일(Claude, ChatGPT)에서 대화 하나 고르기 테스트
const { JSDOM } = require('jsdom');
const { TextEncoder, TextDecoder } = require('util');
const zlib = require('zlib');
const fs = require('fs');
const path = require('path');
const FILE = process.env.MOCK_FILE || path.join(__dirname, '..', 'ai-log-mockup.html');
let pass = 0, fail = 0;
function ok(name, cond, extra) { if (cond) { pass++; console.log('PASS', name); } else { fail++; console.log('FAIL', name, extra !== undefined ? '=> ' + String(extra).slice(0, 300) : ''); } }
const sleep = ms => new Promise(r => setTimeout(r, ms));

// ---- 가짜 내보내기 데이터 (모두 가상) ----
const claudeConvs = [
  { uuid: 'c1', name: '플라톤 과제', created_at: '2026-11-20T10:00:00Z', updated_at: '2026-11-21T10:00:00Z', chat_messages: [
    { sender: 'human', text: 'x', content: [{ type: 'text', text: '이데아론 정리해줘 ㅅㅂ 내 번호 010-1234-5678' }] },
    { sender: 'assistant', content: [{ type: 'tool_use', name: 'search' }, { type: 'text', text: '정리했습니다.' }] },
    { sender: 'human', text: '고마워', content: [] }
  ] },
  { uuid: 'c2', name: '여행 계획', created_at: '2026-11-25T09:00:00Z', updated_at: '2026-11-25T09:30:00Z', chat_messages: [
    { sender: 'human', content: [{ type: 'text', text: '부산 여행 코스 짜줘' }] },
    { sender: 'assistant', content: [{ type: 'text', text: '좋아요' }] }
  ] },
  { uuid: 'c3', name: '빈 대화', created_at: '2026-11-01T00:00:00Z', updated_at: '2026-11-01T00:00:00Z', chat_messages: [] }
];
const t0 = Date.UTC(2026, 10, 15) / 1000;
const gptConvs = [{
  title: '알고리즘 숙제', create_time: t0, update_time: t0 + 100, current_node: 'a2',
  mapping: {
    root: { id: 'root', message: null, parent: null, children: ['sys'] },
    sys: { id: 'sys', parent: 'root', children: ['u1'], message: { author: { role: 'system' }, content: { content_type: 'text', parts: [''] }, metadata: { is_visually_hidden_from_conversation: true } } },
    u1: { id: 'u1', parent: 'sys', children: ['a1', 'a1b'], message: { author: { role: 'user' }, content: { content_type: 'text', parts: ['퀵정렬 설명해줘'] } } },
    a1: { id: 'a1', parent: 'u1', children: [], message: { author: { role: 'assistant' }, content: { content_type: 'text', parts: ['예전 답변'] } } },
    a1b: { id: 'a1b', parent: 'u1', children: ['u2'], message: { author: { role: 'assistant' }, content: { content_type: 'text', parts: ['다시 만든 답변'] } } },
    u2: { id: 'u2', parent: 'a1b', children: ['t1'], message: { author: { role: 'user' }, content: { content_type: 'multimodal_text', parts: [{ asset_pointer: 'file-x' }, '그림 보고 예시 줘'] } } },
    t1: { id: 't1', parent: 'u2', children: ['a2'], message: { author: { role: 'tool' }, content: { content_type: 'text', parts: ['도구 출력'] } } },
    a2: { id: 'a2', parent: 't1', children: [], message: { author: { role: 'assistant' }, content: { content_type: 'text', parts: ['예시입니다'] } } }
  }
}];

function zip(entries) { // entries: [{name, data(Buffer), deflate}]
  const locals = [], centrals = []; let off = 0;
  for (const e of entries) {
    const name = Buffer.from(e.name, 'utf8');
    const body = e.deflate ? zlib.deflateRawSync(e.data) : e.data;
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(e.deflate ? 8 : 0, 8);
    lh.writeUInt32LE(body.length, 18); lh.writeUInt32LE(e.data.length, 22); lh.writeUInt16LE(name.length, 26);
    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(e.deflate ? 8 : 0, 10);
    ch.writeUInt32LE(body.length, 20); ch.writeUInt32LE(e.data.length, 24); ch.writeUInt16LE(name.length, 28); ch.writeUInt32LE(off, 42);
    locals.push(lh, name, body); centrals.push(ch, name);
    off += 30 + name.length + body.length;
  }
  const cd = Buffer.concat(centrals);
  const eo = Buffer.alloc(22);
  eo.writeUInt32LE(0x06054b50, 0); eo.writeUInt16LE(entries.length, 8); eo.writeUInt16LE(entries.length, 10);
  eo.writeUInt32LE(cd.length, 12); eo.writeUInt32LE(off, 16);
  return Buffer.concat([...locals, cd, eo]);
}

(async () => {
  const html = fs.readFileSync(FILE, 'utf8').replace(/<link[^>]*>/g, '');
  const net = { fetch: 0, xhr: 0 };
  const dom = new JSDOM(html, {
    runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://example.test/',
    beforeParse(w) {
      w.TextEncoder = TextEncoder; w.TextDecoder = TextDecoder;
      Object.defineProperty(w, 'crypto', { value: require('crypto').webcrypto, configurable: true });
      w.DecompressionStream = globalThis.DecompressionStream;
      w.HTMLElement.prototype.scrollIntoView = function () {};
      w.fetch = function () { net.fetch++; return Promise.reject(new Error('blocked')); };
      const X = w.XMLHttpRequest; w.XMLHttpRequest = function () { net.xhr++; return new X(); };
    }
  });
  const w = dom.window, d = w.document;
  const $ = s => d.querySelector(s), $$ = s => Array.from(d.querySelectorAll(s));
  const click = el => el.dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
  const txt = s => ($(s) ? $(s).textContent : '');
  const input = (el, v) => { el.value = v; el.dispatchEvent(new w.Event('input', { bubbles: true })); };
  async function drop(name, content) {
    const bytes = typeof content === 'string' ? Buffer.from(content, 'utf8') : content;
    const f = new w.File([new w.Uint8Array(bytes)], name);
    const ev = new w.Event('drop', { bubbles: true, cancelable: true });
    ev.dataTransfer = { files: [f] };
    $('#drop').dispatchEvent(ev);
    await sleep(150);
  }
  const home = async () => { const b = $('[data-act="pick-cancel"]'); if (b) { click(b); await sleep(10); } const s1 = $('[data-act="goto"][data-step="1"]'); if (!$('#drop') && s1) { click(s1); await sleep(10); } };
  await sleep(50);

  ok('1단계: 드롭 영역이 .zip 내보내기 파일을 안내', txt('#drop').includes('.zip'));
  ok('1단계: 파일 선택 창이 .zip, .json을 받음', /\.zip/.test($('#file-input').getAttribute('accept')) && /\.json/.test($('#file-input').getAttribute('accept')));
  ok('1단계: Claude 탭이 데이터 내보내기 안내', txt('.how').includes('데이터 내보내기') && !txt('.how').includes('확인하지 못했어요'));

  // ---- Claude conversations.json ----
  await drop('conversations.json', JSON.stringify(claudeConvs));
  ok('Claude JSON: 대화 고르기 화면, 빈 대화 제외 2개', txt('#step-title').includes('2개'), txt('#step-title'));
  const rows = $$('.pk-row');
  ok('Claude JSON: 최근 대화가 위', rows.length === 2 && rows[0].textContent.includes('여행 계획'), rows.map(r => r.textContent).join(' | '));
  input($('#pk-q'), '이데아');
  ok('검색: 내용으로 찾기', $$('.pk-row').length === 1 && $$('.pk-row')[0].textContent.includes('플라톤 과제'));
  input($('#pk-q'), '없는말');
  ok('검색: 결과 없음 안내', $$('.pk-row').length === 0 && txt('#pk-list').includes('없어요'));
  input($('#pk-q'), '플라톤');
  click($$('.pk-row')[0]); await sleep(150);
  ok('대화 고르기 → 2단계, 학생 2 / AI 1', txt('.filecard').includes('학생 2') && txt('.filecard').includes('AI 1'), txt('.filecard'));
  ok('도구 사용 블록은 빼고 글만 읽음', txt('#step-body').includes('정리했습니다.'));
  ok('content가 비면 text로 읽음', txt('#step-body').includes('고마워'));
  ok('고르지 않은 대화는 화면에 없음', !txt('#step-body').includes('부산 여행'));
  ok('서비스·날짜를 내보내기에서 채움', $('#f-service').value === 'Claude' && $('#f-date').value === '2026-11-20', $('#f-service').value + ' ' + $('#f-date').value);
  ok('파일 이름은 대화 제목', txt('.filecard').includes('플라톤 과제.md'));
  click($$('[data-act="goto"][data-step="3"]').pop()); await sleep(20);
  ok('3단계: 고른 대화에서 욕설·전화번호 탐지', txt('#clist').includes('ㅅㅂ') && txt('#clist').includes('010-1234-5678'), txt('#clist'));
  await home();

  // ---- ChatGPT, 압축(deflate) ZIP ----
  const gz = zip([{ name: 'user.json', data: Buffer.from('{"id":"u"}') }, { name: 'conversations.json', data: Buffer.from(JSON.stringify(gptConvs)), deflate: true }]);
  await drop('chatgpt-export.zip', gz);
  ok('ChatGPT ZIP(deflate): 대화 1개 찾음', txt('#step-title').includes('1개'), txt('#step-title') + ' / ' + txt('#step-body').slice(0, 200));
  const r0 = $('.pk-row'); if (r0) { click(r0); await sleep(150); }
  const body = txt('#step-body');
  ok('ChatGPT: 현재 가지만 따라감(예전 답변 제외)', body.includes('다시 만든 답변') && !body.includes('예전 답변'), body.slice(0, 300));
  ok('ChatGPT: 시스템·도구 메시지 제외, 그림 조각 건너뜀', !body.includes('도구 출력') && body.includes('그림 보고 예시 줘'));
  ok('ChatGPT: 학생 2 / AI 2, 서비스 ChatGPT', txt('.filecard').includes('학생 2') && txt('.filecard').includes('AI 2') && $('#f-service').value === 'ChatGPT');
  await home();

  // ---- 압축 안 한(stored) ZIP, 폴더 안 파일 ----
  await drop('claude-export.zip', zip([{ name: 'data-2026/conversations.json', data: Buffer.from(JSON.stringify(claudeConvs)) }]));
  ok('Claude ZIP(stored, 하위 폴더): 대화 2개', txt('#step-title').includes('2개'), txt('#step-title') + ' / ' + txt('#step-body').slice(0, 200));
  click($('[data-act="pick-cancel"]')); await sleep(10);
  ok('다른 파일 올리기 → 첫 화면', !!$('#drop') && !$('.pk-row'));

  // ---- 오류 ----
  await drop('random.zip', zip([{ name: 'readme.txt', data: Buffer.from('hi') }]));
  ok('ZIP에 conversations.json 없음 → 안내', txt('#step-body').includes('conversations.json을 찾지 못했어요'));
  await drop('conversations.json', '{"hello": 1}');
  ok('내보내기 형식 아님 → 안내', txt('#step-body').includes('대화 내보내기 형식이 아니에요'));
  await drop('conversations.json', JSON.stringify([{ uuid: 'z', name: 'x', chat_messages: [] }]));
  ok('대화가 비어 있음 → 안내', txt('#step-body').includes('읽을 수 있는 대화가 없어요'));
  await drop('broken.zip', Buffer.from('not a zip'));
  ok('깨진 ZIP → 안내', txt('#step-body').includes('압축 파일 형식을 읽지 못했어요'));
  await drop('note.md', '## User\n안녕\n## Assistant\n네');
  ok('기존 .md 올리기도 그대로 됨', txt('.filecard').includes('학생 1') && txt('.filecard').includes('AI 1'));

  ok('네트워크 요청 0건', net.fetch === 0 && net.xhr === 0, JSON.stringify(net));
  console.log('\nRESULT pass=' + pass + ' fail=' + fail);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('ERR', e); process.exit(2); });
