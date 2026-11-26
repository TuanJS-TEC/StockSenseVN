// NV1: forecast bands of the tracked symbols ({ symbol → { forecastStatus, forecastReason, bands } }), loaded once and
// refreshed every minute while a page uses them. Bands come from the API only; nothing here builds one.
import { useEffect, useSyncExternalStore } from 'react';
import { api } from '../../api/index.js';
import { NV1 } from './flags.js';

let state = { loaded: false, error: null, today: null, items: new Map() };
const listeners = new Set();
let users = 0;
let timer = null;

async function load() {
  try {
    const data = await api.market.bands();
    state = { loaded: true, error: null, today: data.today, items: new Map(data.items.map((item) => [item.symbol, item])) };
  } catch (error) {
    state = { ...state, loaded: true, error };
  }
  listeners.forEach((fn) => fn());
}

const subscribe = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
const snapshot = () => state;

export function useBands() {
  useEffect(() => {
    if (!NV1) return undefined;
    users += 1;
    if (!state.loaded) load();
    if (!timer) timer = setInterval(load, 60_000);
    return () => {
      users -= 1;
      if (!users) { clearInterval(timer); timer = null; }
    };
  }, []);
  return useSyncExternalStore(subscribe, snapshot);
}

// UC-33 on the board: pulse profiles of every tracked symbol (rebuilt once a day after the close).
let profiles = { loaded: false, minAdv20Value: null, items: new Map() };
const profileListeners = new Set();
let profileLoading = false;
async function loadProfiles() {
  if (profileLoading) return;
  profileLoading = true;
  try {
    const data = await api.market.pulseProfiles();
    profiles = { loaded: true, minAdv20Value: data.minAdv20Value, items: new Map(data.items.map((item) => [item.symbol, item])) };
  } catch {
    profiles = { ...profiles, loaded: true };
  }
  profileLoading = false;
  profileListeners.forEach((fn) => fn());
}
const subscribeProfiles = (fn) => { profileListeners.add(fn); return () => profileListeners.delete(fn); };

export function usePulseProfiles() {
  useEffect(() => { if (NV1 && !profiles.loaded) loadProfiles(); }, []);
  return useSyncExternalStore(subscribeProfiles, () => profiles);
}
