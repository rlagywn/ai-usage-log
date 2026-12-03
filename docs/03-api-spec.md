# 03. API 명세

기계가 읽는 정의는 `api/openapi.yaml`(OpenAPI 3.1)이 기준이다. 이 문서는 설계 의도와 규칙을 설명한다. 둘이 다르면 openapi.yaml을 고치거나 이 문서를 고쳐서 맞춘다.

- 기본 경로: `/api/v1`
- 형식: JSON(`application/json`), 오류는 `application/problem+json`
- 인증: 없음. 토큰이 곧 권한이다 (아래 "토큰 모델").
- 수치(크기, 횟수, 기간)는 모두 `[초안 값]`이다.

## 1. 토큰 모델 (계정 없음)

| 토큰 | 용도 | 전달 방식 | 서버 저장 |
|---|---|---|---|
| 공개 토큰 | 교수가 열람 | URL 경로 `/r/{publicToken}` | 해시(SHA-256)만 |
| 관리 토큰 | 학생이 폐기·연장·새 버전·삭제 | 관리 링크 `/m#t={manageToken}`의 **URL 조각(fragment)**. 앱이 읽어 `Authorization: Bearer` 헤더로 보낸다 | 해시만 |

- 둘 다 암호학적 난수 128비트 이상, base64url 인코딩.
- 관리 토큰은 생성 응답에서 **한 번만** 반환한다. 분실하면 복구할 수 없다(계정이 없다).
- 관리 토큰을 URL 조각에 두는 이유: 조각은 서버로 전송되지 않아 서버 로그, Referer에 남지 않는다.
- 공개 토큰은 경로에 있으므로 서버 접근 로그에서 토큰을 마스킹한다.
- 토큰 비교는 해시 비교이며 상수 시간 비교를 쓴다.

## 2. 공통 규칙

### 오류 (RFC 9457 problem details 형태)
```json
{
  "type": "https://example.invalid/problems/residual-pii",
  "title": "스냅샷에 개인정보 패턴이 남아 있습니다",
  "status": 422,
  "detail": "sessions[0].messages[2].segments[1]에서 전화번호 형식이 발견되었습니다.",
  "violations": [
    { "path": "sessions[0].messages[2].segments[1]", "rule": "RESIDUAL_PII_PHONE", "severity": "error" }
  ]
}
```
`type` 도메인은 자리표시자다. 실제 도메인이 정해지면 바꾼다.

### 오류 코드

| HTTP | rule/코드 | 의미 |
|---|---|---|
| 400 | `INVALID_JSON` | JSON 형식 오류 |
| 401 | `MANAGE_TOKEN_REQUIRED` | 관리 토큰 없음 또는 형식 오류 |
| 403 | `MANAGE_TOKEN_INVALID` | 관리 토큰 불일치 |
| 404 | `NOT_FOUND` | 알 수 없는 토큰 |
| 410 | `EXPIRED` / `REVOKED` / `DELETED` | 만료, 폐기, 삭제된 링크 |
| 413 | `PAYLOAD_TOO_LARGE` | 요청 크기 초과 |
| 422 | `SCHEMA_VIOLATION` | 스키마 위반 |
| 422 | `RESIDUAL_PII_PHONE` / `_EMAIL` / `_RRN` | 잔여 개인정보 패턴(오류) |
| 422 | `EXCLUDED_MESSAGE_HAS_CONTENT` | 제외한 메시지에 내용이 들어 있음 |
| 429 | `RATE_LIMITED` | 요청 과다 (`Retry-After` 헤더 포함) |

404와 410을 구분해 알려 주는 이유: 교수가 만료된 링크를 받았을 때 "원래 없는 링크"와 구분해야 학생에게 다시 요청할 수 있다. 다만 토큰 추측 공격을 돕지 않도록 404 응답은 비율 제한을 둔다.

### 한도 [초안 값]
| 항목 | 한도 |
|---|---|
| 요청 본문 | 2MB |
| 세션 수 | 5 |
| 세션당 메시지 수 | 2,000 |
| 텍스트 세그먼트 길이 | 20,000자 |
| 순화어 길이 | 8자 |
| 열람 링크 만료 | 기본 14일, 최대 90일 |
| 생성 요청 | IP당 시간당 10회 |

