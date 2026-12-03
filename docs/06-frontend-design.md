# 06. 프론트엔드 설계

## 1. 원칙

1. **원문은 브라우저 밖으로 나가지 않는다.** 파일 읽기, 파싱, 후보 탐지, 가림·순화 적용, 해시 계산은 모두 브라우저에서 한다. 서버로 가는 것은 가림·순화된 스냅샷뿐이다.
2. **저장하지 않는다.** 작업 상태는 메모리에만 둔다(계정, 장기 보관이 범위 밖이다). 이탈 시 경고한다.
3. **학생이 확정한다.** 탐지는 후보 제안이고, 결정은 학생이 한다.
4. **바꾼 것은 숨기지 않는다.** 순화, 가림, 제외는 항상 표시되고 개수가 집계된다.
5. 교수 화면은 **프롬프트가 먼저** 보인다.

## 2. 기술 선택 (권장, 확정 전)

| 영역 | 선택 | 이유 | 대안 |
|---|---|---|---|
| 프레임워크 | Next.js(App Router) + TypeScript | 화면과 API를 한 저장소에서 개발·배포 | Vite + React SPA와 별도 API |
| 공유 코어 | `packages/core` (TypeScript, DOM 의존 없음) | 클라이언트와 서버가 같은 파서·탐지·검증 규칙 사용 | 중복 구현(비권장) |
| 스키마 검증 | zod (`SnapshotInput`) | 타입과 검증 한곳에서 관리, OpenAPI와 대조 | valibot 등 |
| 상태 관리 | `useReducer` + Context | 상태가 한 흐름이라 외부 라이브러리 불필요 | Zustand, XState |
| 스타일 | CSS 변수(디자인 토큰) + CSS Modules | 프로토타입 토큰을 그대로 이식, 라이트·다크 | Tailwind |
| 테스트 | Vitest(코어, 컴포넌트), Playwright(e2e), axe(접근성) | | |
| 패키지 관리 | pnpm workspaces | 모노레포 | npm workspaces |

선택은 `docs/08`의 결정 D-10에서 확정한다.

## 3. 저장소 구조 (제안)

```
apps/web/
  app/
    page.tsx                 # 업로드 플로우 (/)
    r/[token]/page.tsx       # 교수 열람
    m/page.tsx               # 학생 관리 (URL 조각 #t= 에서 토큰을 읽음)
    privacy/ terms/ report-abuse/
    api/v1/...               # 백엔드 라우트 (07 문서)
  components/
    flow/   (UploadDropzone, ServiceGuide, FileCard, TranscriptConfirm,
             SessionMetaForm, ProvenanceBadge, ReviewTranscript,
             CandidatePanel, SubmitForm, ShareResult, Stepper)
    viewer/ (ReportHeader, SummaryCard, PromptList, PromptItem,
             ExcludedPlaceholder, IntegrityCard, ExpiredNotice)
    manage/ (ManageDashboard)
    ui/     (Button, Chip, Pill, Banner, LiveRegion)
  lib/
    api-client.ts            # openapi.yaml 에서 생성한 타입 사용
    parse.worker.ts          # 파싱, 탐지, 해시 (Web Worker)
    copy-text.ts             # 모든 사용자 문구 (한국어 한곳에서 관리)
packages/core/
  src/parser/               # 역할 구분, 프론트매터, 경고
  src/detect/               # dictionary.json, normalize, detect
  src/redact/               # 결정 적용 → 세그먼트 변환
  src/snapshot/             # build, zod 스키마
  src/provenance.ts
api/openapi.yaml
```

## 4. 화면과 경로

| 경로 | 화면 | 사용자 | 프로토타입 대응 |
|---|---|---|---|
| `/` | 업로드 플로우(4단계) | 학생 | 학생 화면 |
| `/r/{token}` | 열람 | 교수 | 교수 화면 |
| `/m#t={token}` | 관리 | 학생 | 없음 |
| `/privacy`, `/terms`, `/report-abuse` | 안내 | 모두 | 없음 |

### 업로드 플로우 4단계 (프로토타입에서 검증한 구조)

| 단계 | 화면 | 핵심 요소 |
|---|---|---|
| 1. 올리기 | 큰 드롭 영역 하나, 형식·크기 안내, 예시 파일, 신뢰 문구 3줄, "파일은 어떻게 받나요?"(서비스 탭 + 3단계) | 오류는 원인과 해결 행동을 함께 표시 |
| 2. 확인 | 파일 카드(바꾸기), 대화 본문이 중심, 오른쪽에 세션 정보와 출처 수준 | 메시지별 역할 바꾸기, 제외 |
| 3. 가림·순화 | 사용자 메시지 본문에 후보 표시, 오른쪽에 현황·일괄 적용·목록·편집기 | AI 응답은 접어 둔다 |
| 4. 제출 | 선택 메모, 요약, 제출 | 제출 후 링크 2개 표시, 이후 편집 불가 |

