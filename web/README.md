# web — AI 활용 기록장 (Next.js + Tailwind CSS)

AI 대화 기록에서 욕설·개인정보를 지우고 대화창 모양 PDF로 내려받는 서비스입니다. (Next.js 16 App Router + Tailwind CSS 4)

- **욕설 탐지는 서버 엔진**(`POST /api/detect`)이 합니다. 학생 메시지 글만 보내고, AI 답변은 보내지 않습니다. 서버는 검사만 하고 저장하거나 기록하지 않습니다.
- **개인정보(전화·이메일·주민번호·학번) 찾기, 정리, PDF 만들기는 브라우저 안에서** 합니다.
- 서버를 못 쓰면 앱에 든 기본 규칙으로 욕설을 찾습니다.

## 실행

```bash
npm install
npm run dev                  # http://localhost:3000
npm run build && npm start
```

`DATABASE_URL`을 비우면 설치 없이 도는 내장 Postgres(PGlite)가 `.data/pglite`에 만들어집니다(놓친 욕설 제보만 저장).
배포할 때는 Neon 같은 Postgres 주소를 넣으면 됩니다.

## API

| 메서드·경로 | 하는 일 |
|---|---|
| `POST /api/detect` | 욕설 자동 탐지. `{ texts: string[] }`(학생 메시지, 300개·200,000자까지) → 글마다 `{ start, end, text, label, sug }` 목록. 저장하지 않음, 1분 60번까지 |
| `POST /api/reports` | 놓친 욕설 제보. `{ word }` 단어 하나(20자)만, 1분 10번까지 |

### 욕설 엔진 (`src/server/profanity/`)

1. **비튼 표기 풀기** — 한글 사이에 끼운 숫자·기호(`ㅅ1ㅂ`, `씨8빨`), 자모 사이 띄어쓰기(`ㅅ ㅂ`), 풀어 쓴 자모(`ㅆㅣㅂㅏㄹ`)를 원래 글자로. 완성 글자 사이 띄어쓰기는 그대로 둔다("오후 3시 발표")
2. **목록에서 찾기** — 시발·병신·개새끼·좆/존나·지랄·미친·씹·패드립·막말·영어 욕설 계열. 원문 위치로 되돌린다
3. **영문 자판으로 친 한글** — `tlqkf`(시발), `qudtls`(병신)
4. **욕이 아닌 말 제외** — 시발점, 시바견, 씹어 먹다, "영향을 미친 요인", "불이 꺼져요", 허리띠를 졸라매다 등

## 구조

| 경로 | 내용 |
|---|---|
| `src/lib/core/` | 파서, 탐지, 정리·출력, 공식 내보내기(.zip/.json) 읽기. 화면과 분리된 순수 로직 |
| `src/lib/store.ts` | 앱 상태와 동작. 컴포넌트는 `useStore()`로 구독 |
| `src/lib/pdfDoc.tsx` | PDF 만들기(@react-pdf/renderer, 한글 글꼴 Pretendard) |
| `src/server/profanity/` | 욕설 탐지 엔진(비튼 표기 풀기, 목록, 두벌식 자판 변환) |
| `src/server/` | DB 접속(PGlite·Neon), 제보 저장, 요청 검사(zod), 횟수 제한 |
| `src/app/api/` | Route Handlers (`detect`, `reports`) |
| `src/components/` | `App`(머리·단계), `Step1`~`Step4`, 공통 클래스 `ui.tsx` |
| `src/app/globals.css` | Tailwind 테마 토큰(색·글꼴·그림자·브레이크포인트)과 유틸리티로 쓰기 어려운 몇 가지 |

## 테스트

```bash
npm test             # 로직 단위 테스트 (Vitest)
npm run build && npx next start -p 3100   # 다른 터미널에서
npm run e2e          # 실제 브라우저 흐름 테스트 (시스템 Chrome, playwright-core)
npm run e2e:api      # API 테스트 (욕설 탐지·제보)
npm run shots -- <폴더>   # 프로토타입과 같은 조작으로 스크린샷 비교
```

`e2e`는 macOS Chrome 경로를 기본으로 씁니다. 다른 환경은 `CHROME=/path/to/chrome`으로 지정하세요.
