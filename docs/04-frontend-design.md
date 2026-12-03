# 04. 프론트엔드 설계

서버가 없는 **정적 웹앱** 하나다. 모든 처리는 브라우저 안에서 일어난다.

## 1. 원칙

1. **파일 내용은 브라우저 밖으로 나가지 않는다.** 읽기, 파싱, 탐지, 치환, 출력 생성, 해시 계산 모두 브라우저에서 한다.
2. **저장하지 않는다.** 작업 상태는 메모리에만 둔다(쿠키, 로컬 저장소, 분석 도구로 대화 내용을 남기지 않는다). 이탈 시 경고한다.
3. **학생이 확정한다.** 탐지는 후보 제안이고 결정은 학생이 한다.
4. **지우는 건 실제로 지운다.** 가림·삭제는 덮어쓰기가 아니라 출력 텍스트에서 글자를 치환·제거한다.
5. 바꾼 곳은 표시하는 것이 기본이다(끌 수 있다, 미결정).

## 2. 레퍼런스에서 가져온 설계 패턴

텍스트 구조 기준으로 확인한 것이며 실제 화면의 시각 요소는 확인하지 못했다. CloudConvert와 Presidio 데모는 화면이 자바스크립트로 그려져 UI 구성을 확인하지 못했다.

| 패턴 | 출처 | 반영 |
|---|---|---|
| 첫 화면은 제목, 설명 한 줄, 큰 업로드 영역 하나 | Epoch Chat Stats, iLovePDF, Kapwing Netflix Wrapped | 1단계 히어로 |
| 허용 형식·크기를 업로드 영역 바로 아래에 | Epoch, TinyPNG | `.md .markdown .txt · 5MB까지` |
| "예시로 해 보기" | Kapwing, Squoosh | 예시 파일 버튼 |
| 파일 받는 법을 서비스별 단계 안내로, 업로드 아래에 | Epoch, wrapped.sdan.io, LangChain AI Wrapped | 서비스 탭 + 3단계 |
| 업로드 시점의 구체적인 개인정보 문구 | Squoosh, Epoch, TinyPNG | 신뢰 문구 3줄 |
| 업로드 후 업로드 영역을 파일 카드로 교체 | Nuxeo 가이드 | 파일 카드(바꾸기) |
| 작업 대상이 화면 중심, 설정은 옆 패널 | Squoosh 사용자 의견 | 대화 본문이 중심, 오른쪽 패널 |
| 표시 → 검토 → 적용 → 내려받기 | Smallpdf, ONLYOFFICE, Stirling PDF | 3단계 정리, 4단계 내보내기 |
| 찾을 항목을 범주별로 켜고 끔 | iLovePDF Redact | 찾을 항목 토글 |
| 표시한 항목 목록과 "모두 지우기" | iLovePDF Redact | 정리 목록, 직접 선택 모두 해제 |
| 덮기가 아니라 실제 제거 | Smallpdf, Stirling PDF | 출력은 치환·제거, 화면에 명시 |
| 보내기 전 직접 확인 경고, 자동 탐지의 한계 | iLovePDF, Presidio 문서 | 점검 경고 문구 |
| 형식 선택 | TinyPNG | Markdown / PDF select |
| 구체적인 오류 문구와 해결 행동 | Filestack, Carbon 가이드 | 오류 4종 |

## 3. 기술 선택 (권장, 확정 전)

| 영역 | 선택 | 이유 | 대안 |
|---|---|---|---|
| 빌드/프레임워크 | Vite + React + TypeScript | 서버가 없으니 정적 빌드만 필요 | Next.js 정적 내보내기 |
| 코어 | `packages/core`(TypeScript, DOM 의존 없음) | 파서·탐지·출력을 UI와 분리해 시험 | 단일 패키지 |
| 상태 | `useReducer` + Context | 상태가 한 흐름 | Zustand, XState |
| 스타일 | CSS 변수(토큰) + CSS Modules | 프로토타입 토큰 이식, 라이트·다크 | Tailwind |
| 테스트 | Vitest(코어, 컴포넌트), Playwright(e2e), axe(접근성) | | |
| 호스팅 | 정적 호스팅 | 무료 한도·약관 확인 필요, **응답 헤더(CSP) 설정 가능 여부** 확인 필요 | |

확정은 `docs/05` 결정 D-09.

## 4. 저장소 구조 (제안)

```
apps/web/
  src/
    App.tsx                  # 단계 전환
    steps/ (Upload, Confirm, Clean, Export)
    components/ (Dropzone, FileCard, TurnList, CandidatePanel, SelectionBar,
                 ExportSettings, Preview, Checks, Stepper, LiveRegion)
    copy.ts                  # 모든 사용자 문구(한국어) 한곳에서 관리
    worker/parse.worker.ts   # 읽기, 파싱, 탐지, 해시
packages/core/
  src/parser/ (parseSession, roles, frontmatter)
  src/detect/ (dictionary.json, detect)
  src/clean/  (decisions, manual selections, applyToText)
  src/output/ (buildDoc, toMarkdown, toPaperHTML, printDocument)
  src/check/  (residual)
prototype/                   # 설계 확인용 단일 파일 프로토타입 + 시험
```

## 5. 화면 흐름 (프로토타입에서 검증)

| 단계 | 화면 | 핵심 요소 |
|---|---|---|
| 1. 올리기 | 큰 드롭 영역, 형식·크기, 예시 파일, 신뢰 문구 3줄, 서비스별 받는 법, FAQ | 오류는 원인과 해결 행동 |
| 2. 확인 | 파일 카드(바꾸기), 대화 본문(중심), 오른쪽에 세션 정보 | 메시지별 역할 바꾸기, 제외, 경고 |
| 3. 정리 | 본문에 후보 표시, 오른쪽에 찾을 항목, 선택한 글, 정리 목록, 편집기 | 드래그 선택 가림·삭제, 일괄 적용, 양방향 선택 |
| 4. 내보내기 | 미리보기(중심), 설정(형식, 변경 표시, 해시, 파일 이름), 점검, 내려받기, 변경 내역 | 형식 select, AI 응답 잔여 개인정보 점검, 작업 지우기 |

