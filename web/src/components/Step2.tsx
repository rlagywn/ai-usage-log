'use client';

import { useState, type ReactNode } from 'react';
import type { Cand, Msg } from '@/lib/core/types';
import { useStore } from '@/lib/store';
import { H2, Icon, LEAD, Pill, WARNBOX, btn, cx } from './ui';

export const LAYOUT = 'mt-5 grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]';
export const SIDE = 'grid gap-4 xl:sticky xl:top-[84px]';
/** 넓은 화면: 대화창과 오른쪽 창을 화면 높이에 맞춰 나란히 두고 각자 따로 스크롤한다 */
export const PANE_H = 'xl:h-[calc(100dvh-196px)] xl:min-h-[520px]';
export const CHAT_PANE = 'min-w-0 overflow-hidden rounded-[20px] border border-line-2 bg-surface shadow-card xl:flex xl:flex-col ' + PANE_H;
export const CHAT_SCROLL = 'xl:min-h-0 xl:flex-1 xl:overflow-y-auto xl:overscroll-contain';
export const SIDE_PANE = 'grid content-start gap-4 xl:overflow-y-auto xl:overscroll-contain xl:pr-1 xl:pb-1 ' + PANE_H;

export function FileCard() {
  const st = useStore(), S = st.S, mc = st.msgCounts();
  return (
    <div className="filecard mt-6 flex min-w-0 flex-wrap items-center justify-between gap-x-4 gap-y-2.5 rounded-xl border border-line bg-surface px-5 py-4 shadow-soft">
      <div className="min-w-0">
        <div className="max-w-full truncate font-medium text-ink" title={S.fileName}>{S.fileName}</div>
        <div className="flex flex-wrap gap-x-3.5 gap-y-1 text-[12px] text-muted">
          <span>{S.fileSize} 바이트</span>
          <span className="font-mono [overflow-wrap:anywhere]">sha256:{(S.fileHash || '').slice(0, 8)}…</span>
        </div>
      </div>
      <div className="flex flex-wrap gap-1.5">
        <Pill tone="ok">읽기 완료</Pill><Pill>학생 {mc.u}</Pill><Pill>AI {mc.a}</Pill><Pill tone={mc.x ? 'warn' : undefined}>제외 {mc.x}</Pill>
      </div>
      <button type="button" className={btn('ghost', 'sm')} onClick={() => st.replace()}>다른 파일로 바꾸기</button>
    </div>
  );
}

/* 찾은 곳을 본문 안에서 표시한다(2단계에서는 아직 처리 전) */
const HL_PROF = 'rounded-[3px] bg-mark px-0.5 text-ink';
const HL_PII = 'rounded-[3px] bg-bad-soft px-0.5 text-bad underline decoration-bad/40 decoration-dotted underline-offset-[3px]';
function Highlighted({ text, marks }: { text: string; marks: { start: number; end: number; prof: boolean }[] }) {
  if (!marks.length) return <>{text}</>;
  const out: ReactNode[] = [];
  let pos = 0;
  marks.forEach((m, k) => {
    if (m.start > pos) out.push(text.slice(pos, m.start));
    out.push(<mark key={k} className={m.prof ? HL_PROF : HL_PII}>{text.slice(m.start, m.end)}</mark>);
    pos = m.end;
  });
  out.push(text.slice(pos));
  return <>{out}</>;
}

