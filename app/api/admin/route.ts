import { NextResponse } from "next/server";
import { isAdmin } from "../../../lib/auth";
import { getTicket, putTicket, saveSettings, createTicket, fillCanned, baseUrl, Settings, usingRedis } from "../../../lib/store";
import { snapshot, positionOf } from "../../../lib/queue";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  if (!isAdmin(req)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { list, queue, settings } = await snapshot();
  const history = list
    .filter((t) => t.status === "done" || t.status === "cancelled")
    .sort((a, b) => (b.finishedAt ?? 0) - (a.finishedAt ?? 0))
    .slice(0, 30);
  return NextResponse.json({ queue, history, settings, usingRedis, baseUrl: baseUrl(req) });
}

export async function POST(req: Request) {
  if (!isAdmin(req)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const now = Date.now();

  if (body.action === "settings") {
    const p: Partial<Settings> = {};
    if (typeof body.ownerName === "string") p.ownerName = body.ownerName.slice(0, 30);
    if (typeof body.avgMinutes === "number" && body.avgMinutes > 0) p.avgMinutes = Math.round(body.avgMinutes);
    if (typeof body.open === "boolean") p.open = body.open;
    if (typeof body.cannedMessage === "string") p.cannedMessage = body.cannedMessage.slice(0, 2000);
    return NextResponse.json({ settings: await saveSettings(p) });
  }

  if (body.action === "next") {
    const { queue } = await snapshot();
    for (const t of queue.filter((x) => x.status === "serving")) {
      t.status = "done";
      t.finishedAt = now;
      await putTicket(t);
    }
    const nxt = queue.find((x) => x.status === "waiting");
    if (nxt) {
      nxt.status = "serving";
      nxt.startedAt = now;
      await putTicket(nxt);
    }
    return NextResponse.json({ ok: true, serving: nxt?.no ?? null });
  }

  // 幫別人代抽號碼（例如有人私訊你，你手動幫他排），並回傳罐頭訊息
  if (body.action === "create") {
    const name = String(body.name || "").trim();
    const task = String(body.task || "").trim() || "(私訊來的需求)";
    if (!name) return NextResponse.json({ error: "name required" }, { status: 400 });
    const t = await createTicket({ name, task, source: "chat" });
    const { ahead, settings } = await positionOf(t);
    const link = `${baseUrl(req)}/t/${t.id}?key=${t.ownerKey}`;
    return NextResponse.json({
      ticket: t,
      reply: fillCanned(settings.cannedMessage, { name: t.name, no: t.no, ahead, link }),
    });
  }

  const t = await getTicket(String(body.id || ""));
  if (!t) return NextResponse.json({ error: "not found" }, { status: 404 });
  switch (body.action) {
    case "start":
      t.status = "serving";
      t.startedAt = now;
      break;
    case "done":
      t.status = "done";
      t.finishedAt = now;
      break;
    case "cancel":
      t.status = "cancelled";
      t.finishedAt = now;
      break;
    case "requeue":
      t.status = "waiting";
      t.startedAt = undefined;
      t.finishedAt = undefined;
      break;
    case "approve":
    case "reject":
      if (!t.fastPass) return NextResponse.json({ error: "no fast pass" }, { status: 400 });
      t.fastPass.status = body.action === "approve" ? "approved" : "rejected";
      t.fastPass.decidedAt = now;
      break;
    case "grant": // 老闆直接開 fast pass（不用賄賂）
      t.fastPass = { bribe: "both", note: "老闆特赦", status: "approved", appliedAt: now, decidedAt: now };
      break;
    default:
      return NextResponse.json({ error: "unknown action" }, { status: 400 });
  }
  await putTicket(t);
  return NextResponse.json({ ok: true });
}