참고한 업로드형 서비스의 공통 패턴(텍스트 구조 기준으로 확인, 시각 요소는 확인하지 못함): 큰 드롭 영역 하나로 시작, 허용 형식을 영역 바로 아래에 표시, 예시로 해 보기, 파일 받는 법 단계 안내, 업로드 시점의 개인정보 문구, 업로드 후 영역을 파일 카드로 교체, 결과 화면은 작업 대상이 중심(Squoosh, Epoch Chat Stats, Kapwing Netflix Wrapped, wrapped.sdan.io, iLovePDF).

## 5. 상태 설계

```ts
type FlowState = {
  step: 1 | 2 | 3 | 4;
  sessions: SessionDraft[];        // 최대 5개
  activeSession: number;
  decisions: Record<string, Decision>;  // 키: `${sessionId}:${msg}:${start}:${text}`
  note: Note;
  submit: { status: 'idle' | 'sending' | 'done' | 'error'; result?: CreateReportResult; error?: Problem };
  locked: boolean;                 // 제출 후 true
  version: number;
};
type SessionDraft = {
  id: string; fileName: string; fileSize: number; fileHash: string;
  messages: ParsedMessage[];       // role, label, text, excluded
  parse: { roleMarkersFound: number; manualRoleEdits: number };
  meta: { service; model; usedOn; shareUrl; fromFile: {...} };
  candidates: Candidate[];         // 파생 데이터. messages 가 바뀌면 다시 계산
};
type Decision = { mode: 'keep' | 'mask' | 'soften'; rep?: string; custom?: boolean };
```

규칙(불변식):
- `candidates`와 요약 수치(확인 필요 수, 순화·가림·그대로 수, 출처 수준)는 **파생 값**이다. 별도로 저장하지 않고 선택자(selector)로 계산한다.
- 결정은 키로 저장하므로 역할을 바꾸거나 메시지를 제외했다 되돌려도 유지된다.
- `locked`가 true이면 편집 액션(역할 변경, 제외, 결정, 일괄 적용, 파일 교체, 제출)을 reducer가 거절한다. UI 비활성화는 보조 수단이다.
- 새 버전 액션만 `locked`를 풀고 `version`을 올린다.
- 제출 가능 조건: 모든 세션에서 확인 필요 0건, 세션 1개 이상, 서버 `validate` 통과.

### 이벤트
`FILE_SELECTED → PARSED | PARSE_FAILED`, `ROLE_TOGGLED`, `EXCLUDE_TOGGLED`, `META_CHANGED`, `DECISION_SET`, `BATCH_SOFTEN`, `BATCH_MASK`, `STEP_GO`, `SUBMIT_START → SUBMIT_OK | SUBMIT_FAIL`, `NEW_VERSION`, `RESET`.

## 6. 모듈 설계 (core)

| 모듈 | 함수 | 설명 |
|---|---|---|
| parser | `parseSession(text): {messages, meta, roleMarkersFound}` | `docs/05` 규칙 |
| detect | `detect(messages): Candidate[]` | 사용자 메시지만. 사전 + 정규식 |
| redact | `applyDecisions(messages, candidates, decisions): Message[]` | 세그먼트로 변환. 제외 메시지는 내용 제거 |
| snapshot | `buildSnapshot(draft): SnapshotInput` | zod 검증 포함 |
| provenance | `computeProvenance(session)` | 서버도 같은 함수로 재계산 |
| hash | `sha256(bytes)` | Web Crypto. 지원 안 되면 해시 없음으로 표시하고 제출 막음(P0이므로) [결정 필요] |

## 7. 성능과 Web Worker

- 파일 읽기, 디코딩, 파싱, 탐지, 해시는 Web Worker에서 처리한다. 실패하면 메인 스레드로 대체한다.
- 5MB 이하 제한은 클라이언트에서 먼저 검사한다(서버도 다시 검사).
- 긴 대화(수백 메시지)는 3단계 본문을 가상 스크롤로 렌더링한다 [측정 후 도입 결정].
- 정규식은 치명적 역추적(ReDoS)이 없는지 사전 패턴마다 검토한다. 긴 입력에 대한 시간을 측정하는 테스트를 둔다.

## 8. 교수 열람 화면 설계 (프롬프트 중심)

