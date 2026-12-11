export type Role = 'user' | 'ai';
export type Mode = 'keep' | 'mask' | 'soften' | 'delete';
export type ManualMode = 'mask' | 'delete';

export interface Msg {
  role: Role;
  /** 파일에 적힌 역할 표시 그대로(예: "User", "Assistant") */
  label: string;
  text: string;
  excluded: boolean;
}

export interface Parsed {
  msgs: Msg[];
  meta: Record<string, string>;
  /** 역할 표시를 찾은 횟수. 0이면 표시 없이 읽은 것 */
  found: number;
  /** 역할 표시가 없어 말투·문단 모양으로 학생/AI를 추정해 나눴으면 true */
  guessed?: boolean;
  /** 지운 화면 글자(버튼·안내 문구) 줄 수 */
  junk?: number;
}

export type DictGroup = 'profanity' | 'phone' | 'email' | 'rrn' | 'studentId';

export interface DictEntry {
  grp: DictGroup;
  cat: string;
  re: RegExp;
  sug: string[];
  allow: Mode[];
  auto?: boolean;
}

export interface Manual {
  id: number;
  msg: number;
  start: number;
  end: number;
  text: string;
  mode: ManualMode;
}

export interface Cand {
  msg: number;
  start: number;
  end: number;
  text: string;
  cat: string;
  sug: string[];
  allow: Mode[];
  auto: boolean;
  manual: boolean;
  mid?: number;
  mode?: ManualMode;
  key: string;
}

export interface Dec {
  mode?: Mode;
  rep?: string;
  custom?: boolean;
}

export interface DecView {
  mode?: Mode;
  rep?: string;
  custom?: boolean;
  ok: boolean;
}

export interface DetectOn {
  profanity: boolean;
  studentId: boolean;
}

export interface Meta {
  service: string;
  model: string;
  date: string;
  fromFile: { service?: boolean; model?: boolean; date?: boolean };
}

export interface OutOpts {
  format: 'md' | 'pdf';
  marks: 'show' | 'hide';
  includeHash: boolean;
  name: string;
}

export interface Counts {
  pending: number;
  soften: number;
  mask: number;
  keep: number;
  del: number;
  custom: number;
  auto: number;
  manual: number;
  aiEdits: number;
}

export interface Residual {
  msg: number;
  start: number;
  end: number;
  text: string;
  kind: string;
}

export interface Doc {
  show: boolean;
  title: string;
  meta: { service: string; model: string; date: string; hash: string };
  summary: { soften: number; mask: number; del: number; excluded: number; aiEdits: number };
  blocks: { role: Role; text: string }[];
}

/** 공식 내보내기 파일에서 꺼낸 대화 하나 */
export interface ExportConv {
  service: 'Claude' | 'ChatGPT';
  id: string;
  title: string;
  created: string;
  updated: string;
  msgs: Msg[];
}
