'use client';

import { useDeferredValue, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { detect, type ProfSpan } from '@/lib/core/detect';
import { DICT } from '@/lib/core/dict';
import { parseSession } from '@/lib/core/parser';
import { MAX_PASTE, detectOnServer, useStore, type SvcTab } from '@/lib/store';
import { Brand, CHIP, Icon, LABEL, LINKBTN, btn, cx } from './ui';

/* ---------- 서비스별 복사하는 법 ---------- */
type Mock =
  | { t: 'menu'; path: string[] }
  | { t: 'mail' } | { t: 'pick' } | { t: 'chat' } | { t: 'file' } | { t: 'drop' }
  | { t: 'keys'; k: string; label: string } | { t: 'paste' };
interface Guide { name: string; note: string; steps: [string, string, Mock][] }

const COPY_STEPS = (name: string): [string, string, Mock][] => [
  [`${name}에서 과제에 쓴 대화를 엽니다.`, '대화 하나(세션 하나)를 처음부터 끝까지 씁니다.', { t: 'chat' }],
  ['대화 내용을 끝까지 선택해서 복사합니다.', '전체 선택(⌘/Ctrl + A) 뒤 복사(⌘/Ctrl + C). 메뉴 글자가 섞여도 괜찮아요.', { t: 'keys', k: 'C', label: '복사' }],
  ['위 입력칸에 붙여넣고 "정리 시작"을 누릅니다.', '학생과 AI 구분이 틀리면 다음 단계에서 고칠 수 있어요.', { t: 'paste' }],
];
const COPY_NOTE = '욕설 검사에는 학생 메시지만 보내고, 서버는 검사만 한 뒤 저장하지 않아요. 공식 데이터 내보내기 파일(.zip)이 있으면 "파일로 올리기"도 돼요.';

export const GUIDE: Record<SvcTab, Guide> = {
  claude: { name: 'Claude', note: COPY_NOTE, steps: COPY_STEPS('Claude') },
  chatgpt: { name: 'ChatGPT', note: COPY_NOTE, steps: COPY_STEPS('ChatGPT') },
  gemini: { name: 'Gemini', note: COPY_NOTE, steps: COPY_STEPS('Gemini') },
};

/* ---------- 첫 화면 ---------- */
export function Step1() {
  const st = useStore();
  if (st.S.picker) return <Picker />;
  return (
    <>
      <Hero />
      <InputBox />
      <BeforeAfter />
      <Bento />
      <HowTo />
      <Faq />
      <footer className="mt-16 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-line pt-5 text-[12.5px] text-muted">
        <Brand small />
        <span>졸업 작품 프로토타입 · 검사한 대화는 저장하지 않습니다</span>
      </footer>
    </>
  );
}

function Keycap({ children, dark }: { children: ReactNode; dark?: boolean }) {
  return (
    <kbd className={cx(
      'inline-grid h-8 min-w-8 place-items-center rounded-lg px-2 font-mono text-[13px] font-medium',
      dark
        ? 'border border-white/15 bg-white/10 text-white shadow-[0_2px_0_rgba(255,255,255,.08),inset_0_-2px_0_rgba(0,0,0,.35)]'
        : 'border border-line-2 bg-surface text-ink shadow-[inset_0_-2px_0_var(--color-line)]',
    )}>{children}</kbd>
  );
}

function Hero() {
  return (
    <section className={cx(
      'relative isolate -mx-2 mt-5 grid grid-cols-1 items-center gap-6 overflow-hidden rounded-[18px] bg-hero px-[18px] pt-[30px] pb-[72px] text-hero-text shadow-float',
      'sm:mx-0 sm:rounded-[22px] sm:px-7 sm:pt-10 sm:pb-[88px] md:gap-8',
      '2xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] 2xl:gap-12 2xl:rounded-[28px] 2xl:px-14 2xl:pt-16 2xl:pb-[112px]',
    )}>
      <div aria-hidden="true" className="hero-grid pointer-events-none absolute inset-0 -z-10" />
      <div>
        <p className="-mb-1.5 inline-flex items-center gap-2 rounded-full border border-white/12 bg-white/6 py-1.5 pr-3 pl-2.5 text-[12.5px] font-medium text-[#D9D6CF] md:mb-[22px]">
          <span className="size-[7px] rounded-full bg-[#7BD69B] shadow-[0_0_0_3px_rgba(123,214,155,.18)] animate-pulse-dot" />
          <span>설치·로그인 없이 바로<span className="hidden md:inline"> · 검사한 대화는 저장하지 않아요</span></span>
        </p>
        <h1 className="mt-6 text-[36px] leading-[1.14] font-bold tracking-[-0.04em] text-white md:mt-0 md:text-[54px]">
          AI 대화 기록에서<br />
          <span className="relative my-[.04em] inline-block rounded-md bg-mark px-[.12em] text-ink after:absolute after:inset-x-0 after:inset-y-[6%] after:rounded after:bg-black after:[clip-path:inset(0_100%_0_0)] after:content-[''] after:animate-redact motion-reduce:after:hidden">
            욕설·개인정보
          </span>만<br />
          지우고 내려받으세요
        </h1>
        <p className="mt-5 max-w-[31em] text-[16.5px] leading-[1.75] text-hero-muted">
          Claude, ChatGPT, Gemini와 나눈 대화를 통째로 복사해 붙여넣으면 지울 곳을 찾아 표시해 드려요. 고른 대로 정리해서 대화창 모양 그대로 PDF로 저장합니다.
        </p>
        <ol className="mt-7 flex flex-wrap gap-2">
          {['대화 붙여넣기', '지울 곳 고르기', 'PDF로 저장'].map((t, i) => (
            <li key={t} className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/7 py-[7px] pr-3.5 pl-2 text-[12.5px] font-medium text-hero-text md:text-[13.5px]">
              <span className="inline-grid size-[22px] place-items-center rounded-full bg-mark font-mono text-[11.5px] font-medium text-ink">{i + 1}</span>{t}
            </li>
          ))}
        </ol>
      </div>
      {/* 오른쪽: 복사하는 법 키보드 안내 (넓은 화면만) */}
      <div aria-label="복사하는 법" className="hidden rounded-[22px] border border-white/10 bg-white/[.04] p-6 backdrop-blur-sm 2xl:block">
        <p className="text-[12.5px] font-medium tracking-[.02em] text-hero-muted">복사는 이렇게</p>
        <ol className="mt-4 grid gap-3">
          {[
            ['A', '대화창에서 전체 선택', '대화가 길면 끝까지 스크롤한 뒤에'],
            ['C', '복사', '버튼·메뉴 글자가 섞여도 괜찮아요'],
            ['V', '아래 칸에 붙여넣기', '그다음 "정리 시작"'],
          ].map(([k, t, d], i) => (
            <li key={k} className="flex items-center gap-4 rounded-2xl border border-white/8 bg-white/[.03] px-4 py-3.5">
              <span className="font-mono text-[12px] text-hero-muted">0{i + 1}</span>
              <span className="flex items-center gap-1.5"><Keycap dark>⌘</Keycap><span className="text-hero-muted">+</span><Keycap dark>{k}</Keycap></span>
              <span className="min-w-0">
                <span className="block text-[15px] font-medium text-white">{t}</span>
                <span className="block text-[12.5px] text-hero-muted">{d}</span>
              </span>
            </li>
          ))}
        </ol>
        <p className="mt-4 text-[12px] text-hero-muted">Windows는 ⌘ 대신 Ctrl</p>
      </div>
    </section>
  );
}

/* ---------- 입력칸 (글자수 세기·맞춤법 검사기처럼) ---------- */
const nf = new Intl.NumberFormat('ko-KR');

function InputBox() {
  const st = useStore(), S = st.S;
  return (
    <section aria-label="대화 입력" className="relative z-10 mx-0 -mt-12 rounded-[22px] border border-line-2 bg-surface shadow-float sm:mx-4 sm:-mt-16 2xl:mx-10 2xl:-mt-20">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3 md:px-5">
        <div role="tablist" aria-label="입력 방식" className="inline-flex gap-1 rounded-xl border border-line bg-surface-2 p-1">
          {([['paste', '대화 붙여넣기'], ['file', '파일로 올리기']] as const).map(([v, l]) => (
            <button
              key={v} type="button" role="tab" aria-selected={S.inputTab === v} onClick={() => st.setInputTab(v)}
              className="cursor-pointer rounded-[9px] px-3.5 py-1.5 text-[13.5px] text-muted transition-colors hover:text-ink aria-selected:bg-surface aria-selected:font-medium aria-selected:text-ink aria-selected:shadow-soft"
            >{l}</button>
          ))}
        </div>
        <button type="button" className={cx(LINKBTN, 'text-[13.5px]')} onClick={() => st.loadSample()}>예시 대화로 해 보기 →</button>
      </div>
      {S.inputTab === 'paste' ? <PasteArea /> : <FileDrop />}
    </section>
  );
}

function PasteArea() {
  const st = useStore(), S = st.S;
  const text = S.draft;
  const deferred = useDeferredValue(text);
  const parsed = useMemo(() => (deferred.trim() ? parseSession(deferred) : null), [deferred]);
  const userTexts = useMemo(() => (parsed ? parsed.msgs.filter((m) => m.role === 'user').map((m) => m.text) : []), [parsed]);
  // 욕설은 서버 엔진으로 검사한다(학생 메시지만 보내고, 입력이 멈추고 0.4초 뒤). 그 전까지는 앱에 든 기본 규칙으로 바로 보여 준다
  const [server, setServer] = useState<{ key: string; spans: Map<string, ProfSpan[]> } | null>(null);
  const key = userTexts.join('\u0000');
  useEffect(() => {
    if (!userTexts.length) return;
    let alive = true;
    const t = setTimeout(() => {
      detectOnServer(userTexts)
        .then((r) => { if (alive) setServer({ key, spans: new Map(userTexts.map((x, i) => [x, r[i]])) }); })
        .catch(() => { /* 서버를 못 쓰면 기본 규칙 결과를 그대로 둔다 */ });
    }, 400);
    return () => { alive = false; clearTimeout(t); };
  }, [key, userTexts]);
  const serverSpans = server && server.key === key ? server.spans : null;
  const stats = useMemo(() => {
    const t = deferred;
    // 실제 정리 단계와 같은 규칙: 학생 메시지에서만 찾는다
    const found = parsed ? detect(parsed.msgs, [], { profanity: true, studentId: true }, DICT, serverSpans ? (x) => serverSpans.get(x) : undefined) : [];
    return {
      users: parsed ? parsed.msgs.filter((m) => m.role === 'user').length : 0,
      ais: parsed ? parsed.msgs.filter((m) => m.role === 'ai').length : 0,
      guessed: !!parsed?.guessed,
      all: t.length,
      noSpace: t.replace(/\s/g, '').length,
      bytes: new TextEncoder().encode(t).length,
      prof: found.filter((c) => c.cat === '욕설').length,
      pii: found.filter((c) => c.cat !== '욕설').length,
    };
  }, [deferred, parsed, serverSpans]);
  const over = text.length > MAX_PASTE;
  return (
    <>
      <label htmlFor="paste" className="sr-only">대화 붙여넣기</label>
      <textarea
        id="paste" value={text} spellCheck={false}
        onChange={(e) => st.setDraft(e.target.value)}
        placeholder={'AI와 나눈 대화를 처음부터 끝까지 복사해서 여기에 붙여넣으세요.\n\n예)\n나: 3 + 4가 뭐야?\nClaude: 7'}
        className="block min-h-[300px] w-full resize-y border-0 bg-transparent px-5 py-5 text-[15px] leading-[1.85] text-ink placeholder:text-faint focus:outline-none md:min-h-[360px] md:px-7 md:py-6"
      />
      {S.err && <p className="mx-4 mb-3 rounded-[10px] bg-warn-soft px-3.5 py-2.5 text-[13.5px] text-warn md:mx-6" role="alert">{S.err}</p>}
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-b-[22px] border-t border-line bg-surface-2 px-4 py-3.5 md:px-6">
        <dl className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-muted" aria-live="polite">
          <div className="flex gap-1.5"><dt>공백 포함</dt><dd className={cx('font-mono font-medium', over ? 'text-bad' : 'text-ink')}>{nf.format(stats.all)}자</dd></div>
          <span aria-hidden="true" className="h-3 w-px bg-line-2" />
          <div className="flex gap-1.5"><dt>공백 제외</dt><dd className="font-mono font-medium text-ink">{nf.format(stats.noSpace)}자</dd></div>
          <span aria-hidden="true" className="h-3 w-px bg-line-2" />
          <div className="flex gap-1.5"><dt>용량</dt><dd className="font-mono font-medium text-ink">{nf.format(stats.bytes)} byte</dd></div>
        </dl>
        <div className="flex flex-wrap items-center gap-2">
          {text.trim() && (
            <>
              <span className="rounded-full bg-surface px-2.5 py-1 text-[12.5px] text-ink-2" title={stats.guessed ? '역할 표시가 없어 말투와 문단 모양으로 추정했어요' : undefined}>
                {stats.ais ? <>학생 <b>{stats.users}</b> · AI <b>{stats.ais}</b>{stats.guessed ? '로 나눌게요' : ''}</> : '한 덩어리'}
              </span>
              <span className={cx('rounded-full px-2.5 py-1 text-[12.5px] font-medium', stats.prof ? 'bg-mark text-ink' : 'bg-surface text-muted')}>욕설 후보 {stats.prof}</span>
              <span className={cx('rounded-full px-2.5 py-1 text-[12.5px] font-medium', stats.pii ? 'bg-ink text-surface' : 'bg-surface text-muted')}>개인정보 {stats.pii}</span>
            </>
          )}
          <button type="button" className={btn('ghost')} disabled={!text} onClick={() => st.setDraft('')}>지우기</button>
          <button type="button" id="start" className={cx(btn(), 'px-5')} disabled={!text.trim() || over} onClick={() => st.loadPasted()}>정리 시작 →</button>
        </div>
      </div>
    </>
  );
}

function FileDrop() {
  const st = useStore(), S = st.S;
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  return (
    <div className="p-3 md:p-4">
      <label
        id="drop" htmlFor="file-input" tabIndex={0} role="button" aria-label="대화 파일 선택"
        data-over={over || undefined}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.current?.click(); } }}
        onDragOver={(e) => { e.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); st.handleFile(e.dataTransfer?.files?.[0]); }}
        className={cx(
          'group flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-line-2 bg-gradient-to-b from-white to-[#FAF9F6] px-[18px] pt-[26px] pb-[22px] text-center transition-colors hover:border-ink-2',
          'md:min-h-[300px] md:px-6 md:pt-9 md:pb-[30px]',
          'data-over:border-solid data-over:border-accent data-over:bg-accent-soft in-[.dragging]:border-solid in-[.dragging]:border-accent in-[.dragging]:bg-accent-soft',
        )}
      >
        <span className="mb-2 grid size-[52px] place-items-center rounded-[14px] bg-ink text-mark shadow-[0_10px_20px_-8px_rgba(21,21,20,.5)] transition-transform duration-200 group-hover:-translate-y-[3px] md:size-16 md:rounded-[18px]">
          {Icon.doc('size-7')}
        </span>
        <span className="block text-[18px] font-bold tracking-[-0.025em] text-ink md:text-[20px]">대화 파일을 여기로 끌어 놓으세요</span>
        <span className="block text-[13px] text-muted">
          공식 내보내기 파일 <span className="font-mono text-[12px] text-ink-2">.zip</span> 그대로, 또는 대화 하나를 저장한 <span className="font-mono text-[12px] text-ink-2">.md .txt</span>(5MB까지)
        </span>
        <span aria-hidden="true" className="mt-3.5 rounded-xl bg-ink px-[22px] py-3 text-[14.5px] font-medium text-surface shadow-btn-lg transition-transform group-hover:-translate-y-px">
          내 컴퓨터에서 파일 선택
        </span>
      </label>
      <input
        ref={input} className="sr-only" type="file" id="file-input" tabIndex={-1}
        accept=".zip,.json,.md,.markdown,.txt,application/zip,application/json,text/markdown,text/plain"
        onChange={(e) => { st.handleFile(e.target.files?.[0]); e.target.value = ''; }}
      />
      {S.err && <p className="mx-1 mt-2.5 rounded-[10px] bg-warn-soft px-3.5 py-2.5 text-[13.5px] text-warn" role="alert">{S.err}</p>}
    </div>
  );
}

