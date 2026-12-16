export type Version = { date: string; text: string };
export type Project = {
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
  kind: "file" | "agent" | "project";
  name: string;
  path: string;
  scope: string;
  content: string;
  create: boolean;
  write: boolean;
};
export type Message = {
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
  id: string;
  project: string;
  agent: string;
  title: string;
  messages: Message[];
  model: string;
};
export type State = {
  user: string;
  setup: boolean;
  configured: boolean;
  rev: number;
  models: Record<string, { input: number; output: number }>;
  model: string;
  agents: Agent[];
  projects: Project[];
  chats: Chat[];
  usage: Record<string, { input: number; output: number; calls: number }>;
  rates?: Record<string, [number, number]>;
};
export type Post = (
  path: string,
  body: unknown,
  done?: (s: State) => void,
) => Promise<void>;
