// ============================================
// DETERMINISTIC MARKETPLACE STORE RANKING HELPERS
// Rule: ALONA LABEL (is_alona_official = true) is ALWAYS Priority 1.
// Partner stores follow admin-assigned manual_rank ascending (2, 3, ...).
// ============================================

export function compareStoresByRank(a, b) {
  const officialA = Boolean(a?.is_alona_official);
  const officialB = Boolean(b?.is_alona_official);
  if (officialA !== officialB) return officialB ? 1 : -1;

  const rankA = officialA ? 1 : (Number.isFinite(Number(a?.manual_rank)) ? Number(a.manual_rank) : 100);
  const rankB = officialB ? 1 : (Number.isFinite(Number(b?.manual_rank)) ? Number(b.manual_rank) : 100);
  if (rankA !== rankB) return rankA - rankB;

  const featuredA = Boolean(a?.is_featured);
  const featuredB = Boolean(b?.is_featured);
  if (featuredA !== featuredB) return featuredB ? 1 : -1;

  const scoreA = Number.isFinite(Number(a?.rank_score)) ? Number(a.rank_score) : 0;
  const scoreB = Number.isFinite(Number(b?.rank_score)) ? Number(b.rank_score) : 0;
  if (scoreA !== scoreB) return scoreB - scoreA;

  return String(a?.name || '').localeCompare(String(b?.name || ''));
}

export function sortProductsByStoreRank(products, storeMap) {
  return [...(products || [])].sort((a, b) => {
    const storeA = a?.store || (a?.store_id ? storeMap?.get?.(a.store_id) : null);
    const storeB = b?.store || (b?.store_id ? storeMap?.get?.(b.store_id) : null);

    // Priority 1: ALONA LABEL official store ALWAYS appears first among relevant results
    const officialA = Boolean(storeA?.is_alona_official);
    const officialB = Boolean(storeB?.is_alona_official);
    if (officialA !== officialB) return officialB ? 1 : -1;

    // Priority 2+: Partner stores ordered strictly by admin-assigned manual_rank ascending
    const rankA = Number.isFinite(Number(storeA?.manual_rank)) ? Number(storeA.manual_rank) : 100;
    const rankB = Number.isFinite(Number(storeB?.manual_rank)) ? Number(storeB.manual_rank) : 100;
    if (rankA !== rankB) return rankA - rankB;

    const sponsoredDiff = Number(Boolean(storeB?.is_sponsored)) - Number(Boolean(storeA?.is_sponsored));
    if (sponsoredDiff !== 0) return sponsoredDiff;

    const featuredProdDiff = Number(Boolean(b?.is_featured)) - Number(Boolean(a?.is_featured));
    if (featuredProdDiff !== 0) return featuredProdDiff;

    const timeA = a?.created_at ? new Date(a.created_at).getTime() : 0;
    const timeB = b?.created_at ? new Date(b.created_at).getTime() : 0;
    return timeB - timeA;
  });
}

export function normalizeWebsiteUrl(rawUrl) {
  if (rawUrl === undefined) return { value: undefined, error: null };
  if (rawUrl === null || String(rawUrl).trim() === '') return { value: null, error: null };

  const trimmed = String(rawUrl).trim();
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (!['http:', 'https:'].includes(parsed.protocol)) {
      return { value: null, error: 'Website URL must start with http:// or https://' };
    }
    return { value: parsed.toString(), error: null };
  } catch {
    return { value: null, error: 'Please enter a valid store website URL.' };
  }
}
