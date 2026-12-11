'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { decOf } from '@/lib/core/detect';
import { MODE_LABEL, hasBanned } from '@/lib/core/dict';
import type { Mode } from '@/lib/core/types';
import { useStore, type Store } from '@/lib/store';
import { CHAT_PANE, CHAT_SCROLL, LAYOUT, SIDE_PANE } from './Step2';
import { CTL, H2, HINT, Icon, LEAD, LINKBTN, Pill, ROW, TAG, TOGGLE, WARNBOX, btn, cx } from './ui';

/* ---------- 본문(후보 표시 + 직접 선택) ---------- */
const MK = 'box-clone cursor-pointer rounded-[3px] border-0 px-1 py-px';
function MsgBody({ i }: { i: number }) {
  const st = useStore(), S = st.S, m = S.msgs[i];
  const out: ReactNode[] = [];
  let pos = 0;
  S.cands.forEach((c) => {
    if (c.msg !== i) return;
    const d = decOf(c, S.dec);
    if (c.start > pos) out.push(<span key={'t' + pos} data-s={pos}>{m.text.slice(pos, c.start)}</span>);
    // 대화 안에서는 결과가 어떻게 될지 그대로 보여 준다(“삭제”, “가림” 같은 글자를 넣지 않는다)
    const mode = d.ok ? d.mode : undefined;
    const look = !d.ok
      ? 'bg-mark text-ink' // 확인 필요
      : mode === 'soften' ? 'bg-transparent px-px font-medium text-ink underline decoration-dotted decoration-[1.5px] underline-offset-4'
      : mode === 'delete' ? 'bg-transparent px-px text-faint line-through decoration-bad decoration-2'
      : mode === 'mask' ? 'bg-redact text-transparent select-none'
      : 'bg-transparent px-px text-ink underline decoration-line-2 decoration-dotted underline-offset-4'; // 그대로
    const shown = mode === 'soften' ? d.rep || c.text : c.text;
    const title = !d.ok ? '확인 필요: 눌러서 처리 방법 고르기' : mode === 'delete' ? '삭제됨: 결과에서 빠져요' : mode === 'mask' ? '가림: 결과에서 글자를 지워요' : mode === 'soften' ? `순화: “${c.text}” → “${d.rep}”` : '그대로 둠';
    out.push(
      <button
        key={c.key} type="button" id={'mk-' + c.key} data-s={c.start} data-e={c.end} title={title} aria-label={title + ' (' + c.text + ')'}
        className={cx(MK, look, S.selKey === c.key && 'outline-2 outline-offset-2 outline-accent outline-solid')}
        onClick={() => st.pick(c.key, 'chat')}
      >{shown}</button>,
    );
    pos = c.end;
  });
  if (pos < m.text.length) out.push(<span key={'t' + pos} data-s={pos}>{m.text.slice(pos)}</span>);
  return (
    <div data-body="" data-msg={i} data-len={m.text.length} className="whitespace-pre-wrap [overflow-wrap:anywhere]">
      {out}
    </div>
  );
}

