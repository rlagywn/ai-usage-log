import { describe, expect, it } from 'vitest';
import { deflateRawSync } from 'node:zlib';
import { parseSession } from './parser';
import { candLabel, counts, decOf, detect, firstPendingKey, residual } from './detect';
import { buildDoc, defaultName, safeName, toMarkdown, toPaperHTML, toPlainChat } from './output';
import { parseExport, unzipFind, UserFacingError } from './exportFile';
import { SAMPLE } from './sample';
import type { Dec, Manual, Meta, OutOpts } from './types';

const ON = { profanity: true, studentId: true };
const META: Meta = { service: 'Claude', model: '', date: '2026-12-03', fromFile: {} };
const OUT = (o: Partial<OutOpts> = {}): OutOpts => ({ format: 'md', marks: 'show', includeHash: true, name: '', ...o });

describe('parser', () => {
  it('예시 파일: 학생 3 / AI 3, 머리말 읽음', () => {
    const p = parseSession(SAMPLE);
    expect(p.msgs.map((m) => m.role)).toEqual(['user', 'ai', 'user', 'ai', 'user', 'ai']);
    expect(p.meta.service).toBe('Claude');
    expect(p.meta.create_time).toBe('2026-12-03');
  });
  it('여러 역할 표기를 읽는다', () => {
    const p = parseSession('**You:**\n안녕\n### ChatGPT\n네\nUser: 한 줄\nAssistant: 답');
    expect(p.msgs.map((m) => [m.role, m.text])).toEqual([['user', '안녕'], ['ai', '네'], ['user', '한 줄'], ['ai', '답']]);
  });
  it('코드 블록 안의 역할 표기는 무시한다', () => {
    const p = parseSession('## User\n코드 봐줘\n```\n## Assistant\n```\n## Assistant\n봤어요');
    expect(p.msgs.length).toBe(2);
    expect(p.msgs[0].text).toContain('## Assistant');
  });
  it('역할 표시가 없으면 한 덩어리 + found 0', () => {
    const p = parseSession('그냥 글\n두 줄');
    expect(p.found).toBe(0);
    expect(p.msgs.length).toBe(1);
  });
});

describe('detect', () => {
  const msgs = parseSession(SAMPLE).msgs;
  it('학생 메시지에서만 찾고, 시발점은 제외', () => {
    const c = detect(msgs, [], ON);
    const texts = c.map((x) => x.text);
    expect(texts).toEqual(expect.arrayContaining(['존나', 'ㅅㅂ', '20231234', '010-0000-0000', 'student@example.com']));
    expect(texts).not.toContain('시발');
    expect(c.every((x) => msgs[x.msg].role === 'user')).toBe(true);
  });
  it('전화·이메일은 자동 가림, 욕설과 학번은 확인 필요', () => {
    const c = detect(msgs, [], ON);
    const n = counts(c, {}, msgs);
    expect(n.auto).toBe(2);
    expect(n.pending).toBe(3);
  });
  it('토글을 끄면 욕설·학번을 찾지 않는다', () => {
    const c = detect(msgs, [], { profanity: false, studentId: false });
    expect(c.map((x) => x.text)).toEqual(['010-0000-0000', 'student@example.com']);
  });
  it('순화어에 비속어가 있으면 확인 완료가 아니다', () => {
    const c = detect(msgs, [], ON).find((x) => x.text === '존나')!;
    expect(decOf(c, { [c.key]: { mode: 'soften', rep: '시발' } }).ok).toBe(false);
    expect(decOf(c, { [c.key]: { mode: 'soften', rep: '너무' } }).ok).toBe(true);
    expect(candLabel(c, { [c.key]: { mode: 'soften', rep: '너무' } })).toBe('너무');
  });
  it('직접 선택은 겹치는 자동 후보를 밀어낸다', () => {
    const i = msgs.findIndex((m) => m.text.includes('존나'));
    const s = msgs[i].text.indexOf('존나');
    const manual: Manual[] = [{ id: 1, msg: i, start: s, end: s + 2, text: '존나', mode: 'delete' }];
    const c = detect(msgs, manual, ON).filter((x) => x.msg === i && x.start === s);
    expect(c.length).toBe(1);
    expect(c[0].manual).toBe(true);
  });
  it('AI 응답에 남은 이메일을 잡고, 직접 가리면 사라진다', () => {
    const r = residual(msgs, []);
    expect(r.map((x) => x.text)).toEqual(['student@example.com']);
    const m: Manual[] = [{ id: 9, msg: r[0].msg, start: r[0].start, end: r[0].end, text: r[0].text, mode: 'mask' }];
    expect(residual(msgs, m)).toEqual([]);
  });
  it('firstPendingKey는 첫 미확인 후보', () => {
    const c = detect(msgs, [], ON);
    expect(c.find((x) => x.key === firstPendingKey(c, {}))!.text).toBe('존나');
  });
});

