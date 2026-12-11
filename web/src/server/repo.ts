/* DB 읽기·쓰기. 서버에서만 쓴다. */
import { getDb } from './db';

/** "놓친 욕설" 제보 저장. 같은 단어가 이미 대기 중이면 새로 쌓지 않는다 */
export async function createReport(word: string, kind: 'missed' | 'wrong') {
  const db = await getDb();
  const dup = await db.query('SELECT id FROM reports WHERE word = $1 AND kind = $2 AND status = $3 LIMIT 1', [word, kind, 'pending']);
  if (dup.length) return { duplicate: true };
  await db.query('INSERT INTO reports (word, kind) VALUES ($1, $2)', [word, kind]);
  return { duplicate: false };
}
