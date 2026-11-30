// Approved hosts per news source (spec 2026-11-30 §10.3): exact hostname, https only, no wildcard or suffix match.
// Add a host only after nlp_news shows it is used for original articles of that same source.
export const NEWS_LINK_HOSTS = { cafef: ['cafef.vn'], vietstock: ['vietstock.vn'] };

export function newsLink(item) {
  const hosts = Object.hasOwn(NEWS_LINK_HOSTS, item?.source) ? NEWS_LINK_HOSTS[item.source] : null;
  if (!hosts || typeof item.url !== 'string') return null;
  let url;
  try { url = new URL(item.url); } catch { return null; }
  return url.protocol === 'https:' && hosts.includes(url.hostname.toLowerCase()) ? item.url : null;
}
