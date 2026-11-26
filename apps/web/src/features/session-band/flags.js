// NV1 (bands next to the live price, session pulse) and NV2 (settlement calendar, plan vs band, habits): plan.md round 4.
// VITE_NV1=off / VITE_NV2=off hide them (behaviour before 2026-11-25). Restart Vite after changing.
export const NV1 = import.meta.env.VITE_NV1 !== 'off';
export const NV2 = import.meta.env.VITE_NV2 !== 'off';