### 헤더
- 모든 응답: `Cache-Control: no-store`(열람 응답), `X-Content-Type-Options: nosniff`
- 열람 페이지: `X-Robots-Tag: noindex, nofollow`, `Referrer-Policy: no-referrer`

## 3. 엔드포인트

### 3.1 `GET /health`
서버 상태. 200 `{ "status": "ok" }`.

### 3.2 `POST /reports/validate`
저장하지 않고 스냅샷을 검사한다. 제출 직전에 클라이언트가 호출해 서버 재검사 결과를 미리 본다.
- 요청: `SnapshotInput`
- 200: `{ "ok": true, "warnings": [Violation] }`
- 422: 오류(violations 포함)

### 3.3 `POST /reports`
스냅샷을 저장하고 링크를 발급한다.
- 요청 본문: `{ "snapshot": SnapshotInput, "options": { "expiresInDays": 1~90 } }` (`options`는 선택, 기본 14일)
  - 참고: `POST /reports/validate`와 `POST /manage/report/versions`는 본문이 `SnapshotInput` **그대로**이고, 이 엔드포인트만 `options` 때문에 `snapshot`으로 감싼다.
- 201:
```json
{
  "publicUrl": "/r/Z3x...",
  "manageUrl": "/m#t=Q9k...",
  "manageToken": "Q9k...",
  "expiresAt": "2026-12-17T21:40:00Z",
  "version": 1
}
```
- 서버 동작: 스키마 검사 → 잔여 개인정보 검사 → 출처 수준 계산 → 요약 계산 → 저장 → 토큰 해시 저장.
- 오류: 400, 413, 422, 429.

### 3.4 `GET /reports/{publicToken}`
열람용 최신 버전을 반환한다.
- 200: `ReportView` (최신 버전, 버전 목록 요약 포함)
- 404, 410
- 부수 효과: 열람 횟수 +1, 마지막 열람 시각 갱신. 열람 이벤트에는 시각만 기록한다.
- 봇 미리보기(링크 미리보기 크롤러)가 횟수를 올릴 수 있다. 횟수는 "대략의 열람 신호"로 표시하고 정확한 열람 증명으로 쓰지 않는다.

### 3.5 `GET /reports/{publicToken}/versions`
버전 목록. 200 `[{ version, submittedAt, summary }]`.

### 3.6 `GET /reports/{publicToken}/versions/{version}`
특정 버전 열람. 200 `ReportView`, 404, 410. (이 호출은 열람 횟수에 포함한다.)

### 3.7 `GET /manage/report`
인증: 관리 토큰.
- 200: `ManageStatus` — `{ version, expiresAt, revokedAt, viewCount, lastViewedAt, versions: [...] }`
- 401, 403, 410(삭제됨)

### 3.8 `PATCH /manage/report`
만료 연장. 본문 `{ "expiresInDays": 1~90 }`. 현재 시각 기준 재계산하며 최대 90일.
- 200: `ManageStatus`
- 422: 상한 초과

### 3.9 `POST /manage/report/revoke`
링크 폐기. 즉시 열람 불가. 204. 되돌릴 수 없다.

### 3.10 `POST /manage/report/versions`
새 버전 제출. 요청 `SnapshotInput`. 같은 공개 링크에서 최신 버전이 바뀐다. 이전 버전은 보관된다(만료 정책은 동일).
- 201: `{ "version": 2, "submittedAt": "..." }`
- 422, 413, 429

### 3.11 `DELETE /manage/report`
완전 삭제(스냅샷, 버전, 열람 기록). 204. 이후 공개·관리 링크 모두 410(`DELETED`)을 반환하며 토큰 해시만 일정 기간 유지한다 [초안 값: 30일].

### 3.12 후속(범위 밖)
- `GET /reports/{publicToken}/pdf`: 서버 PDF. MVP는 브라우저 인쇄로 대체.
- `POST /feedback/detection-error`: 탐지 오류 제보. 사용자 텍스트가 전송되므로 동의 설계 후 도입.

## 4. 데이터 형식 요약

자세한 스키마는 `api/openapi.yaml`.

