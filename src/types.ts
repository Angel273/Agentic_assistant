export type Version = { date: string; text: string };
export type Entry = {
  id: string;
  folder: boolean;
  modified: string;
  star: boolean;
  mode: string;
  agents?: string[];
};
export type Project = {
  method?: number;
  records?: EventItem[];
  journal?: { date: string; text: string; source: string }[];
  kind: "project" | "account" | "global";
  account?: string;
  color: string;
  description: string;
  status: string;
  created: string;
  shares: string[];
  nodes: Record<string, Entry>;
  trash: { id: string; name: string; date: string }[];
  id: string;
  name: string;
  files: Record<string, string>;
  history: Record<string, Version[]>;
};
export type Agent = {
  id: string;
  name: string;
  instructions: string;
  scope: string;
  project: string;
  parent: string;
  depth: number;
  create: boolean;
  write: boolean;
  model: string;
};
export type Proposal = {
  kind: "file" | "agent" | "project" | "record" | "account" | "folder" | "move";
  name: string;
  path: string;
  scope: string;
  content: string;
  create: boolean;
  write: boolean;
};
export type Message = {
  semantic?: boolean;
  role: "user" | "model";
  text: string;
  model?: string;
  proposal?: Proposal;
  status?: string;
  sources?: string[];
  tokens?: number;
  version?: string;
  thinking?: number;
  cost?: {
    model: string;
    source: string;
    input: number;
    output: number;
    outputTokens: number;
    cached: number;
    rates: number[];
  } | null;
  reasoning?: boolean;
  cardTool?: boolean;
  inputTokens?: number;
};
export type Chat = {
  archived?: boolean;
  pinned?: boolean;
  origin?: string;
  profile?: string;
  id: string;
  project: string;
  agent: string;
  title: string;
  messages: Message[];
  model: string;
};
export type State = {
  methods?: Method[];
  user: string;
  setup: boolean;
  configured: boolean;
  rev: number;
  models: Record<string, { input: number; output: number }>;
  model: string;
  agents: Agent[];
  projects: Project[];
  spaces: Project[];
  templates: { id: string; name: string; account: string }[];
  chats: Chat[];
  usage: Record<string, { input: number; output: number; calls: number }>;
  rates?: Record<string, [number, number]>;
};
export type Post = (
  path: string,
  body: unknown,
  done?: (s: State) => void,
) => Promise<void>;
export type EventItem = {
  id: string;
  date: string;
  text: string;
  kind: string;
  proof: string;
  owner: string;
  due: string;
  done: boolean;
  step: boolean;
  source: string;
};
export type Method = { date: string; text: string; steps: string[] };
