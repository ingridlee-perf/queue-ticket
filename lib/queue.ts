import { allTickets, orderQueue, getSettings, purgeOld, Ticket } from "./store";

/** 回傳某張單前面還有幾人、預估等待分鐘 */
export async function positionOf(t: Ticket) {
  const [list, settings] = await Promise.all([allTickets(), getSettings()]);
  const q = orderQueue(list);
  const idx = q.findIndex((x) => x.id === t.id);
  const ahead = idx < 0 ? 0 : idx;
  return { ahead, etaMinutes: ahead * settings.avgMinutes, settings };
}

export async function snapshot() {
  await purgeOld();
  const [list, settings] = await Promise.all([allTickets(), getSettings()]);
  return { list, queue: orderQueue(list), settings };
}
