import { NextResponse } from "next/server";
import { createTicket, publicView } from "../../../lib/store";
import { snapshot } from "../../../lib/queue";

export const dynamic = "force-dynamic";

export async function GET() {
  const { list, queue, settings } = await snapshot();
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);
  return NextResponse.json({
    settings: { ownerName: settings.ownerName, avgMinutes: settings.avgMinutes, open: settings.open },
    queue: queue.map(publicView),
    doneToday: list.filter((t) => t.status === "done" && (t.finishedAt ?? 0) >= startOfDay.getTime()).length,
  });
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const name = String(body.name || "").trim();
  const task = String(body.task || "").trim();
  if (!name || !task) return NextResponse.json({ error: "請填名字跟要我做的事" }, { status: 400 });
  const { settings } = await snapshot();
  if (!settings.open) return NextResponse.json({ error: "目前暫停抽號，晚點再來 🙏" }, { status: 403 });
  const t = await createTicket({ name, task, source: "web" });
  return NextResponse.json({ id: t.id, no: t.no, ownerKey: t.ownerKey });
}