## 6. 상태 모델

```ts
type State = {
  step: 1 | 2 | 3 | 4;
  file: { name; size; sha256 } | null;
  messages: { role: 'user' | 'ai'; label: string; text: string; excluded: boolean }[];
  meta: { service; model; date; fromFile: { service?; model?; date? } };
  detectOn: { profanity: boolean; studentId: boolean };
  decisions: Record<string, { mode: 'keep'|'mask'|'soften'; rep?: string; custom?: boolean }>;
  manual: { id; msg; start; end; text; mode: 'mask'|'delete' }[];
  out: { format: 'md'|'pdf'; marks: 'show'|'hide'; includeHash: boolean; name: string };
  done: { name; format } | null;
};
```

불변식:
- `candidates`(자동 + 직접 선택), 확인 필요 수, 요약 수치는 **파생 값**이다. 저장하지 않고 선택자로 계산한다.
- 결정은 키로 저장하므로 역할 바꾸기·제외·토글을 되돌려도 유지된다.
- 내보내기 가능 조건: 확인 필요 0건 **그리고** AI 응답 잔여 개인정보 0건.
- 작업 지우기는 모든 상태를 초기값으로 되돌린다.

## 7. 직접 선택 구현 노트

- 정리 단계의 본문은 글 조각 `<span class="t" data-s="시작">`과 후보 `<button class="mk" data-s data-e>`로 렌더링한다. 각 조각이 원문 위치를 가진다.
- 선택은 `mouseup`, `touchend`, Shift 키 뒤 `keyup`에서 읽는다. 선택 범위의 양 끝을 `data-s`를 이용해 원문 offset으로 변환한다. 후보 버튼 안에서 끝나면 후보의 경계로 맞춘다.
- **선택 중에는 본문을 다시 그리지 않는다**(다시 그리면 선택이 풀린다). 선택 바(오른쪽)만 갱신한다.
- 선택 바에서 `가림`/`삭제`를 누르면 그때 한 번 다시 그린다.
- 모바일에서의 선택 동작은 브라우저마다 달라서 실기기 확인이 필요하다 [확인 필요].

## 8. 성능과 Web Worker

- 읽기, 디코딩, 파싱, 탐지, 해시는 Web Worker에서 처리하고 불가하면 메인 스레드로 대체한다.
- 5MB는 클라이언트에서 먼저 검사한다.
- 긴 대화(수백 메시지)는 3단계 본문을 가상 스크롤로 렌더링한다 [측정 후 결정].
- 정규식은 치명적 역추적(ReDoS)이 없는지 항목마다 검토하고, 긴 입력 시간을 측정하는 시험을 둔다.

## 9. 프라이버시의 기술적 보장

- 콘텐츠 보안 정책(CSP): `default-src 'self'; connect-src 'none'; object-src 'none'; base-uri 'none'`. `connect-src 'none'`이면 fetch, XHR, WebSocket이 막혀 사용자 데이터를 보낼 수 없다. 호스팅이 응답 헤더 설정을 지원하는지, 아니면 메타 태그로 대체해야 하는지 확인한다 [확인 필요].
- 폰트·스크립트를 셀프 호스팅해 외부 요청을 없앤다(프로토타입은 Google Fonts를 쓴다).
- e2e 시험에서 네트워크 요청 수 0을 확인한다(프로토타입에서 시험 통과).
- 사용자 안내: 파일이 브라우저 밖으로 나가지 않는다는 사실과 확인 방법(개발자 도구 네트워크 탭).
- 사용 통계가 필요하면 대화 내용 없이 방문 수만 세는 방법을 먼저 확인한다 [확인 필요].

## 10. 안전한 렌더링

- 사용자 텍스트는 항상 텍스트 노드로 렌더링하고 `innerHTML`에 넣을 때는 반드시 이스케이프한다(프로토타입은 `esc()`를 거친다). 마크다운은 렌더링하지 않고 줄바꿈을 보존한 일반 텍스트로 보여 준다.
- 인쇄용 문서도 이스케이프 후 만든다.

## 11. 접근성

- 업로드 영역은 버튼 역할이며 Enter·Space로 연다.
- 단계 이동 시 포커스를 새 단계 제목으로 옮긴다.
- 상태 변화(읽기 완료, 오류, 복사, 저장 시작, 작업 지움)는 `aria-live`로 알린다.
- 색만으로 상태를 구분하지 않는다: 자동 가림은 검은 막대, 직접 선택은 점선 테두리, 확정은 배경색 + 텍스트 변화.
- 모션 줄이기 설정에서 스크롤 애니메이션을 끈다.
- 색 대비는 라이트·다크 모두 측정해 확정한다 [확인 필요]. 폭 400px에서 가로 스크롤이 없어야 한다.

## 12. 프로토타입에서 아직 안 한 것

- 이탈 경고(FR-UP-07), Web Worker, 가상 스크롤
- 같은 단어 일괄 적용, 내 가림 목록(FR-RD-10, 11)
- 사전 확장과 정규화, 실제 서비스 내보내기 파일 검증
- PDF 직접 생성(현재는 인쇄 창 방식), 모바일 실기기 확인
- 셀프 호스팅 폰트, CSP 헤더
- 이 미리보기 환경은 내려받기·인쇄가 막혀 있어 실제 파일 저장은 브라우저에서 따로 확인해야 한다.
