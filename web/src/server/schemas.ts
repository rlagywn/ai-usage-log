/* 요청 본문 검사(zod) */
import { z } from 'zod';

export const ReportCreate = z.object({
  word: z.string(),
  kind: z.enum(['missed', 'wrong']).default('missed'),
});

export function firstIssue(e: z.ZodError): string {
  return e.issues[0]?.message || '요청 형식이 맞지 않아요.';
}