/* ---------- 대화 고르기 ---------- */
function Picker() {
  const st = useStore(), S = st.S, list = S.picker!;
  const q = S.pickQ.trim().toLowerCase();
  const rows = list.map((c, i) => ({ c, i })).filter(({ c }) =>
    !q || c.title.toLowerCase().includes(q) || c.msgs.some((m) => m.text.toLowerCase().includes(q)));
  return (
    <section className="-mx-2 mt-7 rounded-[20px] border border-line bg-surface px-4 py-5 shadow-float md:mx-0 md:p-8">
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-4">
        <div>
          <p className={LABEL}>{S.pickFile}{list[0] ? ' · ' + list[0].service : ''}</p>
          <h1 id="step-title" tabIndex={-1} className="text-[26px] leading-[1.18] font-bold tracking-[-0.035em] text-ink md:text-[32px]">대화 {list.length}개를 찾았어요</h1>
          <p className="mt-2 max-w-[40em] text-muted">과제에 쓴 대화 하나를 고르세요. 고른 대화만 다음 단계로 넘어가고, 나머지는 이 브라우저에서도 바로 버립니다.</p>
        </div>
        <button type="button" className={btn('ghost')} onClick={() => st.pickCancel()}>다른 파일 올리기</button>
      </div>
      <label className="mt-6 flex items-center gap-2.5 rounded-xl border border-line-2 bg-surface-2 px-3.5 text-muted focus-within:border-accent focus-within:bg-surface focus-within:shadow-[0_0_0_3px_var(--color-accent-soft)]">
        <span className="sr-only">대화 검색</span>
        {Icon.search()}
        <input
          type="text" id="pk-q" autoComplete="off" value={S.pickQ} placeholder="제목이나 내용으로 찾기 (예: 덧셈, 과제)"
          onChange={(e) => st.setPickQ(e.target.value)}
          className="w-full border-0 bg-transparent py-[13px] text-[15px] text-ink outline-none"
        />
      </label>
      <div className="mt-4 grid max-h-[62vh] gap-2 overflow-auto p-0.5" id="pk-list">
        {!rows.length && <p className="px-1 py-4 text-[14px] text-muted">&quot;{S.pickQ}&quot;가 들어간 대화가 없어요.</p>}
        {rows.slice(0, 200).map(({ c, i }) => {
          const first = c.msgs.find((m) => m.role === 'user')?.text || '';
          const u = c.msgs.filter((m) => m.role === 'user').length;
          return (
            <button
              key={c.id + ':' + i} type="button" onClick={() => st.chooseConv(i)}
              className="group grid w-full cursor-pointer grid-cols-[minmax(0,1fr)_16px] items-center gap-4 rounded-xl border border-line bg-surface px-4 py-3.5 text-left text-ink transition hover:-translate-y-px hover:border-ink-2 hover:shadow-card md:grid-cols-[minmax(0,1fr)_auto_24px]"
            >
              <span className="grid min-w-0 gap-0.5">
                <span className="truncate text-[15px] font-medium">{c.title}</span>
                <span className="truncate text-[13px] text-muted">{first.replace(/\s+/g, ' ').slice(0, 90)}</span>
              </span>
              <span className="hidden justify-items-end gap-0.5 font-mono text-[12px] whitespace-nowrap text-muted md:grid">
                <span>{c.created}</span><span>메시지 {c.msgs.length} · 학생 {u}</span>
              </span>
              <span aria-hidden="true" className="text-[16px] text-faint group-hover:text-ink">→</span>
            </button>
          );
        })}
        {rows.length > 200 && <p className="px-1 py-4 text-[14px] text-muted">200개까지 보여요. 검색어로 좁혀 주세요.</p>}
      </div>
    </section>
  );
}

