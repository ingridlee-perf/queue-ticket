import { NextResponse } from "next/server";
import { isWebhook } from "../../../lib/auth";
import { createTicket, fillCanned, baseUrl, getSettings } from "../../../lib/store";
import { positionOf } from "../../../lib/queue";

export const dynamic = "force-dynamic";

/**
 * 給聊天工具（U / Slack / Teams / n8n …）用的通用 webhook。
 * POST /api/webhook  header: x-webhook-secret: <WEBHOOK_SECRET>（或 ?secret=）
 * body: { "name": "發訊息的人", "text": "訊息內容" }
 *   也接受 from / user / sender / message / content 等欄位名
 * 回傳: { reply: "罐頭訊息", no, link }，以及 { text: reply } 方便直接轉發
 */
export async function POST(req: Request) {
  if (!isWebhook(req)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const b = await req.json().catch(() => ({}));
  const pick = (...keys: string[]) => {
    for (const k of keys) {
      const v = b?.[k];
      if (typeof v === "string" && v.trim()) return v.trim();
      if (v && typeof v === "object" && typeof v.name === "string") return v.name.trim();
    }
    return "";
  };
  const name = pick("name", "from", "user", "sender", "userName", "displayName") || "神秘人";
  const text = pick("text", "message", "content", "task", "body") || "(私訊來的需求)";

  const settings = await getSettings();
  if (!settings.open) {
    const reply = `嗨 ${name}，目前暫停收單中 🙏 晚點再來抽號～`;
    return NextResponse.json({ reply, text: reply });
  }
  const t = await createTicket({ name, task: text, source: "chat" });
  const { ahead } = await positionOf(t);
  const link = `${baseUrl(req)}/t/${t.id}?key=${t.ownerKey}`;
  const reply = fillCanned(settings.cannedMessage, { name, no: t.no, ahead, link });
  return NextResponse.json({ reply, text: reply, no: t.no, link });
}

export async function GET() {
  return NextResponse.json({ ok: true, hint: "POST { name, text } with x-webhook-secret header" });
}
