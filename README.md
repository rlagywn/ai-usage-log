# AI 활용 기록장

AI와 나눈 대화를 통째로 복사해 붙여넣으면 학생 말과 AI 답변을 나누고, 욕설·개인정보를 찾아 표시하는 웹 서비스입니다.
학생이 순화·삭제·그대로를 고르면 대화창 모양의 한글 PDF로 내려받거나 통째로 복사할 수 있습니다.

- 서비스: https://web-psi-topaz-62.vercel.app/ (로그인 없이 바로 사용)
- 2026.12 ~ · 기획 · 디자인 · 프론트엔드 · API

## 주요 기능

- **대화창 복사본 붙여넣기**: 역할 표시가 없어도 말투·문단 구조로 학생 말과 AI 답변을 나눕니다. 잘못 나뉘면 역할 바꾸기·나누기·합치기로 바로 고칠 수 있습니다.
- **파일로 올리기**: 역할이 적힌 .md·.txt, Claude·ChatGPT 공식 내보내기 .zip을 받습니다.
- **욕설 탐지 API** (`POST /api/detect`): 숫자·기호를 끼우거나, 자모를 풀어 쓰거나, 영문 자판으로 친 표기까지 찾아 원문 위치로 돌려줍니다.
- **개인정보 찾기**: 전화번호·이메일·주민번호 형식과 학번처럼 보이는 숫자를 찾습니다.
- **정리와 내보내기**: 순화·삭제·가림을 고른 결과를 대화창 모양 한글 PDF로 내려받거나 통째로 복사합니다.

## 개인정보 처리

- 서버에는 학생 메시지 글만 보내고, 서버는 검사만 한 뒤 저장하지 않습니다(`no-store`).
- AI 답변, 개인정보 찾기, PDF 만들기는 모두 브라우저 안에서 처리합니다.
- 저장하는 것은 사용자가 직접 제보한 "놓친 욕설" 단어 하나뿐입니다.

## 기술

Next.js 16 · React 19 · TypeScript · Tailwind CSS 4 · @react-pdf/renderer · PostgreSQL(PGlite·Neon) · zod · Vitest · Playwright · Vercel

## 폴더

| 경로 | 내용 |
| --- | --- |
| `web/` | 서비스 코드(Next.js). 실행·API·테스트 방법은 [web/README.md](web/README.md) |
| `docs/` | 초기 기획·명세 문서 |
| `prototype/` | 초기 클릭형 화면 시안과 흐름 테스트 |

## 실행

```bash
cd web
npm install
npm run dev
```

## 테스트

```bash
cd web
npm test           # 로직 단위 테스트 (Vitest)
npm run e2e        # 브라우저 흐름 테스트 (빌드한 서버를 띄운 뒤)
npm run e2e:api    # API 테스트
```

## 참고

탐지가 제대로 되는지 확인하기 위해 테스트 코드와 대화 예시(`web/src/lib/core/fixtures/`)에는 욕설이 그대로 들어 있습니다.