/* ---------- 정리 전후 비교 ---------- */
const HIT = 'rounded-[3px] bg-mark px-1 py-px shadow-[0_0_0_1px_rgba(122,84,32,.15)]';
const BAR = 'select-none rounded-[2px] bg-redact px-0.5 text-transparent';

function ChatPane({ kind, label, tag, m }: { kind: 'before' | 'after'; label: string; tag?: string; m: [ReactNode, ReactNode, ReactNode] }) {
  return (
    <div className={cx('flex flex-col overflow-hidden rounded-[18px] border bg-surface', kind === 'after' ? 'border-line-2 shadow-float' : 'border-line shadow-card')}>
      <div className="flex items-center gap-2.5 border-b border-line bg-surface px-4 py-3">
        <span className="rounded-full border border-line bg-surface-2 px-2 py-0.5 text-[11.5px] font-medium whitespace-nowrap text-muted">{label}</span>
        <span className="min-w-0 flex-1 truncate text-center text-[13.5px] font-medium text-ink">3 + 4 질문</span>
        {tag ? <span className="rounded-full bg-good-soft px-2 py-0.5 text-[11.5px] font-medium whitespace-nowrap text-good">{tag}</span> : <span className="w-16" />}
      </div>
      <div className="flex flex-1 flex-col gap-[18px] bg-gradient-to-b from-surface to-[#FCFBF9] px-5 pt-[22px] pb-[18px]">
        <div className="flex justify-end"><div className="max-w-[82%] rounded-[18px_18px_6px_18px] bg-bg-2 px-3.5 py-2.5 text-[14px] leading-[1.75] text-ink">{m[0]}</div></div>
        <div className="flex items-start gap-2.5">
          <span aria-hidden="true" className="mt-px grid size-7 flex-none place-items-center rounded-full bg-ink text-mark">{Icon.spark()}</span>
          <div className="min-w-0 text-[14px] leading-[1.8] text-ink-2">
            {m[1]}
            <div aria-hidden="true" className="mt-2 flex gap-2"><i className="size-3.5 rounded border-[1.5px] border-line-2" /><i className="size-3.5 rounded border-[1.5px] border-line-2" /><i className="size-3.5 rounded border-[1.5px] border-line-2" /></div>
          </div>
        </div>
        <div className="flex justify-end"><div className="max-w-[82%] rounded-[18px_18px_6px_18px] bg-bg-2 px-3.5 py-2.5 text-[14px] leading-[1.75] text-ink">{m[2]}</div></div>
      </div>
      <div aria-hidden="true" className="mx-3.5 mb-3.5 flex items-center justify-between gap-2.5 rounded-2xl border border-line-2 bg-surface py-2.5 pr-2.5 pl-4 text-[13.5px] text-faint shadow-soft">
        <span>메시지를 입력하세요</span><span className="grid size-7 place-items-center rounded-[9px] bg-surface-2 text-[14px] text-faint">↑</span>
      </div>
    </div>
  );
}

