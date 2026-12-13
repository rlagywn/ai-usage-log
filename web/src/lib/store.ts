'use client';

import { useSyncExternalStore } from 'react';
import { counts, detect, firstPendingKey, msgCounts, residual, type ProfSpan } from './core/detect';
import { DICT, MODE_LABEL, hasBanned } from './core/dict';
import { parseExport, unzipFind, UserFacingError } from './core/exportFile';
import { buildDoc, defaultName, safeName, toPlainChat } from './core/output';
import { parseSession } from './core/parser';
import { SAMPLE } from './core/sample';
import type { Cand, Dec, DetectOn, ExportConv, Manual, ManualMode, Meta, Mode, Msg, OutOpts, Parsed } from './core/types';

export type SvcTab = 'claude' | 'chatgpt' | 'gemini';
export type InputTab = 'paste' | 'file';
export interface PendingSel { msg: number; start: number; end: number; text: string }

export interface State {
  step: 1 | 2 | 3 | 4;
  maxStep: number;
  svcTab: SvcTab;
  parsed: boolean;
  fileName: string;
  fileSize: number;
  fileHash: string;
  msgs: Msg[];
  found: number;
  /** 역할 표시 없이 말투·문단으로 추정해 나눴는지 */
  guessed: boolean;
  /** 지운 화면 글자 줄 수 */
  junk: number;
  meta: Meta;
  detectOn: DetectOn;
  dec: Record<string, Dec>;
  manual: Manual[];
  mid: number;
  cands: Cand[];
  selKey: string | null;
  pendingSel: PendingSel | null;
  selMsg: string;
  out: OutOpts;
  done: { name: string; format: 'md' | 'pdf' } | null;
  /** PDF를 만드는 중 */
  exporting: boolean;
  /** 정리된 대화를 복사했음(버튼에 잠깐 표시) */
  copied: boolean;
  err: string;
  picker: ExportConv[] | null;
  pickQ: string;
  pickFile: string;
  /** 붙여넣기 칸의 글(첫 화면) */
  draft: string;
  inputTab: InputTab;
  /** 스크린리더 알림 */
  live: string;
  /** 다음 렌더 뒤 단계 제목으로 포커스 */
  focusTitle: boolean;
  /** 다음 렌더 뒤 이 후보로 스크롤 */
  scrollKey: string | null;
  /** 다음 렌더 뒤 수정 사항의 고른 항목으로 스크롤 */
  scrollEditor: boolean;
}

export const MAX_BYTES = 5 * 1024 * 1024;
export const MAX_EXPORT = 300 * 1024 * 1024;
/** 붙여넣기 최대 글자 수 */
export const MAX_PASTE = 200_000;

function fresh(svcTab: SvcTab = 'claude'): State {
  return {
    step: 1, maxStep: 1, svcTab, parsed: false, fileName: '', fileSize: 0, fileHash: '',
    msgs: [], found: 0, guessed: false, junk: 0, meta: { service: '', model: '', date: '', fromFile: {} },
    detectOn: { profanity: true, studentId: true }, dec: {}, manual: [], mid: 1, cands: [],
    selKey: null, pendingSel: null, selMsg: '',
    out: { format: 'pdf', marks: 'show', includeHash: true, name: '' }, done: null, exporting: false, copied: false, err: '',
    picker: null, pickQ: '', pickFile: '', draft: '', inputTab: 'paste', live: '', focusTitle: false, scrollKey: null, scrollEditor: false,
  };
}

function toHex(buf: ArrayBuffer): string {
  return Array.from(new Uint8Array(buf), (b) => ('0' + b.toString(16)).slice(-2)).join('');
}
async function hashBytes(bytes: BufferSource): Promise<string> {
  try { return toHex(await crypto.subtle.digest('SHA-256', bytes)); } catch { return ''; }
}

