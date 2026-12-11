import { splitPlainChat, stripJunk } from './chatCopy';
import type { Msg, Parsed, Role } from './types';

/* 파서 v0: 역할 제목(## User, ### ChatGPT, **You:**, User: …)으로 메시지를 나눈다. 코드 블록 안은 무시한다. */
const ROLE_WORDS = 'User|You|Human|Me|사용자|나|Assistant|ChatGPT|Claude|Gemini|AI|Model|Bot|GPT';
const HEAD_RE = new RegExp(
  '^\\s{0,3}(?:#{1,6}\\s*)?(?:\\*\\*)?\\s*(' + ROLE_WORDS + ')\\s*(?:\\*\\*)?\\s*[:：]?\\s*(?:\\*\\*)?\\s*$',
  'i',
);
const INLINE_RE = /^\s*(?:\*\*)?(User|You|Human|Assistant|ChatGPT|Claude|Gemini)(?:\*\*)?\s*[:：]\s*(?:\*\*)?\s*(\S.*)$/i;
const USER_NAMES = ['user', 'you', 'human', 'me', '사용자', '나'];

function cls(n: string): Role {
  return USER_NAMES.indexOf(n.toLowerCase()) >= 0 ? 'user' : 'ai';
}

/* ChatGPT 화면을 통째로 복사하면 들어오는 숨은 제목 */
const SAID_RE = /^\s*(나의 말|You said|ChatGPT의 말|ChatGPT said|Claude의 말|Claude said|Gemini의 말|Gemini said)\s*[:：]\s*$/i;

function matchRole(line: string): { label: string; role: Role; rest: string } | null {
  const said = line.match(SAID_RE);
  if (said) return { label: said[1], role: /^(나의 말|You said)$/i.test(said[1]) ? 'user' : 'ai', rest: '' };
  let m = line.match(HEAD_RE);
  if (m && /[#*:：]/.test(line)) return { label: m[1], role: cls(m[1]), rest: '' };
  m = line.match(INLINE_RE);
  if (m) return { label: m[1], role: cls(m[1]), rest: m[2] };
  return null;
}

export function parseSession(raw: string): Parsed {
  const cleaned = stripJunk(raw.replace(/\r\n?/g, '\n'));
  let text = cleaned.text;
  const meta: Record<string, string> = {};
  const fm = text.match(/^---\n([\s\S]*?)\n---\n?/);
  if (fm) {
    fm[1].split('\n').forEach((l) => {
      const m = l.match(/^([\w가-힣_]+)\s*:\s*(.*)$/);
      if (m) meta[m[1].toLowerCase()] = m[2].trim();
    });
    text = text.slice(fm[0].length);
  }
  type Work = { role: Role; label: string; lines: string[] };
  const work: Work[] = [];
  let cur: Work | null = null;
  let fence = false;
  let found = 0;
  text.split('\n').forEach((line) => {
    if (/^\s*(```|~~~)/.test(line)) fence = !fence;
    const r = fence ? null : matchRole(line);
    if (r) {
      found++;
      cur = { role: r.role, label: r.label, lines: [] };
      if (r.rest) cur.lines.push(r.rest);
      work.push(cur);
      return;
    }
    if (!cur) {
      if (line.trim() === '') return;
      cur = { role: 'user', label: '(구분 없음)', lines: [] };
      work.push(cur);
    }
    cur.lines.push(line);
  });
  const msgs: Msg[] = work
    .map((w) => ({ role: w.role, label: w.label, text: w.lines.join('\n').trim(), excluded: false }))
    .filter((m) => m.text !== '');
  if (!meta.service && cleaned.service) meta.service = cleaned.service;
  // 역할 표시가 하나도 없으면(대화창 통째 복사) 말투·문단으로 추정해 나눈다
  if (found === 0) {
    const guessed = splitPlainChat(text);
    if (guessed.length >= 2) return { msgs: guessed, meta, found, guessed: true, junk: cleaned.removed };
  }
  return { msgs, meta, found, junk: cleaned.removed };
}