function BeforeAfter() {
  const ai = '7이 맞습니다. 3에서 1씩 네 번 세면 4, 5, 6, 7이 됩니다.';
  return (
    <section className="mt-[88px]" aria-label="정리 전후 비교">
      <div className="max-w-[640px]">
        <p className={LABEL}>이렇게 바뀝니다</p>
        <h2 className="text-[30px] leading-[1.25] font-bold tracking-[-0.03em] text-ink">원문은 그대로 두고, 고른 곳만 바꿉니다</h2>
      </div>
      <div className="mt-7 grid grid-cols-1 items-stretch gap-3 xl:grid-cols-[minmax(0,1fr)_44px_minmax(0,1fr)]">
        <ChatPane kind="before" label="붙여넣은 원문" m={[
          <>7아닌것같은데? 내 학번은 <span className={HIT}>20231234</span>야.</>,
          ai,
          <>왜 7인지 좀 더 자세하게 설명해줘. 답은 <span className={HIT}>student@example.com</span>으로 보내줘.</>,
        ]} />
        <div aria-hidden="true" className="grid size-11 rotate-90 place-items-center self-center justify-self-center rounded-full bg-ink text-[18px] text-mark shadow-card xl:rotate-0">→</div>
        <ChatPane kind="after" label="내려받는 정리본" tag="정리 완료" m={[
          <>7아닌것같은데? 내 학번은 <span className={BAR}>20231234</span>야.</>,
          ai,
          <>왜 7인지 좀 더 자세하게 설명해줘. 답은 <span className={BAR}>student@example.com</span>으로 보내줘.</>,
        ]} />
      </div>
      <div className="mt-4 flex flex-wrap gap-x-5 gap-y-1.5 text-[12.5px] text-muted">
        <span className="inline-flex items-center gap-1.5"><i className="inline-block h-2 w-3.5 rounded-[2px] bg-mark" />찾아 준 곳</span>
        <span className="inline-flex items-center gap-1.5"><i className="inline-block h-2 w-3.5 rounded-[2px] bg-redact" />가림 (글자 자체를 지움)</span>
      </div>
    </section>
  );
}