class CleanerStore {
  S: State = fresh();
  /**
   * 서버 욕설 탐지 결과. 글 → 찾은 욕설 위치. 서버를 못 쓰면 앱에 든 기본 규칙으로 찾는다.
   * 서버에는 학생 메시지 글만 보내고, 서버는 검사만 하고 저장하지 않는다.
   */
  private prof = new Map<string, ProfSpan[]>();
  private profPending = new Set<string>();
  /** 'server': 서버 엔진으로 찾음, 'checking': 서버 검사 중, 'local': 서버를 못 써 기본 규칙으로 찾음 */
  detectSource: 'server' | 'checking' | 'local' = 'local';
  profanityFor = (text: string) => this.prof.get(text);
  private async serverDetect() {
    const S = this.S;
    const need = Array.from(new Set(S.msgs.filter((m) => m.role === 'user' && !m.excluded).map((m) => m.text)))
      .filter((t) => !this.prof.has(t) && !this.profPending.has(t));
    if (!need.length) return;
    need.forEach((t) => this.profPending.add(t));
    this.detectSource = 'checking';
    try {
      const results = await detectOnServer(need);
      need.forEach((t, i) => this.prof.set(t, results[i]));
      this.detectSource = 'server';
    } catch {
      this.detectSource = 'local';
    } finally {
      need.forEach((t) => this.profPending.delete(t));
    }
    if (this.S === S && S.parsed) { this.redetect(); this.emit(); }
  }
  /** "놓친 욕설" 제보: 단어 하나만 보낸다 */
  async report(word: string, kind: 'missed' | 'wrong' = 'missed'): Promise<{ ok: boolean; message: string }> {
    try {
      const res = await fetch('/api/reports', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ word, kind }) });
      const data = (await res.json().catch(() => ({}))) as { error?: string; duplicate?: boolean };
      if (!res.ok) return { ok: false, message: data.error || '보내지 못했어요.' };
      return { ok: true, message: data.duplicate ? '이미 들어온 제보예요. 고마워요!' : '고마워요! 탐지 엔진을 고칠 때 참고할게요.' };
    } catch {
      return { ok: false, message: '서버에 연결하지 못했어요. 잠시 뒤에 다시 보내 주세요.' };
    }
  }
  private version = 0;
  private listeners = new Set<() => void>();

  subscribe = (fn: () => void) => { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; };
  getSnapshot = () => this.version;
  private emit() { this.version++; this.listeners.forEach((fn) => fn()); }

  announce(t: string) { this.S.live = t; }

  /* ---------- 파생 값 ---------- */
  counts() { return counts(this.S.cands, this.S.dec, this.S.msgs); }
  msgCounts() { return msgCounts(this.S.msgs); }
  residual() { return residual(this.S.msgs, this.S.manual); }
  doc() { return buildDoc(this.S); }
  selCand(): Cand | null { return this.S.cands.find((c) => c.key === this.S.selKey) || null; }

  private redetect() {
    const S = this.S;
    S.cands = detect(S.msgs, S.manual, S.detectOn, DICT, this.profanityFor);
    if (!S.cands.some((c) => c.key === S.selKey)) S.selKey = firstPendingKey(S.cands, S.dec);
    // 서버에서 아직 검사하지 않은 학생 메시지가 있으면 검사를 맡긴다(끝나면 다시 그린다)
    void this.serverDetect();
  }
  private setDec(c: Cand, patch: Dec) { this.S.dec[c.key] = { ...(this.S.dec[c.key] || {}), ...patch }; }

  /* ---------- 파일 ---------- */
  fail(msg: string) { this.S.err = msg; this.S.step = 1; this.announce(msg); this.emit(); }

  async loadParsed(p: Parsed, name: string, size: number, bytes: BufferSource) {
    const keep = this.S;
    const S = (this.S = fresh(keep.svcTab));
    S.draft = keep.draft; S.inputTab = keep.inputTab;
    S.msgs = p.msgs; S.found = p.found; S.guessed = !!p.guessed; S.junk = p.junk || 0; S.fileName = name; S.fileSize = size; S.parsed = true;
    const mf = p.meta;
    if (mf.service) { S.meta.service = mf.service; S.meta.fromFile.service = true; }
    if (mf.model) { S.meta.model = mf.model; S.meta.fromFile.model = true; }
    const dt = (mf.create_time || mf.date || '').match(/^\d{4}-\d{2}-\d{2}/);
    if (dt) { S.meta.date = dt[0]; S.meta.fromFile.date = true; }
    S.out.name = defaultName(name);
    this.redetect();
    S.step = 2; S.maxStep = 2; S.focusTitle = true;
    const mc = this.msgCounts();
    this.announce('파일을 읽었어요. 학생 메시지 ' + mc.u + '개, AI 응답 ' + mc.a + '개.');
    S.fileHash = await hashBytes(bytes);
    this.emit();
  }
  load(text: string, name: string, size: number, bytes: BufferSource) {
    return this.loadParsed(parseSession(text), name, size, bytes);
  }
  loadSample() {
    const bytes = new TextEncoder().encode(SAMPLE);
    return this.load(SAMPLE, 'session-example.md', bytes.length, bytes);
  }

  async handleFile(file: File | null | undefined) {
    if (!file) return;
    const isZip = /\.zip$/i.test(file.name), isJson = /\.json$/i.test(file.name);
    if (!isZip && !isJson && !/\.(md|markdown|txt)$/i.test(file.name)) {
      return this.fail('이 형식은 아직 읽지 못해요. 공식 내보내기 파일(.zip, conversations.json)이나 .md, .txt 파일을 올려 주세요.');
    }
    if (file.size === 0) return this.fail('파일이 비어 있어요. 대화가 저장된 파일을 다시 선택해 주세요.');
    if (isZip || isJson ? file.size > MAX_EXPORT : file.size > MAX_BYTES) {
      return this.fail(isZip || isJson
        ? '내보내기 파일이 300MB를 넘어요. 압축을 풀어 conversations.json만 올려 주세요.'
        : '파일이 5MB를 넘어요. 대화를 나누어 저장한 뒤 따로 올려 주세요.');
    }
    let buf: ArrayBuffer;
    try { buf = await file.arrayBuffer(); } catch { return this.fail('파일을 읽지 못했어요. 다시 선택해 주세요.'); }
    if (isZip) {
      this.announce('내보내기 파일을 여는 중이에요.');
      try {
        const bytes = await unzipFind(buf, /(^|\/)conversations\.json$/i);
        if (!bytes) return this.fail('압축 파일 안에서 conversations.json을 찾지 못했어요. Claude나 ChatGPT의 데이터 내보내기 파일이 맞는지 확인해 주세요.');
        return this.openExport(new TextDecoder('utf-8').decode(bytes), file.name);
      } catch (er) {
        return this.fail(er instanceof UserFacingError ? er.userMsg : '압축 파일을 열지 못했어요. 압축을 풀어 conversations.json만 올려 주세요.');
      }
    }
    const text = new TextDecoder('utf-8').decode(buf);
    if (isJson) return this.openExport(text, file.name);
    const bad = (text.match(/�/g) || []).length;
    if (bad > text.length * 0.02) return this.fail('글자로 읽히지 않는 파일이에요. 텍스트(.md, .txt)로 저장한 파일인지 확인해 주세요.');
    return this.load(text, file.name, file.size, buf);
  }

  openExport(text: string, fileName: string) {
    const list = parseExport(text);
    if (list === null) return this.fail('대화 내보내기 형식이 아니에요. Claude나 ChatGPT에서 받은 conversations.json인지 확인해 주세요.');
    if (!list.length) return this.fail('내보내기 파일 안에 읽을 수 있는 대화가 없어요.');
    const S = this.S;
    S.err = ''; S.picker = list; S.pickQ = ''; S.pickFile = fileName; S.step = 1; S.focusTitle = true;
    this.announce('대화 ' + list.length + '개를 찾았어요. 과제에 쓴 대화 하나를 고르세요.');
    this.emit();
  }
  chooseConv(idx: number) {
    const c = this.S.picker && this.S.picker[idx];
    if (!c) return;
    const p: Parsed = {
      msgs: c.msgs.map((m) => ({ role: m.role, label: m.label, text: m.text, excluded: false })),
      meta: { service: c.service, create_time: c.created }, found: c.msgs.length,
    };
    const safe = (c.title || 'session').replace(/[\\/:*?"<>|\r\n]+/g, ' ').trim().slice(0, 60) || 'session';
    const bytes = new TextEncoder().encode(JSON.stringify(c));
    return this.loadParsed(p, safe, bytes.length, bytes);
  }
  setPickQ(q: string) { this.S.pickQ = q; this.emit(); }
  pickCancel() { const S = this.S; S.picker = null; S.pickQ = ''; S.pickFile = ''; this.emit(); }

  /* ---------- 이동 ---------- */
  goto(k: number) {
    const S = this.S;
    if (k >= 2 && !S.parsed) return this.fail('먼저 파일을 올려 주세요.');
    if (k === 4 && this.counts().pending > 0) return;
    if (k > S.maxStep) S.maxStep = k;
    S.step = k as State['step']; S.err = ''; S.focusTitle = true; S.pendingSel = null; S.selMsg = '';
    this.emit();
  }
  setSvc(v: SvcTab) { this.S.svcTab = v; this.emit(); }
  replace() { const k = this.S; this.S = fresh(k.svcTab); this.S.draft = k.draft; this.S.inputTab = k.inputTab; this.emit(); }

  /* ---------- 붙여넣기 ---------- */
  setDraft(v: string) { this.S.draft = v; this.emit(); }
  setInputTab(v: InputTab) { this.S.inputTab = v; this.S.err = ''; this.emit(); }
  loadPasted() {
    const text = this.S.draft.replace(/\r\n?/g, '\n').trim();
    if (!text) return this.fail('붙여넣은 대화가 없어요. 대화 내용을 복사해서 붙여넣어 주세요.');
    if (text.length > MAX_PASTE) return this.fail('글이 너무 길어요. 200,000자까지 붙여넣을 수 있어요.');
    const bytes = new TextEncoder().encode(text);
    return this.load(text, '붙여넣은 대화', bytes.length, bytes);
  }
  reset() { this.S = fresh(); this.announce('작업을 지웠어요.'); this.emit(); }
  /** 로고를 누르면 첫 화면(비어 있는 1단계)으로 돌아간다 */
  home() { this.S = fresh(); this.announce('첫 화면으로 돌아왔어요.'); this.emit(); }

  /* ---------- 2단계 ---------- */
  toggleRole(i: number) { const m = this.S.msgs[i]; m.role = m.role === 'user' ? 'ai' : 'user'; this.redetect(); this.emit(); }
  setExcluded(i: number, v: boolean) { this.S.msgs[i].excluded = v; this.redetect(); this.emit(); }
  setMeta(k: 'service' | 'model' | 'date', v: string) { this.S.meta[k] = v; this.emit(); }
  /** 메시지를 빈 줄(문단)마다 나눈다. 글자 위치가 바뀌므로 정리 결정은 비운다. */
  splitMsg(i: number) {
    const S = this.S, m = S.msgs[i];
    const parts = m.text.split(/\n\s*\n/).map((x) => x.trim()).filter(Boolean);
    if (parts.length < 2) return;
    S.msgs.splice(i, 1, ...parts.map((t) => ({ role: m.role, label: m.label, text: t, excluded: m.excluded })));
    S.dec = {}; S.manual = []; this.redetect(); this.emit();
  }
  /** 메시지 i의 문단 k를 학생 질문으로 떼어 낸다. 앞은 그대로, 뒤는 AI 답변이 된다. */
  liftUser(i: number, k: number) {
    const S = this.S, m = S.msgs[i];
    const paras = m.text.split(/\n\s*\n/);
    if (k < 0 || k >= paras.length) return;
    const before = paras.slice(0, k).join('\n\n').trim(), q = paras[k].trim(), after = paras.slice(k + 1).join('\n\n').trim();
    const out: Msg[] = [];
    if (before) out.push({ ...m, text: before });
    out.push({ role: 'user', label: '(직접) 학생', text: q, excluded: false });
    if (after) out.push({ role: 'ai', label: '(직접) AI', text: after, excluded: false });
    S.msgs.splice(i, 1, ...out);
    S.dec = {}; S.manual = []; this.redetect(); this.emit();
  }
  /** 위 메시지와 합친다 */
  mergeUp(i: number) {
    const S = this.S;
    if (i <= 0) return;
    const up = S.msgs[i - 1], m = S.msgs[i];
    up.text = up.text + '\n\n' + m.text;
    S.msgs.splice(i, 1);
    S.dec = {}; S.manual = []; this.redetect(); this.emit();
  }

  /* ---------- 3단계 ---------- */
  toggleDetect(k: keyof DetectOn, v: boolean) { this.S.detectOn[k] = v; this.redetect(); this.emit(); }
  /** 후보 고르기. 목록에서 고르면 대화 속 위치로, 대화에서 고르면 수정 사항 쪽으로 화면을 옮긴다 */
  pick(key: string, from: 'list' | 'chat' = 'list') {
    this.S.selKey = key; this.S.scrollKey = from === 'list' ? key : null; this.S.scrollEditor = from === 'chat'; this.emit();
  }
  modeSet(m: Mode) {
    const c = this.selCand(); if (!c) return;
    const prev = this.S.dec[c.key];
    this.setDec(c, { mode: m, rep: m === 'soften' ? (prev && prev.rep) || c.sug[0] || '' : '', custom: false });
    this.emit();
  }
  repSet(v: string) {
    const c = this.selCand(); if (!c) return;
    if (v === '__custom') this.setDec(c, { mode: 'soften', custom: true, rep: '' });
    else this.setDec(c, { mode: 'soften', custom: false, rep: v });
    this.emit();
  }
  customRep(v: string) {
    const c = this.selCand(); if (!c) return;
    this.setDec(c, { mode: 'soften', custom: true, rep: v.trim() });
    this.emit();
  }
  batchSoften() {
    const S = this.S;
    // 아직 고르지 않은 항목에만 적용한다(학생이 직접 고른 말은 덮어쓰지 않는다)
    S.cands.forEach((c) => { if (!c.manual && c.allow.indexOf('soften') >= 0 && c.sug.length && !(S.dec[c.key] && S.dec[c.key].mode)) this.setDec(c, { mode: 'soften', rep: c.sug[0], custom: false }); });
    S.selKey = firstPendingKey(S.cands, S.dec); this.emit();
  }
  batchMask() {
    const S = this.S;
    S.cands.forEach((c) => { if (c.cat.indexOf('학번') >= 0 && !(S.dec[c.key] && S.dec[c.key].mode)) this.setDec(c, { mode: 'mask' }); });
    S.selKey = firstPendingKey(S.cands, S.dec); this.emit();
  }
  /** 아직 고르지 않은 항목을 한 번에 처리한다. 순화할 수 없는 것(학번)은 순화 대신 가린다 */
  resolvePending(how: 'soften' | 'delete' | 'keep') {
    const S = this.S;
    let n = 0;
    S.cands.forEach((c) => {
      if (c.manual || c.auto) return;
      const d = S.dec[c.key];
      const ok = d && d.mode && (d.mode !== 'soften' || (!!d.rep && !hasBanned(d.rep)));
      if (ok) return;
      n++;
      if (how === 'keep') this.setDec(c, { mode: 'keep', rep: '', custom: false });
      else if (how === 'delete' && c.allow.includes('delete')) this.setDec(c, { mode: 'delete', rep: '', custom: false });
      else if (how === 'soften' && c.allow.includes('soften') && c.sug.length) this.setDec(c, { mode: 'soften', rep: c.sug[0], custom: false });
      else if (c.allow.includes('mask')) this.setDec(c, { mode: 'mask' });
      else this.setDec(c, { mode: 'delete', rep: '', custom: false });
    });
    this.announce(how === 'keep' ? `남은 ${n}건은 그대로 두었어요.` : `남은 ${n}건을 ${how === 'delete' ? '삭제' : '순화'}했어요.`);
    this.goto(4);
  }
  setPendingSel(p: PendingSel | null, msg = '') { this.S.pendingSel = p; this.S.selMsg = msg; this.emit(); }
  selAdd(mode: ManualMode) {
    const S = this.S, p = S.pendingSel;
    if (!p) return;
    const conflict = S.cands.some((c) => c.msg === p.msg && c.start < p.end && p.start < c.end);
    if (conflict) { S.selMsg = '이미 후보로 잡힌 구간과 겹쳐요. 그 후보를 눌러서 처리하세요.'; S.pendingSel = null; this.emit(); return; }
    const id = S.mid++;
    S.manual.push({ id, msg: p.msg, start: p.start, end: p.end, text: p.text, mode });
    S.pendingSel = null; S.selMsg = '';
    try { window.getSelection()?.removeAllRanges(); } catch { /* 무시 */ }
    this.redetect(); S.selKey = 'm' + id;
    this.announce('직접 선택한 글을 ' + MODE_LABEL[mode] + ' 처리했어요.');
    this.emit();
  }
  selCancel() {
    this.S.pendingSel = null; this.S.selMsg = '';
    try { window.getSelection()?.removeAllRanges(); } catch { /* 무시 */ }
    this.emit();
  }
  private manualOf(c: Cand) { return this.S.manual.find((x) => x.id === c.mid) || null; }
  manualMode(m: ManualMode) { const c = this.selCand(); const mm = c && this.manualOf(c); if (mm) { mm.mode = m; this.redetect(); this.emit(); } }
  manualRemove() { const c = this.selCand(); if (c && c.manual) { this.S.manual = this.S.manual.filter((x) => x.id !== c.mid); this.redetect(); this.emit(); } }
  manualClear() { this.S.manual = []; this.redetect(); this.emit(); }

  /* ---------- 4단계 ---------- */
  setOut<K extends keyof OutOpts>(k: K, v: OutOpts[K]) {
    this.S.out[k] = v;
    if (k !== 'name') this.S.done = null;
    this.emit();
  }
  residMask(i: number) {
    const r = this.residual()[i];
    if (!r) return;
    const id = this.S.mid++;
    this.S.manual.push({ id, msg: r.msg, start: r.start, end: r.end, text: r.text, mode: 'mask' });
    this.redetect(); this.announce('AI 응답의 개인정보 형식을 가렸어요.'); this.emit();
  }
  async doExport() {
    const S = this.S;
    if (S.exporting) return;
    if (this.counts().pending > 0 || this.residual().length > 0) { this.announce('내보내기 전에 점검 항목을 먼저 해결해 주세요.'); this.emit(); return; }
    const doc = this.doc();
    const name = safeName(S.out.name) + '.pdf';
    try {
      // PDF는 브라우저 안에서 바로 만들어 내려받는다(글꼴 때문에 처음 한 번은 몇 초 걸릴 수 있다)
      S.exporting = true; this.announce('PDF를 만드는 중이에요.'); this.emit();
      const { makePdfBlob } = await import('./pdfDoc');
      triggerDownload(await makePdfBlob(doc), name);
      S.done = { name, format: 'pdf' };
      this.announce(name + ' 내려받기를 시작했어요.');
    } catch {
      this.announce('파일을 만들지 못했어요. 다시 시도해 주세요.');
    } finally {
      S.exporting = false;
    }
    this.emit();
  }
  /** 정리된 대화를 통째로 클립보드에 복사한다 */
  async copyChat() {
    if (this.counts().pending > 0 || this.residual().length > 0) return;
    try {
      await navigator.clipboard.writeText(toPlainChat(this.doc()));
      this.S.copied = true; this.announce('정리된 대화를 복사했어요. 원하는 곳에 붙여넣으세요.'); this.emit();
      setTimeout(() => { this.S.copied = false; this.emit(); }, 2500);
    } catch {
      this.announce('복사하지 못했어요. 미리보기를 직접 선택해 복사하세요.'); this.emit();
    }
  }
  /** 렌더 뒤에 한 번만 쓰는 신호를 꺼낸다 */
  takeFocusTitle() { const v = this.S.focusTitle; this.S.focusTitle = false; return v; }
  takeScrollKey() { const v = this.S.scrollKey; this.S.scrollKey = null; return v; }
  takeScrollEditor() { const v = this.S.scrollEditor; this.S.scrollEditor = false; return v; }
}

function triggerDownload(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob), a = document.createElement('a');
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
/** 서버 욕설 탐지: 학생 메시지 글만 보내고 위치만 받는다 */
export async function detectOnServer(texts: string[]): Promise<ProfSpan[][]> {
  const res = await fetch('/api/detect', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ texts }) });
  if (!res.ok) throw new Error(String(res.status));
  const data = (await res.json()) as { results?: ProfSpan[][] };
  if (!Array.isArray(data.results) || data.results.length !== texts.length) throw new Error('bad response');
  return data.results;
}

export const store = new CleanerStore();
export type Store = CleanerStore;

/** 상태가 바뀔 때마다 다시 그린다. 상태는 store.S로 읽는다. */
export function useStore(): CleanerStore {
  useSyncExternalStore(store.subscribe, store.getSnapshot, () => 0);
  return store;
}
