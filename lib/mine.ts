"use client";
// 在瀏覽器記住「我抽過的號碼」，讓拿號的人之後回來還能申請 Fast Pass
type Mine = Record<string, string>; // id -> ownerKey
const K = "queue:mine";
export function loadMine(): Mine {
  try { return JSON.parse(localStorage.getItem(K) || "{}"); } catch { return {}; }
}
export function rememberMine(id: string, key: string) {
  try { localStorage.setItem(K, JSON.stringify({ ...loadMine(), [id]: key })); } catch {}
}
