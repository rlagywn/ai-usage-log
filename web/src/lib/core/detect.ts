import { DICT, hasBanned, profanityEntry } from './dict';
import type { Cand, Counts, Dec, DecView, DetectOn, DictEntry, Manual, Msg, Residual } from './types';

export function overlaps(a: { start: number; end: number }, b: { start: number; end: number }): boolean {
  return a.start < b.end && b.start < a.end;
}

/** 서버 욕설 탐지 결과 한 칸 */
export interface ProfSpan { start: number; end: number; text: string; label?: string; sug: string[] }

/**
 * 학생 메시지에서 후보를 찾고, 직접 선택한 구간을 합친다.
 * profanityFor가 그 글의 서버 탐지 결과를 주면 욕설은 그걸 쓰고, 없으면 dict의 기본 욕설 규칙을 쓴다.
 * 개인정보(전화·이메일·주민번호·학번)는 항상 dict 규칙으로 브라우저에서 찾는다.
 * AI 응답은 자동으로 훑지 않는다(직접 선택만 반영).
 */
export function detect(
  msgs: Msg[], manual: Manual[], detectOn: DetectOn, dict: DictEntry[] = DICT,
  profanityFor?: (text: string) => ProfSpan[] | undefined,
): Cand[] {
  const out: Cand[] = [];
  msgs.forEach((m, i) => {
    if (m.excluded) return;
    const manuals = manual.filter((x) => x.msg === i);
    if (m.role === 'user') {
      const found: { start: number; end: number; text: string; d: DictEntry }[] = [];
      const server = detectOn.profanity && profanityFor ? profanityFor(m.text) : undefined;
      if (server) server.forEach((p) => found.push({ start: p.start, end: p.end, text: m.text.slice(p.start, p.end), d: profanityEntry(/x/g, p.sug) }));
      dict.forEach((d) => {
        if (d.grp === 'profanity' && (!detectOn.profanity || server)) return;
        if (d.grp === 'studentId' && !detectOn.studentId) return;
        const re = new RegExp(d.re.source, d.re.flags);
        let x: RegExpExecArray | null;
        while ((x = re.exec(m.text))) {
          found.push({ start: x.index, end: x.index + x[0].length, text: x[0], d });
          if (x[0].length === 0) re.lastIndex++;
        }
      });
      found.sort((a, b) => a.start - b.start || b.end - a.end);
      let last = -1;
      found.forEach((f) => {
        if (f.start < last) return;
        if (manuals.some((mm) => overlaps(f, mm))) return;
        out.push({
          msg: i, start: f.start, end: f.end, text: f.text, cat: f.d.cat, sug: f.d.sug, allow: f.d.allow,
          auto: !!f.d.auto, manual: false, key: i + ':' + f.start + ':' + f.text,
        });
        last = f.end;
      });
    }
    manuals.forEach((mm) => {
      out.push({
        msg: i, start: mm.start, end: mm.end, text: mm.text, cat: '직접 선택', sug: [], allow: ['mask', 'delete'],
        auto: false, manual: true, mid: mm.id, mode: mm.mode, key: 'm' + mm.id,
      });
    });
  });
  out.sort((a, b) => a.msg - b.msg || a.start - b.start);
  return out;
}

export function decOf(c: Cand, dec: Record<string, Dec>): DecView {
  if (c.manual) return { mode: c.mode, ok: true };
  if (c.auto) return { mode: 'mask', ok: true };
  const d = dec[c.key] || {};
  const ok = !!d.mode && (d.mode !== 'soften' || (!!d.rep && !hasBanned(d.rep)));
  return { mode: d.mode, rep: d.rep, custom: d.custom, ok };
}

export function firstPendingKey(cands: Cand[], dec: Record<string, Dec>): string | null {
  for (const c of cands) if (!decOf(c, dec).ok) return c.key;
  return cands.length ? cands[0].key : null;
}

export function counts(cands: Cand[], dec: Record<string, Dec>, msgs: Msg[]): Counts {
  const n: Counts = { pending: 0, soften: 0, mask: 0, keep: 0, del: 0, custom: 0, auto: 0, manual: 0, aiEdits: 0 };
  cands.forEach((c) => {
    const d = decOf(c, dec);
    if (!d.ok) { n.pending++; return; }
    if (d.mode === 'delete') n.del++;
    else if (d.mode) n[d.mode]++;
    if (c.auto) n.auto++;
    if (c.manual) { n.manual++; if (msgs[c.msg].role !== 'user') n.aiEdits++; }
    if (d.mode === 'soften' && d.custom) n.custom++;
  });
  return n;
}

export function msgCounts(msgs: Msg[]): { u: number; a: number; x: number } {
  let u = 0, a = 0, x = 0;
  msgs.forEach((m) => { if (m.excluded) x++; else if (m.role === 'user') u++; else a++; });
  return { u, a, x };
}

export function candLabel(c: Cand, dec: Record<string, Dec>): string {
  const d = decOf(c, dec);
  if (!d.ok || d.mode === 'keep') return c.text;
  if (d.mode === 'mask') return '가림';
  if (d.mode === 'delete') return '삭제';
  return d.rep || '';
}

/** AI 응답에 남은 개인정보 형식(전화·이메일·주민번호). 직접 가린 구간은 뺀다. */
export function residual(msgs: Msg[], manual: Manual[]): Residual[] {
  const out: Residual[] = [];
  msgs.forEach((m, i) => {
    if (m.excluded || m.role === 'user') return;
    const found: Residual[] = [];
    DICT.forEach((d) => {
      if (!(d.grp === 'phone' || d.grp === 'email' || d.grp === 'rrn')) return;
      const re = new RegExp(d.re.source, d.re.flags);
      let x: RegExpExecArray | null;
      while ((x = re.exec(m.text))) found.push({ msg: i, start: x.index, end: x.index + x[0].length, text: x[0], kind: d.cat });
    });
    found.forEach((f) => {
      const covered = manual.some((mm) => mm.msg === i && overlaps(f, mm));
      if (!covered) out.push(f);
    });
  });
  return out;
}
