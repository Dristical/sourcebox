const TRACKING = /^(utm_.+|fbclid|gclid|dclid|msclkid|igshid|mc_cid|mc_eid|yclid|_ga|_gl|ref_src|ref_url|cmpid|ocid|smid)$/i;

/** The address worth keeping: no tracking codes, no jump to a section. */
export function cleanUrl(url: string): string {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return '';
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return '';
  for (const key of [...u.searchParams.keys()]) if (TRACKING.test(key)) u.searchParams.delete(key);
  // Some apps route with "#/path". Those are real pages; plain "#section" is not.
  if (!/^#!?\//.test(u.hash)) u.hash = '';
  u.username = u.password = '';
  return u.href;
}

/** Two addresses with the same key are the same page. */
export function urlKey(url: string): string {
  const cleaned = cleanUrl(url);
  if (!cleaned) return '';
  const u = new URL(cleaned);
  u.searchParams.sort();
  return `${u.host.replace(/^(www|m|amp)\./, '')}${u.pathname.replace(/\/(index\.html?)?$/, '')}${u.search}${u.hash}`;
}

export function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

export function cleanDoi(text: string): string {
  return /10\.\d{4,9}\/[^\s"<>]+/.exec(text)?.[0].replace(/[.,;)]+$/, '') ?? '';
}