/* 선택 위치 → 원문 글자 위치. 프로토타입 posIn과 같은 규칙 */
function bodyOf(node: Node | null): HTMLElement | null {
  while (node && node !== document) {
    if (node.nodeType === 1 && (node as HTMLElement).hasAttribute('data-body')) return node as HTMLElement;
    node = node.parentNode;
  }
  return null;
}
function posIn(body: HTMLElement, node: Node, off: number): number | null {
  if (node === body) {
    const ch = body.childNodes[off] as HTMLElement | undefined;
    if (ch && ch.nodeType === 1 && ch.hasAttribute('data-s')) return +ch.getAttribute('data-s')!;
    if (!ch) return +body.getAttribute('data-len')!;
    return null;
  }
  let el: HTMLElement | null = (node.nodeType === 3 ? node.parentNode : node) as HTMLElement;
  while (el && el !== body && !el.hasAttribute('data-s')) el = el.parentNode as HTMLElement;
  if (!el || el === body) return null;
  const s = +el.getAttribute('data-s')!;
  if (el.hasAttribute('data-e')) return node.nodeType === 3 && off === 0 ? s : +el.getAttribute('data-e')!;
  if (node.nodeType === 3) return s + off;
  return s + (off ? (el.textContent || '').length : 0);
}
export function captureSelection(st: Store) {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0 || sel.isCollapsed) { st.setPendingSel(null); return; }
  const r = sel.getRangeAt(0), b1 = bodyOf(r.startContainer), b2 = bodyOf(r.endContainer);
  if (!b1 || b1 !== b2) { st.setPendingSel(null, '한 메시지 안에서만 선택할 수 있어요.'); return; }
  let a = posIn(b1, r.startContainer, r.startOffset), z = posIn(b1, r.endContainer, r.endOffset);
  if (a === null || z === null) { st.setPendingSel(null); return; }
  if (a > z) [a, z] = [z, a];
  const msg = +b1.getAttribute('data-msg')!, text = st.S.msgs[msg].text;
  while (a < z && /\s/.test(text.charAt(a))) a++;
  while (z > a && /\s/.test(text.charAt(z - 1))) z--;
  if (z <= a) { st.setPendingSel(null); return; }
  st.setPendingSel({ msg, start: a, end: z, text: text.slice(a, z) });
}
export function selectionTouchesBody(target: EventTarget | null): boolean {
  if (bodyOf(target as Node)) return true;
  const sel = window.getSelection();
  return !!(sel && sel.rangeCount > 0 && !sel.isCollapsed && bodyOf(sel.getRangeAt(0).startContainer));
}

/* ---------- 오른쪽: 수정 사항 ---------- */
export function CountsPills() {
  const st = useStore(), n = st.counts();
  return (
    <div className="flex flex-wrap gap-1.5" id="counts">
      <Pill tone={n.pending ? 'warn' : 'ok'}>확인 필요 {n.pending}건</Pill>
      <Pill>순화 {n.soften}건</Pill>
      <Pill>가림 {n.mask}건{n.auto ? ` (자동 ${n.auto})` : ''}</Pill>
      <Pill>삭제 {n.del}건</Pill>
      <Pill>그대로 {n.keep}건</Pill>
      {n.custom > 0 && <Pill>학생 지정 {n.custom}건</Pill>}
    </div>
  );
}

/** 처리 방법 이름과 설명. 화면에 보이는 순서대로 */
const OPTS: { m: Mode; name: string; desc: string }[] = [
  { m: 'soften', name: '순화', desc: '다른 말로 바꿔요' },
  { m: 'mask', name: '가림', desc: '글자를 지우고 가렸다는 표시만 남겨요' },
  { m: 'delete', name: '삭제', desc: '문장에서 지워요' },
  { m: 'keep', name: '그대로', desc: '고치지 않고 둬요' },
];

/** 고른 처리를 적용한 문장 일부 */
function ResultPreview({ text, start, end, mode, rep }: { text: string; start: number; end: number; mode?: Mode; rep?: string }) {
  const a = Math.max(0, start - 22), z = Math.min(text.length, end + 22);
  const before = text.slice(a, start).replace(/\s+/g, ' '), after = text.slice(end, z).replace(/\s+/g, ' ');
  const word = text.slice(start, end);
  let mid: ReactNode;
  if (mode === 'soften' && rep) mid = <b className="rounded bg-accent-soft px-1 font-medium text-accent">{rep}</b>;
  else if (mode === 'delete') mid = <span className="text-faint line-through decoration-bad decoration-2">{word}</span>;
  else if (mode === 'mask') mid = <span className="rounded-[2px] bg-redact px-0.5 text-transparent select-none">{word}</span>;
  else if (mode === 'keep') mid = <span className="font-medium text-ink">{word}</span>;
  else mid = <span className="rounded bg-mark px-1 text-ink">{word}</span>;
  return (
    <div className="rounded-xl border border-line bg-surface px-3.5 py-3">
      <div className="mb-1 text-[11.5px] font-medium text-muted">결과 미리보기</div>
      <p className="text-[14px] leading-[1.7] text-ink-2 [overflow-wrap:anywhere]">
        {a > 0 && '…'}{before}{mid}{after}{z < text.length && '…'}
      </p>
    </div>
  );
}

