import { Redis } from "@upstash/redis";

export type Bribe = "drink" | "snack" | "both";

export type FastPass = {
  bribe: Bribe;
  note: string;
  status: "pending" | "approved" | "rejected";
  appliedAt: number;
  decidedAt?: number;
};

export type Ticket = {
  id: string;
  no: number;
  name: string;
  task: string;
  source: "web" | "chat";
  status: "waiting" | "serving" | "done" | "cancelled";
  createdAt: number;
  startedAt?: number;
  finishedAt?: number;
  fastPass?: FastPass;
  ownerKey: string; // 只有拿號的人知道，用來申請 fast pass / 取消
};

export type Settings = {
  ownerName: string;
  avgMinutes: number;
  open: boolean;
  cannedMessage: string; // 可用 {name} {no} {link} {ahead}
};

export const DEFAULT_SETTINGS: Settings = {
  ownerName: "我",
  avgMinutes: 30,
  open: true,
  cannedMessage:
    "嗨 {name} 👋 已收到你的需求！\n" +
    "你的號碼是 #{no}，前面還有 {ahead} 位。\n" +
    "請到這裡看進度 👉 {link}\n" +
    "想插隊？Fast Pass 需要一杯飲料或一包小餅乾 🧋🍪",
};

const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
const redis = url && token ? new Redis({ url, token }) : null;

// 沒設定 Redis 時（本機開發）用記憶體
type Mem = { tickets: Map<string, Ticket>; counter: number; settings: Settings };
const g = globalThis as unknown as { __queueMem?: Mem };
const mem: Mem = (g.__queueMem ??= { tickets: new Map(), counter: 0, settings: DEFAULT_SETTINGS });

const K_TICKETS = "queue:tickets";
const K_COUNTER = "queue:counter";
const K_SETTINGS = "queue:settings";

export const usingRedis = !!redis;

function rid(len: number) {
  const chars = "abcdefghjkmnpqrstuvwxyz23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(len));
  return Array.from(bytes, (b) => chars[b % chars.length]).join("");
}

export async function getSettings(): Promise<Settings> {
  if (!redis) return mem.settings;
  const s = await redis.get<Settings>(K_SETTINGS);
  return { ...DEFAULT_SETTINGS, ...(s || {}) };
}

export async function saveSettings(patch: Partial<Settings>): Promise<Settings> {
  const next = { ...(await getSettings()), ...patch };
  if (!redis) mem.settings = next;
  else await redis.set(K_SETTINGS, next);
  return next;
}

export async function allTickets(): Promise<Ticket[]> {
  if (!redis) return [...mem.tickets.values()];
  const h = await redis.hgetall<Record<string, Ticket>>(K_TICKETS);
  return h ? Object.values(h) : [];
}

export async function getTicket(id: string): Promise<Ticket | null> {
  if (!redis) return mem.tickets.get(id) ?? null;
  return (await redis.hget<Ticket>(K_TICKETS, id)) ?? null;
}

export async function putTicket(t: Ticket) {
  if (!redis) mem.tickets.set(t.id, t);
  else await redis.hset(K_TICKETS, { [t.id]: t });
}

export async function createTicket(input: { name: string; task: string; source: Ticket["source"] }) {
  const no = redis ? await redis.incr(K_COUNTER) : ++mem.counter;
  const t: Ticket = {
    id: rid(8),
    no,
    name: input.name.trim().slice(0, 40),
    task: input.task.trim().slice(0, 1000),
    source: input.source,
    status: "waiting",
    createdAt: Date.now(),
    ownerKey: rid(24),
  };
  await putTicket(t);
  return t;
}

/** 清掉三天前已完成/取消的單，避免越堆越多 */
export async function purgeOld() {
  const cutoff = Date.now() - 3 * 24 * 3600 * 1000;
  const old = (await allTickets()).filter(
    (t) => (t.status === "done" || t.status === "cancelled") && (t.finishedAt ?? t.createdAt) < cutoff,
  );
  if (!old.length) return;
  if (!redis) old.forEach((t) => mem.tickets.delete(t.id));
  else await redis.hdel(K_TICKETS, ...old.map((t) => t.id));
}

/** 排序規則：正在處理 → Fast Pass（核准順序）→ 一般（號碼順序） */
export function orderQueue(tickets: Ticket[]): Ticket[] {
  const serving = tickets.filter((t) => t.status === "serving").sort((a, b) => (a.startedAt ?? 0) - (b.startedAt ?? 0));
  const waiting = tickets.filter((t) => t.status === "waiting");
  const fast = waiting
    .filter((t) => t.fastPass?.status === "approved")
    .sort((a, b) => (a.fastPass!.decidedAt ?? 0) - (b.fastPass!.decidedAt ?? 0));
  const normal = waiting.filter((t) => t.fastPass?.status !== "approved").sort((a, b) => a.no - b.no);
  return [...serving, ...fast, ...normal];
}

export function maskName(name: string) {
  const chars = [...name];
  if (chars.length <= 1) return name;
  if (chars.length === 2) return chars[0] + "＊";
  return chars[0] + "＊".repeat(Math.min(chars.length - 2, 3)) + chars[chars.length - 1];
}

/** 給一般訪客看的版本（不含任務內容與 ownerKey） */
export function publicView(t: Ticket) {
  return {
    id: t.id,
    no: t.no,
    name: maskName(t.name),
    status: t.status,
    fast: t.fastPass?.status === "approved",
    fastPending: t.fastPass?.status === "pending",
  };
}

export function fillCanned(tpl: string, vars: Record<string, string | number>) {
  return tpl.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m));
}

export function baseUrl(req: Request) {
  if (process.env.PUBLIC_URL) return process.env.PUBLIC_URL.replace(/\/$/, "");
  return new URL(req.url).origin;
}