const TOOL = 'cursor-pointer rounded-md px-2 py-1 text-[12px] text-muted transition-colors hover:bg-surface-2 hover:text-ink';
/** 메시지 아래에 마우스를 올리면 나오는 도구. 터치 화면에서는 항상 보인다 */
function Tools({ i, m }: { i: number; m: Msg }) {
  const st = useStore();
  return (
    <div className={cx(
      'mt-1 flex flex-wrap items-center gap-0.5 opacity-0 transition-opacity group-hover/m:opacity-100 group-focus-within/m:opacity-100 [@media(hover:none)]:opacity-100',
      m.role === 'user' && 'justify-end',
    )}>
      <button type="button" className={TOOL} onClick={() => st.toggleRole(i)}>{m.role === 'user' ? 'AI 말로 바꾸기' : '학생 말로 바꾸기'}</button>
      {/\n\s*\n/.test(m.text) && <button type="button" className={TOOL} onClick={() => st.splitMsg(i)}>빈 줄마다 나누기</button>}
      {i > 0 && <button type="button" className={TOOL} onClick={() => st.mergeUp(i)}>위와 합치기</button>}
      <label className={cx(TOOL, 'inline-flex items-center gap-1')} htmlFor={'ex-' + i}>
        <input type="checkbox" id={'ex-' + i} checked={m.excluded} onChange={(e) => st.setExcluded(i, e.target.checked)} /> 제외
      </label>
    </div>
  );
}

function UserBubble({ i, m, marks }: { i: number; m: Msg; marks: { start: number; end: number; prof: boolean }[] }) {
  const long = m.text.length > 420;
  const [open, setOpen] = useState(false);
  return (
    <div id={'msg-' + i} className="group/m flex scroll-mt-28 flex-col items-end">
      <div className={cx(
        'relative max-w-[85%] rounded-[20px_20px_6px_20px] bg-bg-2 px-4 py-3 text-[14.5px] leading-[1.75] whitespace-pre-wrap text-ink [overflow-wrap:anywhere]',
        m.excluded && 'opacity-45',
      )}>
        <div className={cx(long && !open && 'line-clamp-6')}><Highlighted text={m.text} marks={marks} /></div>
        {long && <button type="button" className="mt-1 cursor-pointer text-[12.5px] font-medium text-muted hover:text-ink" onClick={() => setOpen(!open)}>{open ? '접기' : '전체 보기'}</button>}
      </div>
      {m.excluded && <span className="mt-1 text-[12px] text-muted">결과에서 빠지는 메시지</span>}
      <Tools i={i} m={m} />
    </div>
  );
}

function AiMessage({ i, m, marks }: { i: number; m: Msg; marks: { start: number; end: number; prof: boolean }[] }) {
  const st = useStore();
  // 문단마다 원문 속 시작 위치를 미리 계산한다(찾은 곳 표시용)
  const paras: { text: string; start: number }[] = [];
  for (let off = 0, re = /\n\s*\n/g, mm: RegExpExecArray | null; ; ) {
    mm = re.exec(m.text);
    const end = mm ? mm.index : m.text.length;
    paras.push({ text: m.text.slice(off, end), start: off });
    if (!mm) break;
    off = mm.index + mm[0].length;
  }
  return (
    <div id={'msg-' + i} className="group/m flex scroll-mt-28 gap-3">
      <span aria-hidden="true" className="mt-0.5 grid size-8 flex-none place-items-center rounded-full bg-ink text-mark">{Icon.spark('size-4')}</span>
      <div className={cx('min-w-0 flex-1', m.excluded && 'opacity-45')}>
        <div className="mb-1 text-[12px] font-medium text-muted">AI 답변 <span className="font-normal text-faint">#{i + 1}</span>{m.excluded && ' · 결과에서 빠지는 메시지'}</div>
        <div className="grid max-h-[28em] gap-2.5 overflow-auto pr-1">
          {paras.map(({ text: para, start }, k) => {
            const local = marks.filter((x) => x.start >= start && x.end <= start + para.length).map((x) => ({ ...x, start: x.start - start, end: x.end - start }));
            return (
              <div key={k} className="group/p relative rounded-lg">
                <p className="text-[14.5px] leading-[1.8] whitespace-pre-wrap text-ink-2 [overflow-wrap:anywhere]"><Highlighted text={para} marks={local} /></p>
                {k > 0 && !para.includes('\n') && (
                  <button type="button" onClick={() => st.liftUser(i, k)}
                    className="absolute top-0 right-0 cursor-pointer rounded-md border border-line-2 bg-surface px-2 py-0.5 text-[12px] text-ink opacity-0 shadow-soft transition-opacity group-hover/p:opacity-100 focus:opacity-100 [@media(hover:none)]:static [@media(hover:none)]:mt-1 [@media(hover:none)]:opacity-100">
                    학생 질문으로 떼기
                  </button>
                )}
              </div>
            );
          })}
        </div>
        <Tools i={i} m={m} />
      </div>
    </div>
  );
}

