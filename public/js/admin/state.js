import { api } from './api.js';

export const state = { data: null };
const listeners = [];
let latest = 0;

export const onData = listener => listeners.push(listener);

export async function refresh() {
  const version = ++latest;
  const data = await api('/api/admin/data');
  if (version !== latest) return;
  state.data = data;
  listeners.forEach(listener => listener(data));
}