/* ---------- 안심하고 쓸 수 있는 이유 ---------- */
function Bento() {
  const li = 'flex flex-col justify-between gap-[22px] overflow-hidden rounded-[20px] border p-[26px] text-[14px] leading-[1.65] shadow-soft';
  const ti = 'grid size-10 place-items-center rounded-xl border';
  const title = 'mt-3.5 mb-1 block text-[18px] font-bold tracking-[-0.02em]';
  const ck = 'flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-[13px]';
  return (
    <section className="mt-24" aria-label="안심하고 쓸 수 있는 이유">
      <ul className="trust grid grid-cols-1 gap-4 lg:grid-cols-6">
        <li className={cx(li, 'border-ink bg-ink text-[#A9A69E] lg:col-span-3 lg:min-h-[260px]')}>
          <div>
            <span className={cx(ti, 'border-white/12 bg-white/8 text-mark')}>{Icon.lock()}</span>
            <b className={cx(title, 'text-white')}>대화는 저장하지 않아요</b>
            욕설 검사에는 학생 메시지만 보내고, 서버는 검사만 한 뒤 바로 버려요. 개인정보 찾기와 PDF 만들기는 이 브라우저 안에서 해요.
          </div>
          <div aria-hidden="true" className="overflow-hidden rounded-[14px] border border-term-line bg-term font-mono text-[12.5px] text-[#8F8C85]">
            <div className="flex gap-4 border-b border-term-line px-3.5 py-[9px] text-[11.5px]"><span>Network</span><span className="border-b-[1.5px] border-mark text-hero-text">Fetch/XHR</span></div>
            <div className="px-3.5 pt-3 text-[12px] text-[#CFCCC4]">POST /api/detect <span className="text-[#8F8C85]">· 학생 메시지만</span></div>
            <div className="px-3.5 pt-1.5 pb-1.5 text-[13px] text-[#CFCCC4]"><span className="mr-2 font-mono text-[26px] font-medium text-mark">0</span>saved</div>
            <div className="grid gap-[7px] px-3.5 pt-2 pb-4"><i className="h-[7px] rounded bg-[#2A2A27]" /><i className="h-[7px] w-[70%] rounded bg-[#2A2A27]" /><i className="h-[7px] w-[45%] rounded bg-[#2A2A27]" /></div>
          </div>
        </li>
        <li className={cx(li, 'border-line bg-surface text-muted lg:col-span-3 lg:min-h-[260px]')}>
          <div>
            <span className={cx(ti, 'border-line bg-surface-2 text-ink')}>{Icon.bar()}</span>
            <b className={cx(title, 'text-ink')}>가림은 글자를 실제로 지워요</b>
            덮어 두는 게 아니라서 복사해도 원문이 나오지 않아요.
          </div>
          <div aria-hidden="true" className="grid gap-2 rounded-[14px] border border-line bg-surface-2 p-3.5 text-[12.5px]">
            <div className="grid grid-cols-[64px_minmax(0,1fr)] items-center gap-2.5 rounded-[10px] border border-line bg-surface px-3 py-2.5 text-[13.5px] text-ink-2"><span className="text-[11.5px] text-muted">화면</span><span>연락처는 <span className={BAR}>010-0000-0000</span></span></div>
            <div className="grid grid-cols-[64px_minmax(0,1fr)] items-center gap-2.5 rounded-[10px] border border-line bg-surface px-3 py-2.5 text-[13.5px] text-ink-2"><span className="text-[11.5px] text-muted">붙여넣기</span><span className="font-mono text-[12.5px]">연락처는 ○○○</span></div>
          </div>
        </li>
        <li className={cx(li, 'border-line bg-surface text-muted lg:col-span-6 lg:flex-row lg:items-center')}>
          <div className="flex-1">
            <span className={cx(ti, 'border-line bg-surface-2 text-ink')}>{Icon.eye()}</span>
            <b className={cx(title, 'text-ink')}>자동 탐지는 전부 찾지 못할 수 있어요</b>
            내려받기 전에 결과를 직접 확인해 주세요.
          </div>
          <div aria-hidden="true" className="grid gap-2 lg:min-w-[320px]">
            {['욕설 2건 찾음', '전화번호 1건 가림'].map((t) => (
              <span key={t} className={cx(ck, 'border-line bg-surface-2 text-ink-2')}><span className="grid size-5 place-items-center rounded-full bg-good-soft text-[11px] font-bold text-good">✓</span>{t}</span>
            ))}
            <span className={cx(ck, 'border-transparent bg-warn-soft text-warn')}><span className="grid size-5 place-items-center rounded-full bg-white text-[11px] font-bold text-warn">!</span>빠진 곳은 드래그해서 직접 가리기</span>
          </div>
        </li>
      </ul>
    </section>
  );
}

