# 抽號碼牌 🎫

要我做事？先抽號碼牌。想插隊？請備好 🧋 或 🍪。

## 頁面

| 路徑 | 用途 |
| --- | --- |
| `/` | 排隊看板 + 抽號（名字會遮罩，任務內容不公開） |
| `/t/{id}?key=…` | 個人號碼牌：前面幾位、預估等待、申請 Fast Pass、取消 |
| `/admin` | 後台：叫下一號、完成/取消、審核賄賂、特赦、幫私訊的人代抽號、改罐頭訊息、暫停抽號 |

排隊順序：處理中 → Fast Pass（依核准時間）→ 一般（依號碼）。

## 部署到 Vercel

1. 把這個資料夾推到 GitHub，在 Vercel Import。
2. Vercel 專案 → **Storage / Marketplace → Upstash Redis** → Connect 到專案（會自動注入 `KV_REST_API_URL`、`KV_REST_API_TOKEN`）。
3. Environment Variables 加：
   - `ADMIN_PASSWORD`：後台密碼（必填）
   - `WEBHOOK_SECRET`：聊天工具串接用（要串 U 才需要）
   - `PUBLIC_URL`：（選填）罐頭訊息裡連結用的網址
4. Redeploy。

沒接 Redis 時會用記憶體（只適合本機測試，Vercel 上會掉資料）。

## 私訊自動回罐頭訊息（串 U / Slack / Teams / n8n）

```
POST /api/webhook
x-webhook-secret: <WEBHOOK_SECRET>   （或 ?secret=<WEBHOOK_SECRET>）
{ "name": "發訊息的人", "text": "訊息內容" }
```

會自動幫對方抽號，回傳：

```json
{ "reply": "嗨 Peter 👋 已收到你的需求！你的號碼是 #3…", "text": "（同 reply）", "no": 3, "link": "https://…/t/xxx?key=yyy" }
```

讓聊天機器人把 `reply` 回給對方即可。罐頭訊息可在後台改，可用 `{name}` `{no}` `{ahead}` `{link}`。

還沒串好之前：後台「有人私訊叫我做事」區塊可以手動代抽號，並自動複製罐頭訊息。

## 本機開發

```bash
npm install
npm run dev   # 後台預設密碼 admin（僅開發模式）
```
