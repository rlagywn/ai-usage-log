import type { ExportConv, Msg } from './types';

/* 공식 데이터 내보내기 파일(Claude, ChatGPT)을 읽는다. 전부 브라우저 안에서 처리한다. */

export class UserFacingError extends Error {
  userMsg: string;
  constructor(userMsg: string) {
    super(userMsg);
    this.userMsg = userMsg;
  }
}

async function inflateRaw(data: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream === 'undefined') {
    throw new UserFacingError('이 브라우저는 압축을 풀지 못해요. 압축을 풀어 conversations.json만 올려 주세요.');
  }
  const ds = new DecompressionStream('deflate-raw');
  const wr = ds.writable.getWriter();
  const rd = ds.readable.getReader();
  wr.write(data as Uint8Array<ArrayBuffer>).catch(() => {});
  wr.close().catch(() => {});
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const r = await rd.read();
    if (r.done) break;
    chunks.push(r.value);
    total += r.value.length;
  }
  const out = new Uint8Array(total);
  let o = 0;
  for (const c of chunks) { out.set(c, o); o += c.length; }
  return out;
}

/** ZIP 안에서 이름이 re와 맞는 첫 파일을 꺼낸다. 없으면 null. ZIP64는 지원하지 않는다. */
export async function unzipFind(buf: ArrayBuffer, re: RegExp): Promise<Uint8Array | null> {
  const dv = new DataView(buf), n = buf.byteLength;
  let eocd = -1;
  for (let i = n - 22; i >= Math.max(0, n - 22 - 65535); i--) {
    if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new UserFacingError('압축 파일 형식을 읽지 못했어요. 압축을 풀어 conversations.json만 올려 주세요.');
  const count = dv.getUint16(eocd + 10, true);
  let off = dv.getUint32(eocd + 16, true);
  if (off === 0xffffffff || count === 0xffff) {
    throw new UserFacingError('아주 큰 압축 파일(ZIP64)은 아직 못 열어요. 압축을 풀어 conversations.json만 올려 주세요.');
  }
  const dec = new TextDecoder('utf-8');
  for (let k = 0; k < count; k++) {
    if (dv.getUint32(off, true) !== 0x02014b50) break;
    const method = dv.getUint16(off + 10, true), csize = dv.getUint32(off + 20, true);
    const nlen = dv.getUint16(off + 28, true), xlen = dv.getUint16(off + 30, true), clen = dv.getUint16(off + 32, true);
    const loff = dv.getUint32(off + 42, true);
    const name = dec.decode(new Uint8Array(buf, off + 46, nlen));
    off += 46 + nlen + xlen + clen;
    if (!re.test(name)) continue;
    const start = loff + 30 + dv.getUint16(loff + 26, true) + dv.getUint16(loff + 28, true);
    const data = new Uint8Array(buf, start, csize);
    if (method === 0) return data;
    if (method !== 8) throw new UserFacingError('이 압축 방식은 아직 못 열어요. 압축을 풀어 conversations.json만 올려 주세요.');
    return inflateRaw(data);
  }
  return null;
}

function isoDay(v: unknown): string {
  if (v == null || v === '') return '';
  const d = typeof v === 'number' ? new Date(v * 1000) : new Date(String(v));
  return isNaN(d.getTime()) ? '' : d.toISOString().slice(0, 10);
}

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);

function claudeText(m: Obj): string {
  const parts: string[] = [];
  if (Array.isArray(m.content)) {
    m.content.forEach((c) => {
      if (isObj(c) && c.type === 'text' && typeof c.text === 'string' && c.text.trim()) parts.push(c.text);
    });
  }
  const t = parts.length ? parts.join('\n\n') : typeof m.text === 'string' ? m.text : '';
  return t.trim();
}

function fromClaude(c: Obj): ExportConv {
  const list = Array.isArray(c.chat_messages) ? c.chat_messages : [];
  const msgs: Msg[] = list
    .filter(isObj)
    .map((m): Msg => {
      const role = m.sender === 'human' ? 'user' : 'ai';
      return { role, label: role === 'user' ? 'Human' : 'Assistant', text: claudeText(m), excluded: false };
    })
    .filter((m) => m.text !== '');
  return {
    service: 'Claude', id: String(c.uuid || ''), title: String(c.name || '(제목 없음)'),
    created: isoDay(c.created_at), updated: String(c.updated_at || c.created_at || ''), msgs,
  };
}

function fromChatGPT(c: Obj): ExportConv {
  const map = (isObj(c.mapping) ? c.mapping : {}) as Record<string, Obj>;
  const chain: Obj[] = [];
  let id = c.current_node as string | undefined;
  let guard = 0;
  while (id && map[id] && guard++ < 100000) { chain.push(map[id]); id = map[id].parent as string | undefined; }
  chain.reverse();
  const msgs: Msg[] = [];
  chain.forEach((node) => {
    const m = node.message;
    if (!isObj(m) || !isObj(m.author)) return;
    const r = m.author.role;
    if (r !== 'user' && r !== 'assistant') return;
    if (isObj(m.metadata) && m.metadata.is_visually_hidden_from_conversation) return;
    const ct = isObj(m.content) ? m.content : {};
    const parts: unknown[] = Array.isArray(ct.parts) ? ct.parts : typeof ct.text === 'string' ? [ct.text] : [];
    const text = parts.filter((x): x is string => typeof x === 'string').join('\n\n').trim();
    if (!text) return;
    msgs.push({ role: r === 'user' ? 'user' : 'ai', label: r === 'user' ? 'User' : 'ChatGPT', text, excluded: false });
  });
  return {
    service: 'ChatGPT', id: String(c.id || c.conversation_id || ''), title: String(c.title || '(제목 없음)'),
    created: isoDay(c.create_time),
    updated: typeof c.update_time === 'number' ? new Date(c.update_time * 1000).toISOString() : '',
    msgs,
  };
}

/** conversations.json 글을 대화 목록으로. 내보내기 형식이 아니면 null. 최근 대화가 앞. */
export function parseExport(text: string): ExportConv[] | null {
  let data: unknown;
  try { data = JSON.parse(text); } catch { return null; }
  if (isObj(data) && Array.isArray(data.conversations)) data = data.conversations;
  if (!Array.isArray(data)) return null;
  const out: ExportConv[] = [];
  data.forEach((c) => {
    if (!isObj(c)) return;
    const conv = Array.isArray(c.chat_messages) ? fromClaude(c) : c.mapping ? fromChatGPT(c) : null;
    if (conv && conv.msgs.length) out.push(conv);
  });
  out.sort((a, b) => String(b.updated).localeCompare(String(a.updated)));
  return out;
}