/* ---------- 받는 법 ---------- */
const MOCK = 'flex min-h-[112px] flex-col justify-center gap-2 rounded-[14px] border border-line bg-surface-2 p-3.5 text-[12.5px] text-ink-2';
function StepMock({ m }: { m: Mock }) {
  if (m.t === 'menu') {
    return (
      <div className={cx(MOCK, 'flex-row flex-wrap items-center justify-start gap-1.5')}>
        {m.path.map((x, i) => (
          <span key={x} className="contents">
            {i > 0 && <span className="text-faint">›</span>}
            <span className={cx('rounded-lg border px-2.5 py-[5px]', i === m.path.length - 1 ? 'border-ink bg-ink text-surface' : 'border-line bg-surface')}>{x}</span>
          </span>
        ))}
        <span className="mt-1 basis-full rounded-lg border-[1.5px] border-dashed border-line-2 py-1.5 text-center text-muted">내보내기</span>
      </div>
    );
  }
  if (m.t === 'mail') {
    return (
      <div className={MOCK}>
        <div className="flex items-center gap-2.5 rounded-[10px] border border-line bg-surface p-2.5">
          <span className="size-6 flex-none rounded-full bg-line-2" />
          <span className="grid flex-1 gap-[5px]"><b className="text-[12.5px] font-medium">데이터 내보내기가 준비됐어요</b><i className="h-1.5 w-[70%] rounded-[3px] bg-line" /></span>
        </div>
        <span className="inline-flex items-center gap-1.5 self-start rounded-lg bg-ink px-3 py-1.5 font-mono text-[11.5px] text-surface">{Icon.download()}data-export.zip</span>
      </div>
    );
  }
  if (m.t === 'pick') {
    const row = 'flex items-center gap-2 rounded-[9px] border px-2.5 py-[7px]';
    return (
      <div className={cx(MOCK, 'gap-1.5')}>
        <span className={cx(row, 'border-line bg-surface text-muted')}><i className="size-2 rounded-full border-[1.5px] border-line-2" />여행 계획</span>
        <span className={cx(row, 'border-ink bg-surface font-medium text-ink shadow-soft')}><i className="size-2 rounded-full border-[1.5px] border-ink bg-ink" />3 + 4 질문<em className="ml-auto not-italic">→</em></span>
        <span className={cx(row, 'border-line bg-surface text-muted')}><i className="size-2 rounded-full border-[1.5px] border-line-2" />영어 에세이 첨삭</span>
      </div>
    );
  }
  if (m.t === 'chat') {
    return (
      <div className={MOCK}>
        <span className="h-3.5 w-1/2 self-end rounded-lg bg-line-2" />
        <span className="h-3.5 w-[60%] rounded-lg bg-line" />
        <span className="h-3.5 w-[35%] self-end rounded-lg bg-line-2" />
      </div>
    );
  }
  if (m.t === 'file') {
    return (
      <div className={cx(MOCK, 'flex-row items-center justify-start gap-2.5')}>
        <span className="grid h-12 w-10 place-items-center rounded-md border border-line-2 bg-surface font-mono text-[11px] font-medium">MD</span>
        <span className="font-mono text-[12px]">gemini-session.md</span>
      </div>
    );
  }
  if (m.t === 'keys') {
    return (
      <div className={cx(MOCK, 'items-center')}>
        <span className="flex items-center gap-1.5"><Keycap>⌘</Keycap><span className="text-muted">+</span><Keycap>A</Keycap><span className="mx-1.5 text-faint">→</span><Keycap>⌘</Keycap><span className="text-muted">+</span><Keycap>{m.k}</Keycap></span>
        <span className="text-muted">전체 선택 → {m.label}</span>
      </div>
    );
  }
  if (m.t === 'paste') {
    return (
      <div className={cx(MOCK, 'gap-2')}>
        <span className="rounded-[10px] border border-line bg-surface p-2.5">
          <span className="block h-1.5 w-[80%] rounded-[3px] bg-line" /><span className="mt-1.5 block h-1.5 w-[60%] rounded-[3px] bg-line" /><span className="mt-1.5 block h-1.5 w-[70%] rounded-[3px] bg-line" />
        </span>
        <span className="flex items-center justify-between"><span className="font-mono text-[11px] text-muted">공백 포함 1,204자</span><span className="rounded-lg bg-ink px-2.5 py-1 text-[11.5px] font-medium text-surface">정리 시작 →</span></span>
      </div>
    );
  }
  return <div className={cx(MOCK, 'items-center border-[1.5px] border-dashed border-line-2 bg-surface text-muted')}><span className="text-[18px] text-ink">↑</span>여기로 끌어 놓기</div>;
}