/** 고른 항목 바로 아래에 펼쳐지는 처리 방법 */
function Editor() {
  const st = useStore(), S = st.S, c = st.selCand();
  if (!c) return null;
  const d = decOf(c, S.dec);
  const text = S.msgs[c.msg].text;
  const wrap = (children: ReactNode) => (
    <div id="editor" aria-live="polite" className="grid gap-3 border-b border-line bg-surface-2/70 px-3.5 pt-3 pb-4">{children}</div>
  );

  if (c.auto) {
    return wrap(<>
      <ResultPreview text={text} start={c.start} end={c.end} mode="mask" />
      <p className="text-[13px] text-muted">개인정보 형식이라 자동으로 가려요. 해제할 수 없어요.</p>
    </>);
  }

  const allow = c.manual ? (['mask', 'delete'] as Mode[]) : c.allow;
  const choose = (m: Mode) => (c.manual ? st.manualMode(m as 'mask' | 'delete') : st.modeSet(m));
  const opts = OPTS.filter((o) => allow.includes(o.m));
  const customOn = d.mode === 'soften' && !!d.custom;
  return wrap(<>
    <ResultPreview text={text} start={c.start} end={c.end} mode={d.ok ? d.mode : d.mode === 'soften' ? undefined : d.mode} rep={d.rep} />
    <div role="radiogroup" aria-label="처리 방법" className="grid gap-1.5">
      {opts.map((o) => {
        const on = d.mode === o.m;
        return (
          <div key={o.m} className={cx('rounded-xl border bg-surface transition-colors', on ? 'border-ink shadow-soft' : 'border-line hover:border-line-2')}>
            <button type="button" role="radio" aria-checked={on} onClick={() => choose(o.m)}
              className="flex w-full cursor-pointer items-center gap-3 px-3.5 py-2.5 text-left">
              <span aria-hidden="true" className={cx('grid size-[18px] flex-none place-items-center rounded-full border-2', on ? 'border-ink' : 'border-line-2')}>
                {on && <span className="size-2 rounded-full bg-ink" />}
              </span>
              <span className="text-[14.5px] font-medium text-ink">{o.name}</span>
              <span className="text-[13px] text-muted">{o.desc}</span>
            </button>
            {o.m === 'soften' && on && (
              <div className="grid gap-2 border-t border-line px-3.5 pt-2.5 pb-3">
                <div className="flex flex-wrap gap-1.5" role="group" aria-label="추천 순화어">
                  {c.sug.map((w) => (
                    <button key={w} type="button" aria-pressed={!d.custom && d.rep === w} onClick={() => st.repSet(w)}
                      className="cursor-pointer rounded-full border border-line-2 bg-surface px-3 py-1 text-[13px] text-ink-2 transition-colors hover:border-ink-2 aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-surface">{w}</button>
                  ))}
                </div>
                <label htmlFor="cu" className="sr-only">원하는 말 직접 쓰기</label>
                <input
                  type="text" id="cu" maxLength={12} placeholder="원하는 말 직접 쓰기"
                  value={customOn ? d.rep || '' : ''}
                  onChange={(e) => st.customRep(e.target.value)}
                  className={cx('w-full rounded-lg border bg-surface px-3 py-2 text-[14px] text-ink outline-none placeholder:text-faint focus:border-accent', customOn ? 'border-ink' : 'border-line-2')}
                />
                <p className={cx(WARNBOX, 'mt-0')} id="cu-warn" role="alert" hidden={!(d.rep && hasBanned(d.rep))}>비속어는 순화어로 쓸 수 없어요. 다른 말로 바꿔 주세요.</p>
              </div>
            )}
          </div>
        );
      })}
    </div>
    {c.manual && <button type="button" className={cx(LINKBTN, 'justify-self-start text-[13px]')} onClick={() => st.manualRemove()}>직접 고른 것 취소</button>}
  </>);
}