describe('output', () => {
  const msgs = parseSession(SAMPLE).msgs;
  const cands = detect(msgs, [], ON);
  const dec: Record<string, Dec> = {};
  cands.forEach((c) => {
    if (c.text === '존나') dec[c.key] = { mode: 'soften', rep: '너무' };
    if (c.text === 'ㅅㅂ') dec[c.key] = { mode: 'delete' };
    if (c.text === '20231234') dec[c.key] = { mode: 'mask' };
  });
  const base = { msgs, cands, dec, manual: [], meta: META, fileHash: 'ab'.repeat(32) };

  it('변경 표시함: 머리말과 {…} 표시', () => {
    const md = toMarkdown(buildDoc({ ...base, out: OUT() }));
    expect(md).toContain('cleaned_softened: 1');
    expect(md).toContain('cleaned_masked: 3');
    expect(md).toContain('cleaned_deleted: 1');
    expect(md).toContain('{순화: 너무}');
    expect(md).toContain('{가림: 개인정보}');
    expect(md).toContain('original_sha256: ' + 'ab'.repeat(32));
  });
  it('원문 욕설·개인정보가 결과에 남지 않는다 (AI 응답 제외)', () => {
    const md = toMarkdown(buildDoc({ ...base, out: OUT({ marks: 'hide' }) }));
    const userPart = md.split('## Assistant').map((x) => x.split('## User').slice(1).join('')).join('');
    for (const bad of ['존나', 'ㅅㅂ', '20231234', '010-0000-0000']) expect(md).not.toContain(bad);
    expect(userPart).not.toContain('student@example.com');
    expect(md).not.toContain('cleaned_by');
    expect(md).toContain('○○○');
  });
  it('삭제 후 공백이 겹치지 않는다', () => {
    const md = toMarkdown(buildDoc({ ...base, out: OUT({ marks: 'hide' }) }));
    expect(md).toContain('설명해봐 .');
  });
  it('제외한 메시지', () => {
    const m2 = msgs.map((m, i) => (i === 1 ? { ...m, excluded: true } : m));
    const show = toMarkdown(buildDoc({ ...base, msgs: m2, cands: detect(m2, [], ON), out: OUT() }));
    expect(show).toContain('{제외된 메시지}');
    const hide = toMarkdown(buildDoc({ ...base, msgs: m2, cands: detect(m2, [], ON), out: OUT({ marks: 'hide' }) }));
    expect(hide).not.toContain('형상은 개별 사물');
  });
  it('정리본을 다시 읽으면 역할과 머리말이 유지된다', () => {
    const p = parseSession(toMarkdown(buildDoc({ ...base, out: OUT() })));
    expect(p.msgs.filter((m) => m.role === 'user').length).toBe(3);
    expect(p.meta.service).toBe('Claude');
    expect(p.meta.date).toBe('2026-12-03');
  });
  it('PDF HTML은 글을 이스케이프한다', () => {
    const evil = parseSession('## User\n<img src=x onerror=alert(1)>').msgs;
    const h = toPaperHTML(buildDoc({ ...base, msgs: evil, cands: [], dec: {}, out: OUT() }));
    expect(h).not.toContain('<img');
    expect(h).toContain('&lt;img');
  });
  it('파일 이름 정리', () => {
    expect(safeName('a/b:c*?"<>|')).toBe('abc');
    expect(safeName('')).toBe('정리본');
    expect(defaultName('session.md')).toBe('session-정리본');
  });
});