### SnapshotInput
```json
{
  "schemaVersion": 1,
  "dictionaryVersion": "2026.12.0",
  "sessions": [ SessionInput ],
  "note": { "purpose": "개념 설명", "why": "...", "verify": "...", "apply": "..." }
}
```

### SessionInput
```json
{
  "label": "세션 1",
  "service": "Claude",
  "model": "",
  "usedOn": "2026-12-03",
  "fieldSources": { "service": "file", "model": "student", "usedOn": "file" },
  "shareUrl": "https://...",
  "fileName": "session-example.md",
  "fileHash": "sha256 hex 64자",
  "fileSize": 1234,
  "parse": { "roleMarkersFound": 6, "manualRoleEdits": 0 },
  "stats": { "keep": 0 },
  "messages": [ Message ]
}
```
- `fileName`은 선택이다. 파일명에 개인정보가 있을 수 있어 클라이언트가 비워서 보낼 수 있다.
- `fileHash`는 원본 파일 바이트의 SHA-256이다. 원본은 서버로 보내지 않는다.

### Message
```json
{
  "index": 3,
  "role": "user",
  "label": "User",
  "excluded": false,
  "segments": [
    { "type": "text", "text": "방금 답변은 " },
    { "type": "softened", "text": "너무", "custom": false, "category": "profanity" },
    { "type": "text", "text": " 길고 어렵다. " },
    { "type": "masked", "category": "pii_student_id", "auto": false }
  ]
}
```
- `excluded: true`이면 `segments`는 없어야 한다(내용을 보내지 않는다).
- 순화(`softened`)는 원문을 포함하지 않는다. 가림(`masked`)은 범주만 포함한다.
- `index`는 원본 파일 안에서의 위치다. 제외된 메시지도 `index`를 유지해 몇 번째가 빠졌는지 보인다.

### ReportView (열람 응답)
`SnapshotInput`의 세션 데이터에 서버 계산값을 더한 것이다.
```json
{
  "version": 1,
  "submittedAt": "2026-12-03T12:40:00Z",
  "expiresAt": "2026-12-17T12:40:00Z",
  "provenance": { "level": "file_only", "reason": "..." },
  "summary": { "promptCount": 3, "aiCount": 3, "excluded": 0, "softened": 2, "masked": 3, "custom": 1, "keep": 0 },
  "sessions": [ ... ],
  "note": { ... },
  "integrity": { "fileHashes": ["..."], "locked": true },
  "versions": [ { "version": 1, "submittedAt": "..." } ],
  "disclaimer": "이 보고서는 학생이 직접 올린 기록이며 사실을 증명하는 문서가 아닙니다."
}
```
- `provenance.level`: `link_attached` | `file_only` | `manual_roles`. 서버가 계산한다. 가장 낮은 세션 수준이 전체 수준이 된다(여러 세션일 때).

## 5. 서버 재검사 규칙

| 규칙 | 심각도 | 내용 |
|---|---|---|
| RESIDUAL_PII_PHONE | 오류 | 텍스트 세그먼트에 전화번호 형식 |
| RESIDUAL_PII_EMAIL | 오류 | 텍스트 세그먼트에 이메일 형식 |
| RESIDUAL_PII_RRN | 오류 | 주민등록번호 형식 |
| POSSIBLE_STUDENT_ID | 경고 | 8~10자리 숫자(학번 추정). 학생이 "그대로"를 선택했을 수 있으므로 거절하지 않는다 |
| EXCLUDED_MESSAGE_HAS_CONTENT | 오류 | 제외 메시지에 `segments`가 있음 |
| SOFTENED_TOO_LONG | 오류 | 순화어 8자 초과 |
| SOFTENED_BANNED | 오류 | 순화어에 비속어 사전 단어 포함 |

패턴 정의는 `docs/05-parser-detector-spec.md`와 같은 코어 라이브러리를 쓴다(클라이언트와 서버가 같은 규칙).

## 6. 버전 관리
- URL에 `v1`을 둔다. 호환되지 않는 변경은 `v2`로 올린다.
- `schemaVersion`은 스냅샷 데이터 형식의 버전이다. 서버는 알려진 버전만 받는다.
- 사전 버전(`dictionaryVersion`)은 저장해 두어 어느 규칙으로 탐지했는지 추적한다.
