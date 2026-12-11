/**
 * POST /api/detect — 욕설 자동 탐지.
 * 요청: { texts: string[] } — 학생 메시지 글만 보낸다(AI 답변은 보내지 않는다)
 * 응답: { engine, results: [[{ start, end, text, label, sug }]] } — texts와 같은 순서
 * 받은 글은 검사에만 쓰고 저장하거나 기록하지 않는다.
 */
import { connection } from 'next/server';
import { z } from 'zod';
import { findProfanity } from '@/server/profanity/engine';
import { clientKey, fail, json, rateLimited, readJson } from '@/server/http';

export const ENGINE_VERSION = 'v1';
const MAX_TEXTS = 300, MAX_TOTAL = 200_000;
const Body = z.object({ texts: z.array(z.string().max(50_000)).max(MAX_TEXTS) });

export async function POST(req: Request) {
  await connection();
  if (rateLimited('detect:' + clientKey(req), 60, 60_000)) return fail(429, '요청이 너무 많아요. 잠시 뒤에 다시 시도해 주세요.');
  const parsed = Body.safeParse(await readJson(req));
  if (!parsed.success) return fail(400, `texts(글 배열, ${MAX_TEXTS}개까지)를 보내 주세요.`);
  const { texts } = parsed.data;
  if (texts.reduce((n, t) => n + t.length, 0) > MAX_TOTAL) return fail(413, '글이 너무 길어요. 200,000자까지 검사할 수 있어요.');
  const results = texts.map((t) => findProfanity(t).map(({ start, end, text, label, sug }) => ({ start, end, text, label, sug })));
  return json({ engine: ENGINE_VERSION, results });
}