function HowTo() {
  const st = useStore(), S = st.S, g = GUIDE[S.svcTab];
  return (
    <section className="how mt-24">
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-5">
        <div>
          <p className={LABEL}>시작하기</p>
          <h2 className="text-[30px] leading-[1.25] font-bold tracking-[-0.03em] text-ink">대화는 이렇게 복사해요</h2>
          <p className="mt-2.5 max-w-[34em] text-[14px] text-muted">{g.note}</p>
        </div>
        <div className="svc inline-flex flex-wrap gap-1 rounded-xl border border-line bg-surface p-1 shadow-soft" role="group" aria-label="서비스 선택">
          {(Object.keys(GUIDE) as SvcTab[]).map((k) => (
            <button key={k} type="button" className={CHIP} aria-pressed={S.svcTab === k} onClick={() => st.setSvc(k)}>{GUIDE[k].name}</button>
          ))}
        </div>
      </div>
      <ol className="mt-8 grid grid-cols-1 gap-4 xl:grid-cols-3">
        {g.steps.map((s, i) => (
          <li key={s[0]} className="flex flex-col gap-1.5 rounded-[20px] border border-line bg-surface px-[22px] pt-5 pb-6 shadow-soft">
            <div className="mb-3.5 flex items-center gap-2.5">
              <span className="grid size-7 place-items-center rounded-full bg-mark font-mono text-[12.5px] font-medium text-ink">{i + 1}</span>
              <span aria-hidden="true" className={cx('dotted-line h-px flex-1 invisible', i < g.steps.length - 1 && 'xl:visible')} />
            </div>
            <StepMock m={s[2]} />
            <b className="mt-3.5 text-[15.5px] font-bold tracking-[-0.015em]">{s[0]}</b>
            {s[1] && <p className="text-[13.5px] text-muted">{s[1]}</p>}
          </li>
        ))}
      </ol>
    </section>
  );
}