/* ---------- 찾은 항목 ---------- */
function kindOf(c: Cand): string {
  if (c.cat === '욕설') return '욕설';
  return c.cat.replace(/^개인정보\(|\)$/g, '').replace('주민번호 형식', '주민번호').replace('학번 추정', '학번');
}
function jump(i: number) {
  const el = document.getElementById('msg-' + i);
  if (!el) return;
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  el.scrollIntoView({ block: 'center', behavior: reduced ? 'auto' : 'smooth' });
  el.animate?.([{ backgroundColor: 'rgba(246,227,161,.6)' }, { backgroundColor: 'transparent' }], { duration: 1200 });
}

function Findings() {
  const st = useStore(), S = st.S;
  const cands = S.cands.filter((c) => !c.manual);
  const res = st.residual();
  const prof = cands.filter((c) => c.cat === '욕설');
  const pii = cands.filter((c) => c.cat !== '욕설');
  const row = 'grid w-full cursor-pointer grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2.5 border-b border-line px-3 py-2.5 text-left text-[14px] text-ink last:border-b-0 hover:bg-surface-2';
  return (
    <div className="rounded-xl border border-line bg-surface p-6 shadow-soft" id="findings">
      <h2 className={H2}>찾은 항목</h2>
      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-xl bg-mark/45 px-4 py-3"><div className="text-[12.5px] text-ink-2">욕설·비속어</div><div className="font-mono text-[26px] leading-tight font-medium text-ink">{prof.length}</div></div>
        <div className="rounded-xl bg-bad-soft px-4 py-3"><div className="text-[12.5px] text-bad">개인정보</div><div className="font-mono text-[26px] leading-tight font-medium text-bad">{pii.length + res.length}</div></div>
      </div>
      {cands.length + res.length === 0 ? (
        <p className="mt-3 rounded-[10px] bg-good-soft px-3.5 py-2.5 text-[13.5px] text-good">찾은 욕설·개인정보가 없어요. 그래도 다음 단계에서 직접 드래그해 가릴 수 있어요.</p>
      ) : (
        <div className="mt-3 grid max-h-[360px] overflow-auto rounded-[10px] border border-line">
          {cands.map((c) => (
            <button key={c.key} type="button" className={row} onClick={() => jump(c.msg)}>
              <span className={cx('rounded-full px-2 py-0.5 text-[11.5px] font-medium', c.cat === '욕설' ? 'bg-mark text-ink' : 'bg-bad-soft text-bad')}>{kindOf(c)}</span>
              <span className="truncate">{c.text}</span>
              <span className="font-mono text-[12px] text-muted">#{c.msg + 1}</span>
            </button>
          ))}
          {res.map((r) => (
            <button key={'r' + r.msg + ':' + r.start} type="button" className={row} onClick={() => jump(r.msg)}>
              <span className="rounded-full bg-bad-soft px-2 py-0.5 text-[11.5px] font-medium text-bad">AI 답변 속</span>
              <span className="truncate">{r.text}</span>
              <span className="font-mono text-[12px] text-muted">#{r.msg + 1}</span>
            </button>
          ))}
        </div>
      )}
      <p className="mt-3 text-[13px] text-muted">누르면 그 메시지로 이동해요. 순화·가림은 다음 단계에서 골라요.</p>
      <button type="button" className={cx(btn('primary', 'wide'), 'mt-4')} onClick={() => st.goto(3)}>다음: 정리</button>
    </div>
  );
}

