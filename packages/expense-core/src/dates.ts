// shortcut: months use the device's local time zone, not the room's. Revisit with the settlement engine (Phase 7).
const pad = (n: number) => String(n).padStart(2, '0');
export const toISODate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