/* ---------- 자주 묻는 질문 ---------- */
const FAQ: [string, string][] = [
  ['대화를 어떻게 복사하나요?', '대화창에서 전체 선택(⌘/Ctrl + A)한 뒤 복사(⌘/Ctrl + C)해서 붙여넣으세요. 버튼이나 메뉴 글자가 조금 섞여도 괜찮아요. 확인 단계에서 빼거나 고칠 수 있어요.'],
  ['붙여넣은 대화가 서버로 가나요?', '욕설 검사를 위해 학생 메시지만 서버로 보내요. AI 답변은 보내지 않고, 서버는 검사만 한 뒤 바로 버려서 저장하거나 기록하지 않아요. 전화번호·이메일 찾기와 PDF 만들기는 이 브라우저 안에서 해요.'],
  ['학생과 AI 구분이 이상하게 나뉘어요', '확인 단계에서 메시지마다 역할을 바꾸거나, 빈 줄마다 나누고, 위 메시지와 합칠 수 있어요. "## User", "**You:**"처럼 역할이 적혀 있으면 자동으로 나눠요.'],
  ['AI 답변에 있는 개인정보도 지울 수 있나요?', '네. AI 답변은 자동으로 고치지 않지만, 정리 단계에서 글을 드래그해 직접 가리거나 지울 수 있어요. 내려받기 전에 AI 답변에 전화번호·이메일 형식이 남아 있으면 따로 알려 드려요.'],
  ['정리본에 고친 흔적이 남나요?', '고를 수 있어요. "표시함"이면 {가림}, {순화: 너무}처럼 바뀐 곳이 보이고, "표시 안 함"이면 바뀐 글만 남아요.'],
  ['파일로 올릴 수도 있나요?', '네. "파일로 올리기"에서 Claude·ChatGPT 공식 내보내기 파일(.zip)이나 대화를 저장한 .md, .txt를 올릴 수 있어요. PDF는 역할 구분이 사라져서 받지 않아요.'],
];
function Faq() {
  return (
    <section className="mt-24 grid grid-cols-1 gap-5 rounded-3xl border border-line bg-surface px-5 py-[26px] shadow-soft xl:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] xl:gap-12 xl:p-10">
      <div>
        <p className={LABEL}>자주 묻는 질문</p>
        <h2 className="mb-3 text-[26px] leading-[1.3] font-bold tracking-[-0.03em] text-ink">쓰기 전에 많이 묻는 것들</h2>
        <p className="mt-1.5 text-[14px] text-muted">이 화면은 시제품이에요. 답에 없는 문제가 생기면 화면에 뜬 메시지를 그대로 알려 주세요.</p>
      </div>
      <div className="faq">
        {FAQ.map(([q, a]) => (
          <details key={q} className="group border-b border-line first:border-t">
            <summary className="relative cursor-pointer py-[18px] pr-10 text-[15.5px] font-medium text-ink">
              {q}
              <span aria-hidden="true" className="absolute top-1/2 right-0 grid size-[26px] -translate-y-1/2 place-items-center rounded-full border border-line bg-surface-2 text-[16px] text-ink transition-colors group-open:border-ink group-open:bg-ink group-open:text-surface">
                <span className="group-open:hidden">+</span><span className="hidden group-open:inline">−</span>
              </span>
            </summary>
            <p className="-mt-1.5 mb-5 max-w-[40em] text-[14px] leading-[1.75] text-muted">{a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