1. **맨 위 요약**: 프롬프트 수, 서비스, 사용일, 출처 수준, 제외·가림·순화 개수
2. **프롬프트 목록**: 사용자 메시지를 번호순으로 보여 준다. 각 프롬프트 아래에 이어지는 AI 응답을 `접기`로 둔다.
   - 짝짓기 규칙: 사용자 메시지 다음에 나오는 AI 메시지들(다음 사용자 메시지 전까지)을 그 프롬프트의 응답으로 묶는다.
   - 대화가 AI 메시지로 시작하면 "프롬프트 없음" 그룹으로 앞에 둔다.
   - 제외된 사용자 메시지는 "학생이 제외한 프롬프트", 제외된 AI 메시지는 "제외된 응답"으로 표시한다. 내용은 응답 데이터에 없다.
3. **세션이 여러 개면** 세션 탭 또는 구역으로 구분한다.
4. **학생 메모**(있을 때만), **무결성**(원본 파일 해시, 제출 시각, 버전, 잠금), **면책 문구**를 아래에 둔다.
5. **만료·폐기·삭제** 링크는 전용 안내 페이지(410)를 보여 준다.

## 9. 안전한 렌더링

- 사용자 텍스트는 항상 React 텍스트 노드로 렌더링한다. `dangerouslySetInnerHTML`을 쓰지 않는다.
- MVP는 마크다운을 렌더링하지 않고 줄바꿈을 보존한 일반 텍스트로 보여 준다(마크다운 렌더링은 XSS 표면을 늘린다).
- 링크(`shareUrl`)는 `https://`만 허용하고 `rel="noopener noreferrer"`, `target="_blank"`로 연다.
- 엄격한 CSP를 적용한다 (07 문서).

## 10. 접근성 체크리스트

- 업로드 영역: 키보드로 열 수 있다(button 역할, Enter·Space).
- 단계 이동 시 포커스를 새 단계 제목으로 옮긴다.
- 상태 변화(파일 읽음, 오류, 제출 완료, 복사 결과)는 `aria-live`로 알린다.
- 색만으로 상태를 구분하지 않는다. 순화는 점선 밑줄과 툴팁(키보드 포커스에서도 표시), 가림은 텍스트 라벨이 있는 막대.
- 표시 줄이기 설정(`prefers-reduced-motion`)에서는 스크롤 애니메이션을 끈다.
- 색 대비는 라이트·다크 모두 측정해 확정한다 [확인 필요].
- 폭 400px에서 가로 스크롤이 없어야 한다.

## 11. 오류 처리

| 상황 | 처리 |
|---|---|
| 파일 형식·크기·빈 파일·깨짐 | 1단계에서 원인과 해결 행동 안내 |
| 네트워크 실패 | 작업 상태 유지, 다시 시도 버튼 |
| 서버 422 `RESIDUAL_PII_*` | 해당 메시지로 이동해 다시 확인하도록 안내 (위반 경로를 메시지 번호로 변환) |
| 429 | `Retry-After` 만큼 기다린 뒤 다시 시도 안내 |
| 410 열람 | 만료·폐기·삭제 사유별 안내 페이지 |
| 관리 토큰 분실 | 복구 불가를 생성 직후 화면에서 명확히 안내 |

## 12. 테스트 계획

| 층 | 도구 | 핵심 시험 |
|---|---|---|
| 코어 단위 | Vitest(표 기반) | 파서 형식, 코드 펜스, 프론트매터, 탐지·제외 사전, 세그먼트 변환 |
| 컴포넌트 | Vitest + Testing Library | 후보 선택·결정, 일괄 적용, 제출 가능 조건, 잠금 |
| e2e | Playwright | 예시 파일 → 결정 → 제출(모의 API) → 열람 화면 |
| **유출 방지** | Playwright | 제출 요청 본문에 원문(욕설, 학번, 전화, 이메일)이 **없다**. 프로토타입 `flow-test.js`의 유출 검사를 이식 |
| 접근성 | axe, 수동 키보드 | 위 체크리스트 |
| 계약 | OpenAPI 대조 | 요청·응답이 `api/openapi.yaml`과 일치 |

`prototype/tests/flow-test.js`(jsdom, 61개 시나리오)가 현재의 기준 동작이다.

## 13. 프로토타입에서 옮길 것과 고칠 것

| 항목 | 내용 |
|---|---|
| 옮김 | 단계 구조, 파일 카드 패턴, 후보 목록과 본문 양방향 선택, 일괄 적용, 출처 수준 표시, 제출 후 잠금과 새 버전 |
| 고침 | 4단계 메모를 선택 항목으로(프로토는 필수), 교수 화면을 프롬프트 중심으로(프로토는 대화 순서 전체), 세션 여러 개 |
| 새로 만듦 | 서버 연동, 관리 페이지, 410 안내, 이탈 경고, 서버 재검사 오류 처리 |
