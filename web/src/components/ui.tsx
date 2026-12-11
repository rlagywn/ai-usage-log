import type { ReactNode } from 'react';

/** 조건부 클래스 합치기 */
export function cx(...a: (string | false | null | undefined)[]): string {
  return a.filter(Boolean).join(' ');
}

/* ---------- 공통 클래스 ---------- */
const BTN_BASE =
  'cursor-pointer border font-medium transition-[background-color,box-shadow,transform,border-color] duration-150 ' +
  'disabled:cursor-not-allowed disabled:border-line disabled:bg-surface-2 disabled:text-faint disabled:shadow-none';
const BTN_KIND = {
  primary: 'border-ink bg-ink text-surface shadow-btn hover:enabled:-translate-y-px hover:enabled:bg-black',
  ghost: 'border-line-2 bg-surface text-ink shadow-soft hover:enabled:border-ink-2',
};
const BTN_SIZE = {
  md: 'rounded-[10px] px-4 py-[9px] text-[14px]',
  sm: 'rounded-lg px-[11px] py-1 text-[13px]',
  wide: 'w-full rounded-[10px] px-4 py-3 text-[14px]',
};
export function btn(kind: keyof typeof BTN_KIND = 'primary', size: keyof typeof BTN_SIZE = 'md'): string {
  return cx(BTN_BASE, BTN_KIND[kind], BTN_SIZE[size]);
}

/** 하나만 고르는 버튼(서비스 탭, 처리 방식, 순화어) */
export const CHIP =
  'cursor-pointer rounded-[9px] px-4 py-[7px] text-[14px] text-muted transition-colors duration-150 hover:text-ink ' +
  'aria-pressed:bg-ink aria-pressed:font-medium aria-pressed:text-surface disabled:cursor-not-allowed disabled:text-faint';
export const LINKBTN =
  'cursor-pointer border-0 bg-transparent p-0 font-medium text-ink underline decoration-line-2 decoration-[1.5px] underline-offset-4 hover:decoration-ink';
export const CARD = 'min-w-0 rounded-xl border border-line bg-surface p-6 shadow-soft';
export const H2 = 'mb-3 text-[19px] leading-[1.35] font-bold tracking-[-0.02em] text-ink';
export const LABEL = 'mb-2 text-[12.5px] font-medium tracking-[.02em] text-muted';
export const HINT = 'mt-1.5 text-[13px] text-muted';
/** 제목 바로 아래 설명(위 여백 없음) */
export const LEAD = 'text-[13px] text-muted';
export const TAG = 'text-[12px] font-normal text-muted';
export const FIELD_LABEL = 'mb-[5px] block text-[12.5px] font-medium text-muted';
export const INPUT =
  'w-full rounded-lg border border-line-2 bg-surface px-[11px] py-2 text-[14px] text-ink transition-[border-color,box-shadow] ' +
  'focus:border-accent focus:shadow-[0_0_0_3px_var(--color-accent-soft)] focus:outline-none';
export const WARNBOX = 'mt-3 rounded-[10px] bg-warn-soft px-3.5 py-2.5 text-[13.5px] text-warn';
export const OKBOX = 'mt-3 rounded-[10px] bg-good-soft px-3.5 py-2.5 text-[13.5px] text-good';
export const TOGGLE = 'flex items-start gap-2 py-1 text-[14px]';
export const CTL = 'flex flex-wrap items-center gap-2';
export const ROW = 'flex flex-wrap items-center justify-between gap-2.5';

export function Pill({ tone, children }: { tone?: 'warn' | 'ok'; children: ReactNode }) {
  const t = tone === 'warn'
    ? 'border-transparent bg-warn-soft text-warn'
    : tone === 'ok' ? 'border-transparent bg-good-soft text-good' : 'border-line bg-surface-2 text-ink-2';
  return <span className={cx('rounded-full border px-2.5 py-0.5 text-[12px]', t)}>{children}</span>;
}

export function Brand({ small }: { small?: boolean }) {
  return (
    <span className={cx('inline-flex items-center gap-2.5 font-bold tracking-[-0.02em] text-ink', small ? 'text-[13px]' : 'text-[15px]')}>
      <span aria-hidden="true" className={small ? 'size-[18px] rounded-[5px] brand-mark-sm' : 'size-[26px] rounded-[7px] brand-mark'} />
      AI 활용 기록장
    </span>
  );
}

/* ---------- 아이콘 ---------- */
export const Icon = {
  doc: (c = 'size-5') => (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={c}><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" /><path d="M14 3v5h5M9 13h6M9 17h4" /></svg>
  ),
  lock: (c = 'size-5') => (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={c}><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></svg>
  ),
  bar: (c = 'size-5') => (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={c}><path d="M4 7h16M4 17h10" /><rect x="4" y="10" width="13" height="4" rx="1" fill="currentColor" /></svg>
  ),
  eye: (c = 'size-5') => (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={c}><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></svg>
  ),
  search: (c = 'size-5') => (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={c}><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
  ),
  download: (c = 'size-3.5') => (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={c}><path d="M12 4v11M7 10l5 5 5-5M5 20h14" /></svg>
  ),
  spark: (c = 'size-[15px]') => (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={cx(c, 'fill-current stroke-none')}><path d="M12 3l1.8 4.9L19 9.7l-4.2 3.2L16.2 18 12 15.1 7.8 18l1.4-5.1L5 9.7l5.2-1.8z" /></svg>
  ),
};
