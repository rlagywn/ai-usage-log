# 04. 데이터 모델

DB는 PostgreSQL을 가정한다(권장 스택 기준, 변경 가능). 서버에는 **가림·순화가 끝난 스냅샷**만 저장한다. 원본 파일과 원문은 저장하지 않는다.

## 1. 테이블

```sql
-- 한 번의 제출 묶음. 열람 링크 하나에 대응한다.
create table reports (
  id                 uuid primary key default gen_random_uuid(),
  public_token_hash  bytea not null unique,   -- SHA-256(공개 토큰)
  manage_token_hash  bytea not null unique,   -- SHA-256(관리 토큰)
  created_at         timestamptz not null default now(),
  expires_at         timestamptz not null,
  revoked_at         timestamptz,
  deleted_at         timestamptz,
  latest_version     int not null default 1,
  view_count         int not null default 0,
  last_viewed_at     timestamptz
);

-- 버전별 스냅샷. 제출할 때마다 한 행이 추가되고 수정되지 않는다(불변).
create table report_versions (
  report_id          uuid not null references reports(id) on delete cascade,
  version            int  not null,
  submitted_at       timestamptz not null default now(),
  schema_version     int  not null,
  dictionary_version text not null,
  provenance_level   text not null check (provenance_level in ('link_attached','file_only','manual_roles')),
  summary            jsonb not null,           -- Summary (서버 계산값)
  payload            jsonb not null,           -- 가림·순화된 SnapshotInput
  payload_bytes      int  not null,
  purged_at          timestamptz,              -- 본문 삭제 시각 (만료 후 보관 기간 경과)
  primary key (report_id, version)
);

-- 열람 이벤트. 시각만 기록한다. IP, 사용자 에이전트는 저장하지 않는다.
create table view_events (
  id         bigserial primary key,
  report_id  uuid not null references reports(id) on delete cascade,
  version    int  not null,
  viewed_at  timestamptz not null default now()
);
create index view_events_report_idx on view_events (report_id, viewed_at desc);

-- 비율 제한 (DB 방식을 쓸 때. 외부 저장소를 쓰면 필요 없음)
create table rate_limit_hits (
  bucket       text not null,                 -- 예: 'create:<ip해시>'
  window_start timestamptz not null,
  hits         int not null default 0,
  primary key (bucket, window_start)
);
```

### 설계 이유
- `report_versions`를 불변 행으로 두면 "제출 후 잠금"이 데이터 수준에서 보장된다. 새 버전은 새 행이다.
- `payload`는 하나의 JSONB다. 열람은 통째로 읽기만 하고 내용으로 검색하지 않는다. 요약(`summary`)과 출처 수준은 열람·관리 화면에서 자주 쓰므로 별도 컬럼으로 뺀다.
- 토큰은 해시만 저장한다. 데이터베이스가 유출돼도 토큰 원문을 알 수 없다. 토큰은 추측이 불가능한 난수(128비트 이상)이므로 단순 SHA-256으로 충분하다(비밀번호처럼 느린 해시가 필요하지 않다).
- 비율 제한용 IP는 원문 대신 솔트가 들어간 해시로만 다룬다.

## 2. 상태 전이

```
생성 ──▶ 활성 ──▶ 만료(expires_at 경과)
            │            │
            ├─ 폐기(revoked_at)      ─▶ 본문 삭제(purged_at)
            └─ 삭제(deleted_at)  ───────────────┘
```

| 상태 | 열람 응답 | 비고 |
|---|---|---|
| 활성 | 200 | |
| 만료 | 410 `EXPIRED` | 만료 후 보관 기간 동안 관리 링크로 연장 가능 |
| 폐기 | 410 `REVOKED` | 되돌릴 수 없음 |
| 삭제 | 410 `DELETED` | 본문은 즉시 삭제, 토큰 해시만 유지 |
| 알 수 없음 | 404 | |

## 3. 보관 기간 [초안 값]

| 대상 | 기간 |
|---|---|
| 활성 스냅샷 | 만료일까지 (기본 14일, 최대 90일) |
| 만료 후 스냅샷 본문 | 7일 후 `payload`를 비운다(`purged_at` 설정) |
| 폐기·삭제된 스냅샷 본문 | 즉시 삭제 |
| 토큰 해시(410 응답용) | 삭제·폐기 후 30일 |
| 열람 이벤트 | 보고서 삭제 시 함께 삭제. 그 전에는 90일 |

보관 기간 값은 개인정보 처리방침과 일치해야 한다 [법무 확인 필요].

## 4. 데이터 최소화 원칙

서버에 저장하지 않는 것:
- 원본 파일, 가리기 전 원문, 순화 전 원문
- IP, 사용자 에이전트, 쿠키 기반 식별자
- 이메일, 이름 등 학생·교수 신원 정보 (가입이 없다)

서버에 저장하는 것:
- 가림·순화된 메시지 세그먼트, 가림 범주, 순화어
- 원본 파일의 SHA-256 해시, 파일 크기, 선택 파일명
- 학생이 입력한 서비스·모델·사용일·공유 링크·메모
- 제출 시각, 버전, 열람 횟수·시각

> 주의: 선택 메모와 공유 링크는 학생이 자유롭게 쓴 텍스트이므로 서버 재검사(전화·이메일·주민번호 형식)를 같은 규칙으로 적용한다.
