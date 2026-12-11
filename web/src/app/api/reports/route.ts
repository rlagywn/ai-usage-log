/**
 * POST /api/reports — "놓친 욕설 / 잘못 잡은 말" 제보. 단어 하나(20자까지)만 받는다.
 * 대화 내용, 문장, 파일 이름은 받지 않는다.
 */
import { connection } from 'next/server';
import { normalizeWord } from '@/lib/core/pattern';
import { createReport } from '@/server/repo';
import { ReportCreate, firstIssue } from '@/server/schemas';
import { clientKey, fail, json, rateLimited, readJson } from '@/server/http';

export async function POST(req: Request) {
  await connection();
  if (rateLimited('report:' + clientKey(req), 10, 60_000)) return fail(429, '제보가 너무 많아요. 잠시 뒤에 다시 보내 주세요.');
  const parsed = ReportCreate.safeParse(await readJson(req));
  if (!parsed.success) return fail(400, firstIssue(parsed.error));
  const word = normalizeWord(parsed.data.word);
  if (!word) return fail(400, '단어는 1~20자로 보내 주세요.');
  try {
    const r = await createReport(word, parsed.data.kind);
    return json({ ok: true, duplicate: r.duplicate }, 201);
  } catch (e) {
    console.error('[api/reports]', e);
    return fail(503, '제보를 저장하지 못했어요.');
  }
}
