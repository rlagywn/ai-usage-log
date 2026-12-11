'use client';

import { decOf } from '@/lib/core/detect';
import { MODE_LABEL } from '@/lib/core/dict';
import { PAPER_CSS, toPaperHTML } from '@/lib/core/output';
import { useStore } from '@/lib/store';
import { LAYOUT, SIDE } from './Step2';
import { H2, HINT, Icon, LINKBTN, OKBOX, ROW, WARNBOX, btn, cx } from './ui';

function Changes() {
  const st = useStore(), S = st.S;
  const rows: { o: string; n: string; k: string; del?: boolean }[] = [];
  S.cands.forEach((c) => {
    const d = decOf(c, S.dec);
    if (!d.ok || d.mode === 'keep') return;
    rows.push({ k: c.key, o: c.text, n: d.mode === 'soften' ? d.rep || '' : MODE_LABEL[d.mode!], del: d.mode === 'delete' });
  });
  S.msgs.forEach((m, i) => { if (m.excluded) rows.push({ k: 'x' + i, o: '메시지 #' + (i + 1), n: '제외' }); });
  if (!rows.length) return <p className={HINT}>바뀐 곳이 없어요.</p>;
  return (
    <div className="grid">
      {rows.map((r) => (
        <div key={r.k} className="grid grid-cols-[minmax(0,1fr)_20px_minmax(0,1fr)] gap-1.5 border-t border-line py-2 text-[13.5px] first:border-t-0">
          <span className="text-muted line-through decoration-faint [overflow-wrap:anywhere]">{r.o}</span>
          <span className="text-faint">→</span>
          <span className={cx('font-medium', r.del ? 'text-bad' : 'text-ink')}>{r.n}</span>
        </div>
      ))}
    </div>
  );
}

function Summary() {
  const st = useStore(), n = st.counts(), mc = st.msgCounts();
  const tiles: [string, number, string][] = [
    ['순화', n.soften, 'bg-accent-soft text-accent'],
    ['삭제', n.del, 'bg-bad-soft text-bad'],
    ['가림', n.mask, 'bg-surface-2 text-ink'],
    ['제외', mc.x, 'bg-surface-2 text-muted'],
  ];
  return (
    <div className="grid grid-cols-4 gap-2">
      {tiles.map(([l, v, c]) => (
        <div key={l} className={cx('rounded-xl px-3 py-2.5', c)}>
          <div className="text-[12px]">{l}</div>
          <div className="font-mono text-[22px] leading-tight font-medium">{v}</div>
        </div>
      ))}
    </div>
  );
}

function Checks() {
  const st = useStore(), n = st.counts(), res = st.residual();
  return (
    <div id="checks">
      {n.aiEdits > 0 && <p className={cx(HINT, 'mt-0')}>AI 답변을 직접 고친 곳이 {n.aiEdits}건 있어요.</p>}
      {res.length > 0 && (
        <>
          <p className={cx(WARNBOX, 'mt-0')} role="alert">AI 답변에 개인정보 형식이 {res.length}건 남아 있어요. 가려야 내려받을 수 있어요.</p>
          {res.map((r, i) => (
            <div key={r.msg + ':' + r.start} className={cx(ROW, 'mt-2 rounded-lg border border-line px-3 py-2')}>
              <span className="text-[13px] [overflow-wrap:anywhere]">#{r.msg + 1} · {r.kind.replace(/^개인정보\(|\)$/g, '')} · {r.text}</span>
              <button type="button" className={btn('primary', 'sm')} onClick={() => st.residMask(i)}>가림</button>
            </div>
          ))}
        </>
      )}
      {n.pending > 0 && (
        <p className={cx(WARNBOX, res.length ? '' : 'mt-0')} role="alert">
          확인이 필요한 항목이 {n.pending}건 남아 있어요. <button type="button" className={LINKBTN} onClick={() => st.goto(3)}>정리로 돌아가기</button>
        </p>
      )}
      {!res.length && n.pending === 0 && <p className={cx(OKBOX, 'mt-0')}>점검 완료 · 남은 욕설 후보와 개인정보 형식이 없어요.</p>}
    </div>
  );
}

