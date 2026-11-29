// The symbol of the page the chat was opened from: /chat?symbol=FPT.
export function contextFromSearch(search) {
  const value = new URLSearchParams(search).get('symbol')?.trim().toUpperCase();
  return value && /^[A-Z0-9]{3,5}$/.test(value) ? value : null;
}
