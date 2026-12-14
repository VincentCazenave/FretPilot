export type ChatEvent =
  | { type: "text"; delta: string }
  | { type: "tool_call"; id: string; name: string; input: unknown }
  | { type: "tool_result"; id: string; name: string; ok: boolean; result: unknown }
  | { type: "draft"; draft: unknown }
  | { type: "error"; message: string }
  | { type: "done"; mode: "live" | "demo" };

export interface ChatTurn {
  role: "user" | "assistant";
  content: string;
}