export function Step4() {
  const st = useStore(), S = st.S, n = st.counts(), res = st.residual();
  const doc = st.doc();
  const blocked = n.pending > 0 || res.length > 0;
  return (
    <div className={LAYOUT}>
      {/* 왼쪽: 결과 미리보기 */}
      <section className="min-w-0 overflow-hidden rounded-[20px] border border-line-2 bg-surface shadow-card" aria-labelledby="step-title">
        <div className="flex items-center gap-3 border-b border-line px-5 py-3.5">
          <span className="rounded-full border border-line bg-surface-2 px-2 py-0.5 text-[11.5px] font-medium whitespace-nowrap text-muted">PDF</span>
          <h2 id="step-title" tabIndex={-1} className="min-w-0 flex-1 truncate text-center text-[14.5px] font-medium text-ink">내려받을 결과 미리보기</h2>
          <span className="font-mono text-[12px] whitespace-nowrap text-muted">{(S.out.name || '정리본') + '.pdf'}</span>
        </div>
        <div className="bg-surface-2 p-4 md:p-6">
          <div className="mx-auto max-h-[620px] max-w-[640px] overflow-auto rounded border border-paper-line bg-white px-[38px] py-9 shadow-float">
            <style>{PAPER_CSS}</style>
            {/* toPaperHTML은 모든 글을 이스케이프한다(core.test.ts 참고). 실제 PDF(lib/pdfDoc.tsx)와 같은 모양 */}
            <div id="pv-pdf" dangerouslySetInnerHTML={{ __html: toPaperHTML(doc) }} />
          </div>
        </div>
        <details className="group border-t border-line px-5 py-3.5">
          <summary className="flex cursor-pointer items-center justify-between text-[14px] font-medium text-ink">
            바뀐 곳 모아 보기 <span className="text-[12px] font-normal text-muted transition-transform group-open:rotate-180">▾</span>
          </summary>
          <div className="mt-2"><Changes /></div>
        </details>
      </section>

      {/* 오른쪽: 내보내기 */}
      <div className={SIDE}>
        <div className="rounded-xl border border-line bg-surface p-5 shadow-soft">
          <h2 className={H2}>내보내기</h2>
          <Summary />

          <div className="mt-5 flex items-start justify-between gap-4">
            <div>
              <div className="text-[14px] font-medium text-ink">고친 곳 표시</div>
              <p className="text-[12.5px] text-muted">{S.out.marks === 'show' ? '{순화: 너무}처럼 바꾼 곳을 남겨요. 받는 사람이 수정 여부를 알 수 있어요. PDF와 복사 모두 적용돼요.' : '바꾼 글만 남겨요. 받는 사람은 수정 여부를 알 수 없어요. PDF와 복사 모두 적용돼요.'}</p>
            </div>
            <button
              type="button" role="switch" aria-checked={S.out.marks === 'show'} aria-label="고친 곳 표시" id="o-marks"
              onClick={() => st.setOut('marks', S.out.marks === 'show' ? 'hide' : 'show')}
              className={cx('relative h-7 w-12 flex-none cursor-pointer rounded-full transition-colors', S.out.marks === 'show' ? 'bg-ink' : 'bg-line-2')}
            >
              <span className={cx('absolute top-1 size-5 rounded-full bg-white shadow-soft transition-[left]', S.out.marks === 'show' ? 'left-6' : 'left-1')} />
            </button>
          </div>
          <label className="mt-5 block" htmlFor="o-name">
            <span className="mb-1.5 block text-[12.5px] font-medium text-muted">파일 이름</span>
            <span className="flex items-center rounded-lg border border-line-2 bg-surface focus-within:border-accent focus-within:shadow-[0_0_0_3px_var(--color-accent-soft)]">
              <input type="text" id="o-name" value={S.out.name} onChange={(e) => st.setOut('name', e.target.value)}
                className="min-w-0 flex-1 border-0 bg-transparent px-3 py-2 text-[14px] text-ink outline-none" />
              <span className="pr-3 font-mono text-[12.5px] text-muted">.pdf</span>
            </span>
            <span className="mt-1 block text-[12px] text-muted">이름에 개인정보가 있으면 바꿔 주세요.</span>
          </label>

          <div className="mt-5 border-t border-line pt-4">
            <div className="mb-2 text-[12.5px] font-medium text-muted">내려받기 전 점검</div>
            <Checks />
          </div>

          <button type="button" id="btn-export" disabled={blocked || S.exporting} aria-busy={S.exporting} onClick={() => st.doExport()}
            className={cx(btn('primary', 'wide'), 'mt-4 flex items-center justify-center gap-2 py-3.5 text-[15px]')}>
            {S.exporting ? <span aria-hidden="true" className="size-4 animate-spin rounded-full border-2 border-white/30 border-t-white" /> : Icon.download('size-4')}
            {S.exporting ? 'PDF 만드는 중…' : 'PDF 내려받기'}
          </button>
          <button type="button" id="btn-copy" className={cx(btn('ghost', 'wide'), 'mt-2')} disabled={blocked} onClick={() => st.copyChat()}>
            {S.copied ? '✓ 복사했어요 — 원하는 곳에 붙여넣으세요' : '정리된 대화 복사하기'}
          </button>
          <p className="mt-2 text-center text-[12.5px] text-muted">PDF는 처음 한 번 한글 글꼴을 불러오느라 몇 초 걸릴 수 있어요.</p>
          <div id="done-note">
            {S.done && (
              <p className={OKBOX} role="status">
                {S.done.name} 내려받기를 시작했어요. 브라우저의 다운로드 목록에서 확인하세요. 다 끝났으면 “작업 지우기”를 눌러 주세요.
              </p>
            )}
          </div>
          <p className="mt-3 text-[12px] text-muted">자동 탐지가 모든 개인정보를 찾는다고 보장할 수는 없어요. 미리보기를 한 번 훑어보세요.</p>
        </div>
        <div className={ROW}>
          <button type="button" className={btn('ghost')} onClick={() => st.goto(3)}>이전</button>
          <button type="button" className={btn('ghost')} onClick={() => st.reset()}>작업 지우기</button>
        </div>
      </div>
    </div>
  );
}
