import { NextResponse } from "next/server";
import { getTicket, putTicket, maskName, Bribe } from "../../../../lib/store";
import { positionOf } from "../../../../lib/queue";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

export async function GET(req: Request, { params }: Ctx) {
  const { id } = await params;
  const t = await getTicket(id);
  if (!t) return NextResponse.json({ error: "找不到這張號碼牌" }, { status: 404 });
  const key = new URL(req.url).searchParams.get("key");
  const isOwner = !!key && key === t.ownerKey;
  const { ahead, etaMinutes, settings } = await positionOf(t);
  return NextResponse.json({
    id: t.id,
    no: t.no,
    name: isOwner ? t.name : maskName(t.name),
    task: isOwner ? t.task : undefined,
    status: t.status,
    fastPass: t.fastPass ? { bribe: t.fastPass.bribe, status: t.fastPass.status } : null,
    ahead,
    etaMinutes,
    isOwner,
    ownerName: settings.ownerName,
  });
}

const BRIBES: Bribe[] = ["drink", "snack", "both"];

export async function POST(req: Request, { params }: Ctx) {
  const { id } = await params;
  const t = await getTicket(id);
  if (!t) return NextResponse.json({ error: "找不到這張號碼牌" }, { status: 404 });
  const body = await req.json().catch(() => ({}));
  if (body.key !== t.ownerKey) return NextResponse.json({ error: "只有拿號的本人可以操作" }, { status: 403 });

  if (body.action === "fastpass") {
    if (t.status !== "waiting") return NextResponse.json({ error: "這張單已經不在排隊中了" }, { status: 400 });
    if (t.fastPass && t.fastPass.status !== "rejected")
      return NextResponse.json({ error: "已經申請過囉，等我確認收到賄賂 😏" }, { status: 400 });
    const bribe = BRIBES.includes(body.bribe) ? (body.bribe as Bribe) : "drink";
    t.fastPass = { bribe, note: String(body.note || "").slice(0, 200), status: "pending", appliedAt: Date.now() };
  } else if (body.action === "cancel") {
    if (t.status !== "waiting") return NextResponse.json({ error: "已經在處理或結束了" }, { status: 400 });
    t.status = "cancelled";
    t.finishedAt = Date.now();
  } else {
    return NextResponse.json({ error: "unknown action" }, { status: 400 });
  }
  await putTicket(t);
  return NextResponse.json({ ok: true });
}
