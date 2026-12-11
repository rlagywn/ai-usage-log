import { decOf, counts, msgCounts } from './detect';
import type { Cand, Dec, DecView, Doc, Manual, Meta, Msg, OutOpts } from './types';

export function esc(s: string): string {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);
}

function replFor(c: Cand, d: DecView, show: boolean): string {
  if (d.mode === 'keep') return c.text;
  if (d.mode === 'mask') return show ? (c.manual ? '{가림}' : '{가림: ' + c.cat.replace(/\(.*\)/, '') + '}') : '○○○';
  // 삭제는 표시 여부와 상관없이 글자를 지운다. 몇 건 지웠는지는 머리말(cleaned_deleted)에 남는다.
  if (d.mode === 'delete') return '';
  return show ? '{순화: ' + d.rep + '}' : d.rep || '';
}

export function textFor(msgs: Msg[], cands: Cand[], dec: Record<string, Dec>, i: number, show: boolean): string {
  const m = msgs[i];
  let out = '', pos = 0;
  cands.forEach((c) => {
    if (c.msg !== i) return;
    const d = decOf(c, dec);
    out += m.text.slice(pos, c.start);
    const r = d.ok ? replFor(c, d, show) : c.text;
    pos = c.end;
    // 지운 자리 앞뒤 띄어쓰기가 두 칸이 되지 않게 한 칸만 남긴다
    if (r === '' && / $/.test(out) && m.text.charAt(c.end) === ' ') pos = c.end + 1;
    out += r;
  });
  return out + m.text.slice(pos);
}

export interface DocInput {
  msgs: Msg[];
  cands: Cand[];
  dec: Record<string, Dec>;
  manual: Manual[];
  meta: Meta;
  out: OutOpts;
  fileHash: string;
}

export function buildDoc(s: DocInput): Doc {
  const show = s.out.marks === 'show';
  const n = counts(s.cands, s.dec, s.msgs), mc = msgCounts(s.msgs);
  const blocks: Doc['blocks'] = [];
  s.msgs.forEach((m, i) => {
    if (m.excluded) { if (show) blocks.push({ role: m.role, text: '{제외된 메시지}' }); return; }
    const text = textFor(s.msgs, s.cands, s.dec, i, show);
    if (!text.trim()) return; // 메시지 전체를 삭제했으면 빈 말풍선을 남기지 않는다
    blocks.push({ role: m.role, text });
  });
  return {
    show,
    title: 'AI 대화 기록 (정리본)',
    meta: {
      service: s.meta.service, model: s.meta.model, date: s.meta.date,
      hash: show && s.out.includeHash && s.fileHash ? s.fileHash : '',
    },
    summary: { soften: n.soften, mask: n.mask, del: n.del, excluded: mc.x, aiEdits: n.aiEdits },
    blocks,
  };
}

export function toMarkdown(doc: Doc): string {
  const L: string[] = [];
  if (doc.show) {
    L.push('---', 'cleaned_by: AI 활용 기록장 (가칭)');
    if (doc.meta.service) L.push('service: ' + doc.meta.service);
    if (doc.meta.model) L.push('model: ' + doc.meta.model);
    if (doc.meta.date) L.push('date: ' + doc.meta.date);
    if (doc.meta.hash) L.push('original_sha256: ' + doc.meta.hash);
    L.push(
      'cleaned_softened: ' + doc.summary.soften, 'cleaned_masked: ' + doc.summary.mask,
      'cleaned_deleted: ' + doc.summary.del, 'cleaned_excluded: ' + doc.summary.excluded,
    );
    if (doc.summary.aiEdits) L.push('cleaned_ai_response_edits: ' + doc.summary.aiEdits);
    L.push('---', '');
  }
  doc.blocks.forEach((b) => { L.push('## ' + (b.role === 'user' ? 'User' : 'Assistant'), '', b.text, ''); });
  return L.join('\n').replace(/\n+$/, '\n');
}

function chgHTML(t: string): string {
  return esc(t).replace(/\{(가림|순화|삭제|제외)([^}]*)\}/g, '<span class="chg">{$1$2}</span>');
}

/**
 * PDF 미리보기 스타일(실제 PDF는 lib/pdfDoc.tsx가 같은 모양으로 만든다). 앱의 대화창 모양을 그대로 옮긴다.
 * 모든 선택자는 .pdoc 안에만 걸린다. 배경색이 인쇄에서 빠지지 않게 print-color-adjust를 켠다.
 */