/* ---------- 내보내기 파일 ---------- */
function zip(entries: { name: string; data: Buffer; deflate?: boolean }[]): ArrayBuffer {
  const locals: Buffer[] = [], centrals: Buffer[] = [];
  let off = 0;
  for (const e of entries) {
    const name = Buffer.from(e.name, 'utf8');
    const body = e.deflate ? deflateRawSync(e.data) : e.data;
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
  const all = Buffer.concat([...locals, cd, eo]);
  return all.buffer.slice(all.byteOffset, all.byteOffset + all.byteLength) as ArrayBuffer;
}

const claudeConvs = [
  { uuid: 'c1', name: '플라톤 과제', created_at: '2026-11-20T10:00:00Z', updated_at: '2026-11-21T10:00:00Z', chat_messages: [
    { sender: 'human', text: 'x', content: [{ type: 'text', text: '이데아론 정리해줘' }] },
    { sender: 'assistant', content: [{ type: 'tool_use', name: 'search' }, { type: 'text', text: '정리했습니다.' }] },
    { sender: 'human', text: '고마워', content: [] },
  ] },
  { uuid: 'c2', name: '여행 계획', created_at: '2026-11-25T09:00:00Z', updated_at: '2026-11-25T09:30:00Z', chat_messages: [
    { sender: 'human', content: [{ type: 'text', text: '부산' }] }, { sender: 'assistant', content: [{ type: 'text', text: '좋아요' }] },
  ] },
  { uuid: 'c3', name: '빈 대화', chat_messages: [] },
];
const t0 = Date.UTC(2026, 10, 15) / 1000;
const gptConvs = [{
  title: '알고리즘 숙제', create_time: t0, update_time: t0 + 100, current_node: 'a2',
  mapping: {
    root: { id: 'root', message: null, parent: null },
    sys: { parent: 'root', message: { author: { role: 'system' }, content: { parts: [''] }, metadata: { is_visually_hidden_from_conversation: true } } },
    u1: { parent: 'sys', message: { author: { role: 'user' }, content: { parts: ['퀵정렬 설명해줘'] } } },
    a1: { parent: 'u1', message: { author: { role: 'assistant' }, content: { parts: ['예전 답변'] } } },
    a1b: { parent: 'u1', message: { author: { role: 'assistant' }, content: { parts: ['다시 만든 답변'] } } },
    u2: { parent: 'a1b', message: { author: { role: 'user' }, content: { parts: [{ asset_pointer: 'x' }, '그림 보고 예시 줘'] } } },
    t1: { parent: 'u2', message: { author: { role: 'tool' }, content: { parts: ['도구 출력'] } } },
    a2: { parent: 't1', message: { author: { role: 'assistant' }, content: { parts: ['예시입니다'] } } },
  },
}];

describe('exportFile', () => {
  it('Claude: 빈 대화 제외, 최근 순, 도구 블록 제외, content 없으면 text', () => {
    const l = parseExport(JSON.stringify(claudeConvs))!;
    expect(l.map((c) => c.title)).toEqual(['여행 계획', '플라톤 과제']);
    expect(l[1].msgs.map((m) => m.text)).toEqual(['이데아론 정리해줘', '정리했습니다.', '고마워']);
    expect(l[1].created).toBe('2026-11-20');
  });
  it('ChatGPT: 현재 가지만, 시스템·도구 제외', () => {
    const l = parseExport(JSON.stringify(gptConvs))!;
    expect(l[0].msgs.map((m) => [m.role, m.text])).toEqual([
      ['user', '퀵정렬 설명해줘'], ['ai', '다시 만든 답변'], ['user', '그림 보고 예시 줘'], ['ai', '예시입니다'],
    ]);
    expect(l[0].created).toBe('2026-11-15');
  });
  it('내보내기 형식이 아니면 null', () => {
    expect(parseExport('{"a":1}')).toBeNull();
    expect(parseExport('not json')).toBeNull();
  });
  it('ZIP: 무압축·압축·하위 폴더', async () => {
    const data = Buffer.from(JSON.stringify(claudeConvs));
    const a = await unzipFind(zip([{ name: 'x/conversations.json', data }]), /(^|\/)conversations\.json$/i);
    expect(new TextDecoder().decode(a!)).toBe(data.toString());
    const b = await unzipFind(zip([{ name: 'u.json', data: Buffer.from('{}') }, { name: 'conversations.json', data, deflate: true }]), /(^|\/)conversations\.json$/i);
    expect(new TextDecoder().decode(b!)).toBe(data.toString());
  });
  it('ZIP: 파일 없음 → null, 깨진 파일 → 안내 오류', async () => {
    expect(await unzipFind(zip([{ name: 'readme.txt', data: Buffer.from('hi') }]), /conversations\.json$/)).toBeNull();
    const bad = new TextEncoder().encode('not a zip').buffer as ArrayBuffer;
    await expect(unzipFind(bad, /x/)).rejects.toBeInstanceOf(UserFacingError);
  });
});

describe('삭제는 진짜로 지운다', () => {
  const msgs = parseSession('## User\n왜 시발 초기 렌더링이 csr이 더빠른거아니야??\n## Assistant\n아닙니다.').msgs;
  const cands = detect(msgs, [], ON);
  const dec: Record<string, Dec> = { [cands[0].key]: { mode: 'delete' } };
  for (const marks of ['show', 'hide'] as const) {
    it(`변경 표시 ${marks}: 단어가 사라지고 띄어쓰기가 한 칸`, () => {
      const md = toMarkdown(buildDoc({ msgs, cands, dec, manual: [], meta: META, fileHash: '', out: OUT({ marks }) }));
      expect(md).toContain('왜 초기 렌더링이');
      expect(md).not.toContain('시발');
      expect(md).not.toContain('{삭제}');
      expect(md).not.toContain('삭제');
    });
  }
  it('욕설 처리 방법에 가림이 없다', () => {
    expect(cands[0].allow).toEqual(['keep', 'soften', 'delete']);
  });
});

describe('정리된 대화 복사(평범한 글)', () => {
  it('학생/AI 이름을 붙이고, 지운 말·제외한 메시지는 빠진다', () => {
    const msgs = parseSession('## User\n왜 시발 느려?\n## Assistant\n이유는 이렇습니다.\n## User\n고마워').msgs;
    msgs[2].excluded = true;
    const cands = detect(msgs, [], ON);
    const dec: Record<string, Dec> = { [cands[0].key]: { mode: 'delete' } };
    const t = toPlainChat(buildDoc({ msgs, cands, dec, manual: [], meta: META, fileHash: '', out: OUT({ marks: 'hide' }) }));
    expect(t).toBe('학생: 왜 느려?\n\nClaude: 이유는 이렇습니다.\n');
  });
});

describe('메시지 전체 삭제', () => {
  it('빈 말풍선을 남기지 않는다', () => {
    const msgs = parseSession('## User\n지울 말\n\n## Assistant\n답변').msgs;
    const manual = [{ id: 1, msg: 0, start: 0, end: msgs[0].text.length, text: msgs[0].text, mode: 'delete' as const }];
    const cands = detect(msgs, manual, { profanity: true, studentId: true });
    const doc = buildDoc({ msgs, cands, dec: {}, manual, meta: {}, fileHash: '', out: { marks: 'show', includeHash: false, format: 'pdf' } } as never);
    expect(doc.blocks.map((b) => b.role)).toEqual(['ai']);
  });
});
