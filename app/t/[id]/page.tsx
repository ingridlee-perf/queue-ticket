"use client";
import { useEffect, useState, useCallback, use } from "react";
import { useSearchParams } from "next/navigation";
import { loadMine, rememberMine } from "../../../lib/mine";

type T = {
  id: string; no: number; name: string; task?: string; status: string;
  fastPass: { bribe: string; status: string } | null;
  ahead: number; etaMinutes: number; isOwner: boolean; ownerName: string;
};

const BRIBES = [
  { k: "drink", e: "🧋", t: "一杯飲料" },
  { k: "snack", e: "🍪", t: "小餅乾" },
  { k: "both", e: "🎁", t: "我全都要" },
];

function eta(min: number) {
  if (min <= 0) return "就是你";
  if (min < 60) return `${min} 分`;
  return `${(min / 60).toFixed(1)} 小時`;
}

export default function TicketPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const sp = useSearchParams();
  const [key, setKey] = useState<string | null>(null);
  const [t, setT] = useState<T | null>(null);
  const [err, setErr] = useState("");
  const [bribe, setBribe] = useState("drink");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const k = sp.get("key") || loadMine()[id] || null;
    if (sp.get("key")) rememberMine(id, sp.get("key")!);
    setKey(k);
  }, [sp, id]);

  const load = useCallback(async () => {
    const r = await fetch(`/api/tickets/${id}${key ? `?key=${encodeURIComponent(key)}` : ""}`, { cache: "no-store" });
    const j = await r.json();
    if (!r.ok) return setErr(j.error || "讀取失敗");
    setT(j);
  }, [id, key]);

  useEffect(() => {
    load();
    const i = setInterval(load, 10000);
    return () => clearInterval(i);
  }, [load]);

  async function act(body: object) {
    setBusy(true);
    setErr("");
    const r = await fetch(`/api/tickets/${id}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ key, ...body }),
    });
    const j = await r.json();
    setBusy(false);
    if (!r.ok) setErr(j.error || "出錯了");
    load();
  }

  if (!t) return <div className="empty">{err || "讀取中…"}</div>;

  const fp = t.fastPass;
  const bribeLabel = BRIBES.find((b) => b.k === fp?.bribe);

  return (
    <>
      <div className="ticket">
        <div className="ticket-head">
          <span>號碼牌 TICKET</span>
          <span>{fp?.status === "approved" ? "⚡ FAST PASS" : "一般排隊"}</span>
        </div>
        {t.status === "serving" && <div className="status-banner serving">🔥 輪到你了！{t.ownerName}正在處理</div>}
        {t.status === "done" && <div className="status-banner done">✅ 已完成，謝謝光臨</div>}
        {t.status === "cancelled" && <div className="status-banner">已取消</div>}
        <div className="ticket-body">
          <div className="ticket-no">{String(t.no).padStart(3, "0")}</div>
          <div className="ticket-name">{t.name}</div>
        </div>
        <div className="tear" />
        {t.status === "waiting" && (
          <div className="ticket-stats">
            <div>前面還有<b>{t.ahead} 位</b></div>
            <div>預估等待<b>{eta(t.etaMinutes)}</b></div>
          </div>
        )}
        {t.task && <div className="ticket-task">{t.task}</div>}
      </div>

      {t.isOwner && t.status === "waiting" && (
        <section className="panel" style={{ maxWidth: 420, margin: "20px auto 0" }}>
          {!fp || fp.status === "rejected" ? (
            <>
              <h2>⚡ 申請 Fast Pass</h2>
              <p className="sub" style={{ marginBottom: 12 }}>
                {fp?.status === "rejected" ? "上次賄賂沒過審 😢 再試一次？" : `準備好賄賂品，送到${t.ownerName}桌上，確認收到後就能插隊。`}
              </p>
              <div className="bribes">
                {BRIBES.map((b) => (
                  <button type="button" key={b.k} className={`bribe ${bribe === b.k ? "on" : ""}`} onClick={() => setBribe(b.k)}>
                    <span className="e">{b.e}</span>
                    <small>{b.t}</small>
                  </button>
                ))}
              </div>
              <label htmlFor="note">要送什麼（讓我期待一下）</label>
              <input id="note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="例：五十嵐 四季春 半糖少冰" maxLength={200} />
              <button className="btn gold block" disabled={busy} onClick={() => act({ action: "fastpass", bribe, note })}>
                送出申請
              </button>
            </>
          ) : fp.status === "pending" ? (
            <div style={{ textAlign: "center" }}>
              <div style={{ fontSize: 40 }}>{bribeLabel?.e}</div>
              <h2>賄賂審核中</h2>
              <p className="sub">把{bribeLabel?.t}送來吧，{t.ownerName}收到後就會幫你插隊。</p>
            </div>
          ) : (
            <div style={{ textAlign: "center" }}>
              <div style={{ fontSize: 40 }}>⚡</div>
              <h2>Fast Pass 已生效</h2>
              <p className="sub">感謝你的{bribeLabel?.t}，你已經在快速通道了。</p>
            </div>
          )}
          {err && <div className="err">{err}</div>}
        </section>
      )}

      {t.isOwner && (
        <div className="row" style={{ justifyContent: "center", marginTop: 16 }}>
          <button
            className="btn ghost sm"
            onClick={() => {
              navigator.clipboard?.writeText(location.href);
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            }}
          >
            {copied ? "已複製 ✓" : "複製我的號碼牌連結"}
          </button>
          {t.status === "waiting" && (
            <button className="btn ghost sm" disabled={busy} onClick={() => confirm("確定不排了？") && act({ action: "cancel" })}>
              不用了，取消
            </button>
          )}
          <a className="btn ghost sm" href="/" style={{ textDecoration: "none" }}>看排隊看板</a>
        </div>
      )}
    </>
  );
}
