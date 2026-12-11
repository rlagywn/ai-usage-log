'use client';

import { useEffect } from 'react';
import { useStore } from '@/lib/store';
import { Step1 } from './Step1';
import { Step2 } from './Step2';
import { Step3, captureSelection, selectionTouchesBody } from './Step3';
import { Step4 } from './Step4';
import { Brand, cx } from './ui';

const STEPS = ['올리기', '확인', '정리', '내보내기'];

function Stepper() {
  const st = useStore(), S = st.S;
  if (S.step === 1) return null; // 첫 화면은 올리기에 집중한다
  return (
    <div role="group" aria-label="진행 단계" className="mt-6 grid grid-cols-4 gap-0.5 rounded-xl border border-line bg-surface p-1 shadow-soft md:gap-1.5 md:p-1.5">
      {STEPS.map((n, i) => {
        const k = i + 1, cur = S.step === k, done = k < S.step;
        return (
          <button
            key={n} type="button" aria-current={cur ? 'step' : undefined} disabled={k > S.maxStep} onClick={() => st.goto(k)}
            className={cx(
              'flex cursor-pointer flex-col items-center gap-1 rounded-lg px-1 py-2 text-center text-[12px] transition-colors md:flex-row md:gap-2.5 md:px-3 md:py-[9px] md:text-left md:text-[14px]',
              cur ? 'bg-ink font-medium text-surface' : 'text-ink-2 hover:enabled:bg-surface-2',
              'disabled:cursor-not-allowed disabled:text-faint',
            )}
          >
            <span className={cx(
              'inline-grid size-6 flex-none place-items-center rounded-md border font-mono text-[11.5px]',
              cur ? 'border-white/22 bg-white/14 text-surface' : done ? 'border-ink-2 bg-ink-2 text-surface' : 'border-line bg-surface-2 text-muted',
              k > S.maxStep && 'text-faint',
            )}>0{k}</span>
            {n}
          </button>
        );
      })}
    </div>
  );
}

export function App() {
  const st = useStore(), S = st.S;

  // 렌더가 끝난 뒤: 단계 제목으로 포커스, 고른 후보로 스크롤
  useEffect(() => {
    if (st.takeFocusTitle()) document.getElementById('step-title')?.focus();
    const key = st.takeScrollKey();
    if (key) {
      const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      document.getElementById('mk-' + key)?.scrollIntoView?.({ block: 'center', behavior: reduced ? 'auto' : 'smooth' });
    }
  });

  // 화면 아무 데나 파일을 놓아도 읽는다(1단계)
  useEffect(() => {
    const over = (e: DragEvent) => { if (st.S.step !== 1) return; e.preventDefault(); document.body.classList.add('dragging'); };
    const leave = (e: DragEvent) => { if (!e.relatedTarget) document.body.classList.remove('dragging'); };
    const drop = (e: DragEvent) => {
      document.body.classList.remove('dragging');
      if (st.S.step !== 1 || e.defaultPrevented) return;
      e.preventDefault();
      st.handleFile(e.dataTransfer?.files?.[0]);
    };
    document.addEventListener('dragover', over);
    document.addEventListener('dragleave', leave);
    document.addEventListener('drop', drop);
    return () => {
      document.removeEventListener('dragover', over);
      document.removeEventListener('dragleave', leave);
      document.removeEventListener('drop', drop);
    };
  }, [st]);

  // 3단계: 본문을 드래그해서 고른 글을 읽는다
  useEffect(() => {
    const end = (e: Event) => {
      if (st.S.step !== 3) return;
      if (selectionTouchesBody(e.target)) setTimeout(() => captureSelection(st), 0);
    };
    const key = (e: KeyboardEvent) => { if (e.shiftKey || e.key === 'Shift') end(e); };
    document.addEventListener('mouseup', end);
    document.addEventListener('touchend', end);
    document.addEventListener('keyup', key);
    return () => {
      document.removeEventListener('mouseup', end);
      document.removeEventListener('touchend', end);
      document.removeEventListener('keyup', key);
    };
  }, [st]);

  return (
    <div className="mx-auto max-w-[1160px] px-5 pb-12">
      <header className="sticky top-0 z-10 -mx-1 flex flex-wrap items-center justify-between gap-x-6 gap-y-1.5 border-b border-line bg-[rgba(243,242,238,.82)] py-3 backdrop-blur-[10px] backdrop-saturate-[1.4] md:py-4">
        <Brand />
        <p className="hidden items-center gap-2 rounded-full border border-line-2 bg-white/60 px-2.5 py-1 text-[12px] text-muted md:inline-flex">
          <span className="font-medium text-ink">시제품</span>검사한 대화는 저장하지 않습니다 · 예시 속 개인정보는 가상입니다
        </p>
      </header>
      <div className="sr-only" aria-live="polite">{S.live}</div>
      <Stepper />
      <main>
        {S.step === 1 ? <Step1 /> : S.step === 2 ? <Step2 /> : S.step === 3 ? <Step3 /> : <Step4 />}
      </main>
    </div>
  );
}
