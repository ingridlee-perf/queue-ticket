"use client";
import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { loadMine, rememberMine } from "../lib/mine";

type Q = { id: string; no: number; name: string; status: string; fast: boolean; fastPending: boolean };
type Data = { settings: { ownerName: string; avgMinutes: number; open: boolean }; queue: Q[]; doneToday: number };

export default function Home() {
  const router = useRouter();
  const [data, setData] = useState<Data | null>(null);
  const [mine, setMine] = useState<Record<string, string>>({});
  const [name, setName] = useState("");
  const [task, setTask] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const load = useCallback(async () => {
    const r = await fetch("/api/tickets", { cache: "no-store" });
    if (r.ok) setData(await r.json());
  }, []);

  useEffect(() => {
    setMine(loadMine());
    try { setName(localStorage.getItem("queue:name") || ""); } catch {}
    load();
    const t = setInterval(load, 10000);
    return () => clearInterval(t);
  }, [load]);

  async function take(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr("");
    const r = await fetch("/api/tickets", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name, task }),
    });
    const j = await r.json();
    setBusy(false);
    if (!r.ok) return setErr(j.error || "出錯了");
    rememberMine(j.id, j.ownerKey);
    try { localStorage.setItem("queue:name", name); } catch {}
    router.push(`/t/${j.id}?key=${j.ownerKey}`);
  }

  const serving = data?.queue.find((q) => q.status === "serving");
  const waiting = data?.queue.filter((q) => q.status === "waiting") ?? [];
  const owner = data?.settings.ownerName ?? "我";

  return (
    <>
      <h1>要{owner}做事？先抽號碼牌 🎫</h1>
      <p className="sub">私訊插隊無效。想插隊請申請 Fast Pass（入場費：一杯飲料或一包小餅乾）。</p>

      <section className="board" aria-live="polite">
        <div>
          <div className="label">NOW SERVING 目前處理</div>
          <div className="num">{serving ? String(serving.no).padStart(3, "0") : "---"}</div>
        </div>
        <div className="stats">
          等待中 <b>{waiting.length}</b> 位<br />
          今日完成 <b>{data?.doneToday ?? 0}</b> 件<br />
          每件約 {data?.settings.avgMinutes ?? "-"} 分鐘
        </div>
      </section>

      <div className="grid">
        <section className="panel">
          <h2>排隊名單</h2>
          {!data ? (
            <div className="empty">讀取中…</div>
          ) : data.queue.length === 0 ? (
            <div className="empty">目前沒人排隊，現在抽號最快 ✨</div>
          ) : (
            <ul className="qlist">
              {data.queue.map((q) => (
                <li key={q.id} className={mine[q.id] ? "mine" : ""}>
                  <span className="qno">#{q.no}</span>
                  <span>
                    {mine[q.id] ? <a href={`/t/${q.id}?key=${mine[q.id]}`}>{q.name}（我）</a> : q.name}
                  </span>
                  <span>
                    {q.status === "serving" ? (
                      <span className="tag serving">處理中</span>
                    ) : q.fast ? (
                      <span className="tag fast">⚡ FAST PASS</span>
                    ) : q.fastPending ? (
                      <span className="tag pending">賄賂審核中</span>
                    ) : null}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="panel">
          <h2>抽號碼牌</h2>
          {data && !data.settings.open ? (
            <div className="empty">🚧 目前暫停抽號，晚點再來</div>
          ) : (
            <form onSubmit={take}>
              <label htmlFor="name">你是誰</label>
              <input id="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="名字 / 部門" required maxLength={40} />
              <label htmlFor="task">要我做什麼</label>
              <textarea
                id="task"
                value={task}
                onChange={(e) => setTask(e.target.value)}
                placeholder="越清楚越快做完：要什麼、給什麼資料、什麼時候要"
                required
                maxLength={1000}
              />
              <button className="btn block" disabled={busy}>{busy ? "抽號中…" : "🎫 抽號碼牌"}</button>
              {err && <div className="err">{err}</div>}
            </form>
          )}
        </section>
      </div>
    </>
  );
}