export const PAPER_CSS = [
  '.pdoc{--ink:#151514;--ink2:#2E2D2A;--muted:#6A6862;--faint:#A3A099;--line:#E3E0D9;--bubble:#ECEAE4;--mark:#F6E3A1;',
  'font-family:"Noto Sans KR","Apple SD Gothic Neo","Malgun Gothic",sans-serif;color:var(--ink2);font-size:10.5pt;line-height:1.75;',
  '-webkit-print-color-adjust:exact;print-color-adjust:exact;word-break:keep-all;overflow-wrap:anywhere}',
  '.pdoc .ph{display:flex;align-items:center;gap:10px;padding:0 0 12px;border-bottom:1px solid var(--line)}',
  '.pdoc .pill{border:1px solid var(--line);background:#F4F3EF;border-radius:999px;padding:1px 9px;font-size:8.5pt;color:var(--muted);white-space:nowrap}',
  '.pdoc .pt{flex:1;text-align:center;font-weight:700;font-size:12pt;color:var(--ink)}',
  '.pdoc .pc{font-size:8.5pt;color:var(--muted);white-space:nowrap}',
  '.pdoc .chat{display:flex;flex-direction:column;gap:16px;padding:18px 0 6px}',
  '.pdoc .me{display:flex;justify-content:flex-end;break-inside:avoid-page}',
  '.pdoc .bubble{max-width:82%;background:var(--bubble);color:var(--ink);border-radius:16px 16px 5px 16px;padding:8px 13px;white-space:pre-wrap}',
  '.pdoc .ai{display:flex;gap:10px;align-items:flex-start}',
  '.pdoc .av{flex:none;width:24px;height:24px;border-radius:50%;background:var(--ink);color:var(--mark);display:flex;align-items:center;justify-content:center;margin-top:2px}',
  '.pdoc .av svg{width:12px;height:12px;fill:currentColor}',
  '.pdoc .who{font-size:8pt;font-weight:500;color:var(--muted);margin-bottom:2px}',
  '.pdoc .txt-wrap{flex:1;min-width:0}',
  '.pdoc .txt{white-space:pre-wrap;min-width:0}',
  '.pdoc .ex{font-size:8.5pt;color:var(--faint)}',
  '.pdoc .me .ex{text-align:right}',
  '.pdoc .chg{background:var(--mark);border-radius:3px;padding:0 3px;font-size:.92em;color:var(--ink)}',
  '.pdoc .pf{margin-top:14px;padding-top:10px;border-top:1px solid var(--line);font-size:8pt;color:var(--faint);display:flex;justify-content:space-between;gap:12px}',
].join('');

const STAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l1.8 4.9L19 9.7l-4.2 3.2L16.2 18 12 15.1 7.8 18l1.4-5.1L5 9.7l5.2-1.8z"/></svg>';

/** PDF 미리보기와 인쇄에 같이 쓰는 HTML(대화창 모양). 모든 글은 esc로 막는다. */
export function toPaperHTML(doc: Doc): string {
  const metaLine = [doc.meta.service, doc.meta.model, doc.meta.date].filter(Boolean).join(' · ');
  let h = '<div class="pdoc"><div class="ph"><span class="pill">' + esc(doc.meta.service || '대화') + '</span>' +
    '<div class="pt">' + esc(doc.title) + '</div><span class="pc">메시지 ' + doc.blocks.length + '개</span></div>';
  h += '<div class="chat">';
  doc.blocks.forEach((b) => {
    const excluded = b.text === '{제외된 메시지}';
    if (b.role === 'user') {
      h += '<div class="me">' + (excluded ? '<div class="ex">제외된 메시지</div>' : '<div class="bubble">' + chgHTML(b.text) + '</div>') + '</div>';
    } else {
      h += '<div class="ai"><div class="av">' + STAR + '</div><div class="txt-wrap"><div class="who">' + esc(doc.meta.service || 'AI') + '</div>' +
        (excluded ? '<div class="ex">제외된 메시지</div>' : '<div class="txt">' + chgHTML(b.text) + '</div>') + '</div></div>';
    }
  });
  h += '</div>' + (metaLine ? '<div class="pf"><span>' + esc(metaLine) + '</span></div>' : '') + '</div>';
  return h;
}

/** 정리된 대화를 그대로 붙여넣을 수 있는 평범한 글로. "학생: …", "Claude: …" 순서 */
export function toPlainChat(doc: Doc): string {
  const ai = doc.meta.service || 'AI';
  return doc.blocks
    .filter((b) => b.text !== '{제외된 메시지}')
    .map((b) => (b.role === 'user' ? '학생' : ai) + ': ' + b.text)
    .join('\n\n') + '\n';
}

export function safeName(n: string): string {
  return (n || '정리본').replace(/[\\/:*?"<>|\r\n]+/g, '').trim().slice(0, 80) || '정리본';
}

export function defaultName(fileName: string): string {
  return (fileName || 'session').replace(/\.[^.]+$/, '') + '-정리본';
}