/** 고칠 항목 한 줄: 원문 → 결과 */
function CandRow({ k }: { k: string }) {
  const st = useStore(), S = st.S;
  const c = S.cands.find((x) => x.key === k)!;
  const d = decOf(c, S.dec);
  const sel = S.selKey === c.key;
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!sel) return;
    // 대화에서 표시를 눌렀으면 화면을 이 항목으로 옮긴다(좁은 화면에서는 수정 사항이 대화 아래에 있다)
    const smooth = !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const narrow = window.innerWidth < 881; // xl 미만: 수정 사항이 대화 아래에 있다
    if (st.takeScrollEditor() && narrow) ref.current?.scrollIntoView?.({ block: 'center', behavior: smooth ? 'smooth' : 'auto' });
    else ref.current?.scrollIntoView?.({ block: 'nearest' });
  }, [sel, st, S.selKey]);
  const after = !d.ok ? null : d.mode === 'keep' ? '그대로' : d.mode === 'soften' ? d.rep : MODE_LABEL[d.mode!];
  const kind = c.manual ? '직접 선택' : c.cat === '욕설' ? '욕설' : c.cat.replace(/^개인정보\(|\)$/g, '').replace('주민번호 형식', '주민번호').replace('학번 추정', '학번');
  return (
    <>
      <button
        ref={ref} type="button" aria-pressed={sel} aria-expanded={sel} onClick={() => st.pick(c.key)}
        className={cx(
          'crow grid w-full cursor-pointer grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2.5 border-b border-line px-3.5 py-3 text-left text-[14px] text-ink transition-colors last:border-b-0 hover:bg-surface-2',
          sel && 'bg-accent-soft shadow-[inset_3px_0_0_var(--color-accent)] hover:bg-accent-soft',
        )}
      >
        <span className={cx('rounded-full px-2 py-0.5 text-[11.5px] font-medium',
          c.cat === '욕설' ? 'bg-mark text-ink' : c.manual ? 'bg-surface-2 text-ink-2' : 'bg-bad-soft text-bad')}>{kind}</span>
        <span className="flex min-w-0 items-center gap-1.5">
          <span className={cx('truncate', d.ok && d.mode !== 'keep' && 'text-muted line-through decoration-faint')}>{c.text}</span>
          {after && <><span className="text-faint">→</span><span className="truncate font-medium">{after}</span></>}
        </span>
        <span className={cx('text-[12px] whitespace-nowrap', d.ok ? 'text-muted' : 'font-medium text-warn')}>
          {!d.ok ? '확인 필요' : c.auto ? '자동' : <>#{c.msg + 1}</>}
        </span>
      </button>
      {sel && <Editor />}
    </>
  );
}