export function Step2() {
  const st = useStore(), S = st.S, mc = st.msgCounts();
  const res = st.residual();
  const marksFor = (i: number) => [
    ...S.cands.filter((c) => c.msg === i && !c.manual).map((c) => ({ start: c.start, end: c.end, prof: c.cat === '욕설' })),
    ...res.filter((r) => r.msg === i).map((r) => ({ start: r.start, end: r.end, prof: false })),
  ].sort((a, b) => a.start - b.start);
  return (
    <>
      <FileCard />
      {S.guessed && (
        <div className="mt-3 flex flex-wrap items-start gap-x-3 gap-y-1 rounded-xl border border-accent/25 bg-accent-soft px-4 py-3 text-[13.5px] text-ink-2" role="status">
          <b className="text-accent">대화창 복사본으로 알아봤어요</b>
          <span>역할 표시가 없어서 말투와 문단 모양으로 <b>학생 {mc.u}개 · AI {mc.a}개</b>로 나눴어요{S.junk ? `. 화면 안내 문구 ${S.junk}줄은 뺐어요` : ''}. 학생 질문이 AI 답변에 섞여 있으면 그 문단의 “학생 질문으로 떼기”를 누르세요.</span>
        </div>
      )}
      {S.found === 0 && !S.guessed && <p className={WARNBOX}>학생과 AI 구분 표시를 찾지 못해 한 덩어리로 읽었어요. 메시지 아래 “빈 줄마다 나누기”로 나눈 뒤 역할을 바꿔 주세요.</p>}
      {(S.found !== 0 || S.guessed) && Math.abs(mc.u - mc.a) > 1 && <p className={WARNBOX}>학생 메시지와 AI 응답 수가 많이 달라요. 역할 경계가 맞는지 확인해 주세요.</p>}
      <div className={LAYOUT}>
        <section className={CHAT_PANE} aria-labelledby="step-title">
          <div className="flex items-center gap-3 border-b border-line px-5 py-3.5">
            <span className="rounded-full border border-line bg-surface-2 px-2 py-0.5 text-[11.5px] font-medium whitespace-nowrap text-muted">{S.meta.service || '대화'}</span>
            <h2 id="step-title" tabIndex={-1} className="min-w-0 flex-1 truncate text-center text-[14.5px] font-medium text-ink">대화가 제대로 나뉘었는지 확인하세요</h2>
            <span className="font-mono text-[12px] whitespace-nowrap text-muted">{S.msgs.length}개</span>
          </div>
          <p className={cx(LEAD, 'border-b border-line bg-surface-2 px-5 py-2.5')}>
            학생 말은 오른쪽, AI 답변은 왼쪽이에요. 메시지 아래 버튼으로 역할 바꾸기·나누기·합치기·제외를 할 수 있어요.
          </p>
          <div className={cx('flex flex-col gap-6 bg-gradient-to-b from-surface to-[#FCFBF9] px-4 py-6 md:px-6', CHAT_SCROLL)}>
            {S.msgs.map((m, i) => m.role === 'user'
              ? <UserBubble key={i} i={i} m={m} marks={marksFor(i)} />
              : <AiMessage key={i} i={i} m={m} marks={marksFor(i)} />)}
          </div>
          <div aria-hidden="true" className="mx-4 mb-4 flex items-center justify-between gap-2.5 rounded-2xl border border-line-2 bg-surface py-2.5 pr-2.5 pl-4 text-[13.5px] text-faint shadow-soft md:mx-6">
            <span>확인용 화면이에요 · 메시지를 보낼 수 없어요</span>
            <span className="grid size-7 place-items-center rounded-[9px] bg-surface-2 text-[14px] text-faint">↑</span>
          </div>
        </section>
        <div className={cx(SIDE_PANE, 'order-first xl:order-none')}>
          <Findings />
        </div>
      </div>
    </>
  );
}
