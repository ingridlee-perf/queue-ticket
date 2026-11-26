"use client";
import { useEffect, useState, useCallback } from "react";

type FastPass = { bribe: string; note: string; status: string };
type Ticket = {
  id: string; no: number; name: string; task: string; source: string; status: string;
  createdAt: number; fastPass?: FastPass; ownerKey: string;
};
type Settings = { ownerName: string; avgMinutes: number; open: boolean; cannedMessage: string };
type Data = { queue: Ticket[]; history: Ticket[]; settings: Settings; usingRedis: boolean; baseUrl: string };

const EMOJI: Record<string, string> = { drink: "🧋", snack: "🍪", both: "🎁" };
const time = (ms: number) => new Date(ms).toLocaleString("zh-TW", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });

export default function Admin() {
  const [pw, setPw] = useState("");
  const [authed, setAuthed] = useState(false);
  const [data, setData] = useState<Data | null>(null);
  const [err, setErr] = useState("");
  const [settings, setSettings] = useState<Settings | null>(null);
  const [saved, setSaved] = useState(false);
  const [cName, setCName] = useState("");
  const [cTask, setCTask] = useState("");
  const [reply, setReply] = useState("");

  const call = useCallback(
    async (method: "GET" | "POST", body?: object, key = pw) => {
      const r = await fetch("/api/admin", {
        method,
        headers: { "content-type": "application/json", "x-admin-key": key },
        body: body ? JSON.stringify(body) : undefined,
        cache: "no-store",
      });
      if (r.status === 401) {
        setAuthed(false);
        try { sessionStorage.removeItem("queue:admin"); } catch {}
        throw new Error("密碼錯誤");
      }
      return r.json();
    },
    [pw],
  );

  const load = useCallback(
    async (key = pw) => {
      try {
        const d: Data = await call("GET", undefined, key);
        setData(d);
        setSettings((s) => s ?? d.settings);
        setAuthed(true);
        setErr("");
      } catch (e) {
        setErr((e as Error).message);
      }
    },
    [call, pw],
  );

  useEffect(() => {
    let k = "";
    try { k = sessionStorage.getItem("queue:admin") || ""; } catch {}
    if (k) { setPw(k); load(k); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!authed) return;
    const i = setInterval(() => load(), 15000);
    return () => clearInterval(i);
  }, [authed, load]);

  async function act(action: string, id?: string) {
    await call("POST", { action, id });
    load();
  }

  if (!authed)
    return (
      <section className="panel" style={{ maxWidth: 360, margin: "40px auto" }}>
        <h2>🔐 後台登入</h2>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            try { sessionStorage.setItem("queue:admin", pw); } catch {}
            load(pw);
          }}
        >
          <input type="password" value={pw} onChange={(e) => setPw(e.target.value)} placeholder="ADMIN_PASSWORD" autoFocus />
          <button className="btn block">登入</button>
          {err && <div className="err">{err}</div>}
        </form>
      </section>
    );

  if (!data || !settings) return <div className="empty">讀取中…</div>;

  const pending = data.queue.filter((t) => t.fastPass?.status === "pending");
  const waitingCount = data.queue.filter((t) => t.status === "waiting").length;

  return (
    <>
      <div className="row" style={{ justifyContent: "space-between", marginBottom: 16 }}>
        <div>
          <h1>後台</h1>
          <p className="sub" style={{ margin: 0 }}>
            等待 {waitingCount} 件・賄賂待審 {pending.length} 件
            {!data.usingRedis && " ・⚠️ 未接 Redis，資料只存在記憶體"}
          </p>
        </div>
        <div className="row">
          <button
            className="btn ghost"
            onClick={async () => {
              const s = await call("POST", { action: "settings", open: !settings.open });
              setSettings(s.settings);
            }}
          >
            {settings.open ? "⏸ 暫停抽號" : "▶️ 開放抽號"}
          </button>
          <button className="btn" onClick={() => act("next")}>📣 叫下一號</button>
        </div>
      </div>

      <div className="grid">
        <section className="panel">
          <h2>排隊中</h2>
          {data.queue.length === 0 && <div className="empty">沒人排隊，摸魚時間 🐟</div>}
          {data.queue.map((t) => (
            <div key={t.id} className={`adm-item ${t.status}`}>
              <div className="adm-top">
                <span className="qno">#{t.no}</span>
                <b>{t.name}</b>
                {t.status === "serving" && <span className="tag serving">處理中</span>}
                {t.fastPass?.status === "approved" && <span className="tag fast">⚡ FAST</span>}
                {t.source === "chat" && <span className="tag chat">私訊</span>}
              </div>
              <div className="adm-task">{t.task}</div>
              {t.fastPass?.status === "pending" && (
                <div className="copybox" style={{ marginBottom: 8 }}>
                  {EMOJI[t.fastPass.bribe]} 申請 Fast Pass：{t.fastPass.note || "(沒寫要送什麼)"}
                  <div className="row" style={{ marginTop: 8 }}>
                    <button className="btn gold sm" onClick={() => act("approve", t.id)}>收到了，准！</button>
                    <button className="btn ghost sm" onClick={() => act("reject", t.id)}>沒收到 / 駁回</button>
                  </div>
                </div>
              )}
              <div className="row">
                <span className="adm-meta">{time(t.createdAt)}</span>
                <span style={{ flex: 1 }} />
                {t.status === "waiting" && <button className="btn ghost sm" onClick={() => act("start", t.id)}>開始</button>}
                {t.status === "serving" && <button className="btn ghost sm" onClick={() => act("requeue", t.id)}>放回隊伍</button>}
                {!t.fastPass || t.fastPass.status === "rejected" ? (
                  <button className="btn ghost sm" onClick={() => act("grant", t.id)}>特赦 ⚡</button>
                ) : null}
                <button className="btn ghost sm" onClick={() => act("done", t.id)}>完成</button>
                <button className="btn ghost sm" onClick={() => confirm(`取消 #${t.no}？`) && act("cancel", t.id)}>取消</button>
              </div>
            </div>
          ))}
        </section>

        <div>
          <section className="panel">
            <h2>💬 有人私訊叫我做事</h2>
            <p className="hint" style={{ marginTop: -6 }}>幫他抽號，產生罐頭訊息直接貼回去</p>
            <label htmlFor="cn">誰</label>
            <input id="cn" value={cName} onChange={(e) => setCName(e.target.value)} />
            <label htmlFor="ct">要做什麼（可貼他的訊息）</label>
            <textarea id="ct" value={cTask} onChange={(e) => setCTask(e.target.value)} />
            <button
              className="btn block"
              disabled={!cName}
              onClick={async () => {
                const j = await call("POST", { action: "create", name: cName, task: cTask });
                setReply(j.reply);
                navigator.clipboard?.writeText(j.reply).catch(() => {});
                setCName("");
                setCTask("");
                load();
              }}
            >
              抽號 + 複製罐頭訊息
            </button>
            {reply && <div className="copybox">{reply}</div>}
          </section>

          <section className="panel" style={{ marginTop: 20 }}>
            <h2>⚙️ 設定</h2>
            <label htmlFor="on">稱呼（顯示在「要 ___ 做事？」）</label>
            <input id="on" value={settings.ownerName} onChange={(e) => setSettings({ ...settings, ownerName: e.target.value })} />
            <label htmlFor="am">每件平均幾分鐘（算預估等待）</label>
            <input id="am" type="number" min={1} value={settings.avgMinutes} onChange={(e) => setSettings({ ...settings, avgMinutes: Number(e.target.value) })} />
            <label htmlFor="cm">罐頭訊息</label>
            <textarea id="cm" rows={6} value={settings.cannedMessage} onChange={(e) => setSettings({ ...settings, cannedMessage: e.target.value })} />
            <p className="hint">可用變數：{"{name}"} {"{no}"} {"{ahead}"} {"{link}"}</p>
            <button
              className="btn block"
              onClick={async () => {
                const s = await call("POST", { action: "settings", ...settings });
                setSettings(s.settings);
                setSaved(true);
                setTimeout(() => setSaved(false), 1500);
              }}
            >
              {saved ? "已儲存 ✓" : "儲存設定"}
            </button>
          </section>

          <section className="panel" style={{ marginTop: 20 }}>
            <h2>最近完成</h2>
            {data.history.length === 0 && <div className="empty">還沒有</div>}
            <ul className="qlist">
              {data.history.map((t) => (
                <li key={t.id}>
                  <span className="qno">#{t.no}</span>
                  <span>{t.name} <span className="adm-meta">{t.status === "done" ? "✅" : "取消"}</span></span>
                  <button className="btn ghost sm" onClick={() => act("requeue", t.id)}>復原</button>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </>
  );
}