function SelBar() {
  const st = useStore(), S = st.S, p = S.pendingSel;
  if (!p && !S.selMsg) return null;
  return (
    <div id="selbar" aria-live="polite" className="rounded-xl border border-ink bg-surface p-4 text-[13.5px] shadow-card">
      {S.selMsg ? <span>{S.selMsg}</span> : p && (
        <>
          <p className="text-[12.5px] font-medium text-muted">직접 고른 글 <span className="font-normal">(#{p.msg + 1})</span></p>
          <q className="mt-1 block font-medium text-ink">{p.text.length > 60 ? p.text.slice(0, 60) + '…' : p.text}</q>
          <div className={cx(CTL, 'mt-3')}>
            <button type="button" className={btn('primary', 'sm')} onClick={() => st.selAdd('mask')}>가림</button>
            <button type="button" className={btn('ghost', 'sm')} onClick={() => st.selAdd('delete')}>삭제</button>
            <button type="button" className={LINKBTN} onClick={() => st.selCancel()}>취소</button>
          </div>
        </>
      )}
    </div>
  );
}

function ChangesPanel() {
  const st = useStore(), S = st.S, n = st.counts();
  // 해당 후보가 있을 때만 일괄 버튼을 보인다
  const hasProf = S.cands.some((c) => !c.manual && c.cat === '욕설');
  const hasId = S.cands.some((c) => !c.manual && c.cat === '개인정보(학번 추정)');
  return (
    <div className="rounded-xl border border-line bg-surface shadow-soft">
      <div className="px-5 pt-5 pb-4">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className={cx(H2, 'mb-0')}>수정 사항</h2>
          <span className={cx('text-[13px] font-medium', n.pending ? 'text-warn' : 'text-good')}>{n.pending ? `확인 필요 ${n.pending}건` : '모두 확인했어요'}</span>
        </div>
        <p className={cx(HINT, 'mt-1')}>항목을 누르면 바로 아래에서 고칠 수 있어요. 대화 속 표시를 눌러도 돼요.</p>
        {(hasProf || hasId) && (
          <div className={cx(CTL, 'mt-3')}>
            {hasProf && <button type="button" className={btn('ghost', 'sm')} onClick={() => st.batchSoften()}>욕설: 추천 순화어로 모두 적용</button>}
            {hasId && <button type="button" className={btn('ghost', 'sm')} onClick={() => st.batchMask()}>학번 추정: 모두 가림</button>}
          </div>
        )}
      </div>
      {!S.cands.length ? (
        <p id="clist" className="border-t border-line px-5 py-4 text-[13.5px] text-muted">고칠 항목이 없어요. 대화에서 글을 드래그하면 직접 가릴 수 있어요.</p>
      ) : (
        <div id="clist" className="max-h-[52vh] overflow-auto border-t border-line xl:max-h-none xl:overflow-visible">
          {S.cands.map((c) => <CandRow key={c.key} k={c.key} />)}
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-5 py-3">
        <CountsPills />
        {S.manual.length > 0 && <button type="button" className={cx(LINKBTN, 'text-[13px]')} onClick={() => st.manualClear()}>직접 선택 모두 해제</button>}
      </div>
    </div>
  );
}

/** 놓친 욕설 제보: 단어 하나만 서버로 보낸다 */
function ReportBox() {
  const st = useStore(), S = st.S;
  const [word, setWord] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const p = S.pendingSel;
  const send = async (w: string) => {
    const t = w.trim();
    if (!t) return;
    setBusy(true);
    const r = await st.report(t);
    setBusy(false);
    setMsg({ ok: r.ok, text: r.message });
    if (r.ok) setWord('');
  };
  return (
    <details className="group rounded-xl border border-line bg-surface px-5 py-3.5 shadow-soft" id="report">
      <summary className="flex cursor-pointer items-center justify-between text-[14px] font-medium text-ink">
        놓친 욕설 알려 주기 <span className="text-[12px] font-normal text-muted transition-transform group-open:rotate-180">▾</span>
      </summary>
      <form className="mt-3 grid gap-2" onSubmit={(e) => { e.preventDefault(); send(word); }}>
        <p className="text-[12.5px] text-muted">못 잡은 말을 알려 주시면 탐지 엔진을 고칠 때 참고할게요. <b className="text-ink-2">이 단어만</b> 보내고 대화 내용은 보내지 않아요.</p>
        <div className="flex gap-2">
          <label htmlFor="report-word" className="sr-only">놓친 욕설</label>
          <input id="report-word" value={word} maxLength={20} onChange={(e) => { setWord(e.target.value); setMsg(null); }} placeholder="예: 씹"
            className="min-w-0 flex-1 rounded-lg border border-line-2 bg-surface px-3 py-2 text-[14px] text-ink outline-none focus:border-accent" />
          <button type="submit" disabled={busy || !word.trim()} className={btn('primary')}>{busy ? '보내는 중' : '보내기'}</button>
        </div>
        {p && p.text.length <= 20 && (
          <button type="button" className={cx(LINKBTN, 'justify-self-start text-[13px]')} onClick={() => send(p.text)}>드래그한 “{p.text}” 보내기</button>
        )}
        {msg && <p role="status" className={cx('text-[13px]', msg.ok ? 'text-good' : 'text-bad')}>{msg.text}</p>}
      </form>
    </details>
  );
}

function DetectSettings() {
  const st = useStore(), S = st.S;
  return (
    <details className="group rounded-xl border border-line bg-surface px-5 py-3.5 shadow-soft">
      <summary className="flex cursor-pointer items-center justify-between text-[14px] font-medium text-ink">
        탐지 설정 <span className="text-[12px] font-normal text-muted transition-transform group-open:rotate-180">▾</span>
      </summary>
      <div className="mt-2">
        <label className={TOGGLE} htmlFor="tg-profanity">
          <input className="mt-1 mr-[3px] ml-1" type="checkbox" id="tg-profanity" checked={S.detectOn.profanity} onChange={(e) => st.toggleDetect('profanity', e.target.checked)} /><span>욕설·비속어</span>
        </label>
        <label className={TOGGLE} htmlFor="tg-studentId">
          <input className="mt-1 mr-[3px] ml-1" type="checkbox" id="tg-studentId" checked={S.detectOn.studentId} onChange={(e) => st.toggleDetect('studentId', e.target.checked)} /><span>학번 추정 숫자</span>
        </label>
        <label className={TOGGLE}>
          <input className="mt-1 mr-[3px] ml-1" type="checkbox" checked disabled readOnly /><span>전화번호·이메일·주민번호 형식 <span className={TAG}>항상 켜짐, 자동으로 가려져요</span></span>
        </label>
      </div>
    </details>
  );
}

/* ---------- 왼쪽: 대화창 ---------- */
function AiTurn({ i, open: open0 }: { i: number; open: boolean }) {
  const st = useStore(), m = st.S.msgs[i];
  const [open, setOpen] = useState(open0);
  const long = m.text.length > 240 || m.text.split('\n').length > 4;
  return (
    <div className="flex gap-3">
      <span aria-hidden="true" className="mt-0.5 grid size-8 flex-none place-items-center rounded-full bg-ink text-mark">{Icon.spark('size-4')}</span>
      <div className="min-w-0 flex-1">
        <div className="mb-1 text-[12px] font-medium text-muted">AI 답변 <span className="font-normal text-faint">#{i + 1}</span></div>
        <div className={cx('text-[14.5px] leading-[1.85] text-ink-2', long && !open && 'line-clamp-4')}><MsgBody i={i} /></div>
        {long && (
          <button type="button" className="mt-1 cursor-pointer text-[12.5px] font-medium text-muted hover:text-ink" onClick={() => setOpen(!open)}>
            {open ? '접기' : '전체 보기 · 드래그해서 가릴 수 있어요'}
          </button>
        )}
      </div>
    </div>
  );
}

/** 고르지 않은 항목을 남긴 채 넘어가려 할 때 띄우는 경고창 */
function PendingDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const st = useStore(), S = st.S;
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  const pending = S.cands.filter((c) => !decOf(c, S.dec).ok);
  const go = (how: 'soften' | 'delete' | 'keep') => { onClose(); st.resolvePending(how); };
  const sm = 'cursor-pointer rounded-lg px-3.5 py-2 text-[14px] transition-colors';
  return (
    <dialog
      ref={ref} onClose={onClose} onCancel={onClose} aria-labelledby="pd-title"
      onClick={(e) => { if (e.target === ref.current) onClose(); }}
      className="m-auto w-[min(500px,calc(100vw-32px))] rounded-2xl border border-line-2 bg-surface p-0 text-ink-2 shadow-float backdrop:bg-ink/35"
    >
      <div className="px-6 pt-6 pb-5">
        <h2 id="pd-title" className="text-[17px] font-bold text-ink">확인 안 한 말이 {pending.length}개 남았어요</h2>
        <ul className="mt-3 flex max-h-[160px] flex-wrap gap-1.5 overflow-auto" aria-label="확인 안 한 말">
          {pending.map((c) => (
            <li key={c.key} className="rounded-md bg-mark px-2 py-0.5 text-[13.5px] text-ink">{c.text}</li>
          ))}
        </ul>
        <p className="mt-3 text-[14px] text-muted">이대로 내보낼까요? 고른 방법은 남은 말에만 적용돼요.</p>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line bg-surface-2/60 px-4 py-3">
        <button type="button" className={cx(sm, 'text-muted hover:text-ink')} onClick={onClose}>돌아가기</button>
        <div className="flex flex-wrap gap-1.5">
          <button type="button" className={cx(sm, 'border border-line-2 bg-surface text-ink hover:border-ink-2')} onClick={() => go('keep')}>그냥 넘어가기</button>
          <button type="button" className={cx(sm, 'border border-line-2 bg-surface text-ink hover:border-ink-2')} onClick={() => go('delete')}>모두 삭제</button>
          <button type="button" autoFocus className={cx(sm, 'bg-ink font-medium text-surface hover:bg-black')} onClick={() => go('soften')}>모두 순화</button>
        </div>
      </div>
    </dialog>
  );
}

export function Step3() {
  const st = useStore(), S = st.S, n = st.counts();
  const res = st.residual();
  const [ask, setAsk] = useState(false);
  return (
    <div className={LAYOUT}>
      <PendingDialog open={ask} onClose={() => setAsk(false)} />
      <section className={CHAT_PANE} aria-labelledby="step-title">
        <div className="flex items-center gap-3 border-b border-line px-5 py-3.5">
          <span className="rounded-full border border-line bg-surface-2 px-2 py-0.5 text-[11.5px] font-medium whitespace-nowrap text-muted">{S.meta.service || '대화'}</span>
          <h2 id="step-title" tabIndex={-1} className="min-w-0 flex-1 truncate text-center text-[14.5px] font-medium text-ink">지우거나 바꿀 부분을 확인하세요</h2>
          <span className="font-mono text-[12px] whitespace-nowrap text-muted">{S.msgs.length}개</span>
        </div>
        <div className={cx(LEAD, 'flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-line bg-surface-2 px-5 py-2.5')}>
          <span className="inline-flex items-center gap-1.5"><i className="inline-block h-2.5 w-4 rounded-[2px] bg-mark" />확인 필요 — 누르면 ‘수정 사항’에서 고쳐요</span>
          <span className="inline-flex items-center gap-1.5"><i className="inline-block h-1.5 w-4 border-b-2 border-dotted border-ink" />순화한 말</span>
          <span className="inline-flex items-center gap-1.5"><span className="text-faint line-through decoration-bad decoration-2">삭제</span>지울 말</span>
          <span className="inline-flex items-center gap-1.5"><i className="inline-block h-2.5 w-4 rounded-[2px] bg-redact" />가린 개인정보</span>
          <span>표시 없는 글은 <b>드래그</b>해서 직접 가릴 수 있어요</span>
        </div>
        <div className={cx('flex flex-col gap-6 bg-gradient-to-b from-surface to-[#FCFBF9] px-4 py-6 md:px-6', CHAT_SCROLL)}>
          {S.msgs.map((m, i) => {
            if (m.excluded) {
              return <p key={i} className={cx('text-[12.5px] text-faint', m.role === 'user' && 'text-right')}>#{i + 1} 제외한 메시지</p>;
            }
            if (m.role !== 'user') {
              const open = S.cands.some((c) => c.msg === i) || res.some((r) => r.msg === i);
              return <AiTurn key={i} i={i} open={open} />;
            }
            return (
              <div key={i} className="flex justify-end">
                <div className="max-w-[85%] rounded-[20px_20px_6px_20px] bg-bg-2 px-4 py-3 text-[14.5px] leading-[1.85] text-ink"><MsgBody i={i} /></div>
              </div>
            );
          })}
        </div>
      </section>
      <div className={SIDE_PANE}>
        <SelBar />
        <ChangesPanel />
        <ReportBox />
        <DetectSettings />
        <div className={cx(ROW, 'xl:sticky xl:bottom-0 xl:z-10 xl:bg-bg xl:pt-2')}>
          <button type="button" className={btn('ghost')} onClick={() => st.goto(2)}>이전</button>
          <button type="button" className={btn()} id="to4" onClick={() => (n.pending > 0 ? setAsk(true) : st.goto(4))}>다음: 내보내기</button>
        </div>
      </div>
    </div>
  );
}
