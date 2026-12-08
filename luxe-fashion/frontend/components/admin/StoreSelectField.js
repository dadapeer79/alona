import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../../lib/supabase';

/**
 * Loads marketplace stores for authenticated admins.
 * Allows selecting active partner stores or the official ALONA LABEL store
 * without silently assigning partner listings to ALONA LABEL.
 */
export function useAdminStores() {
  const [stores, setStores] = useState([]);
  const [storesLoading, setStoresLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const loadStores = async () => {
      try {
        const { data, error } = await supabase
          .from('stores')
          .select('id, store_code, slug, name, is_alona_official, status')
          .order('is_alona_official', { ascending: false })
          .order('name', { ascending: true });

        if (!error && active) {
          setStores(data || []);
        }
      } catch (err) {
        console.warn('Failed to load stores list:', err?.message);
      } finally {
        if (active) setStoresLoading(false);
      }
    };
    loadStores();
    return () => { active = false; };
  }, []);

  const officialStore = useMemo(
    () => stores.find((s) => s.is_alona_official) || null,
    [stores]
  );

  const storeMap = useMemo(() => {
    const map = {};
    for (const s of stores) map[s.id] = s;
    return map;
  }, [stores]);

  return { stores, officialStore, storeMap, storesLoading };
}

export default function StoreSelectField({
  label = 'Store Ownership *',
  stores = [],
  value = '',
  onChange,
  required = true,
  isEditing = false,
  className = '',
  helperText = '',
}) {
  const activeStores = stores.filter((s) => s.status === 'active');
  const currentNonActive = value && !activeStores.some((s) => s.id === value)
    ? stores.find((s) => s.id === value)
    : null;

  return (
    <div className={className}>
      <label className="block text-xs font-medium text-white/50 uppercase tracking-widest mb-1.5">
        {label}
      </label>
      <select
        required={required && (!isEditing || Boolean(value))}
        value={value || ''}
        onChange={(e) => onChange(e.target.value)}
        className="input-alona w-full bg-[#1a1a1a]"
      >
        {!value && (
          <option value="">
            {isEditing
              ? 'Unassigned (hidden from storefront — select store to publish)'
              : '— Select Approved Store —'}
          </option>
        )}
        {activeStores.map((store) => (
          <option key={store.id} value={store.id}>
            {store.name}
            {store.is_alona_official ? ' (Official ALONA Store)' : ` (${store.store_code})`}
          </option>
        ))}
        {currentNonActive && (
          <option value={currentNonActive.id}>
            {currentNonActive.name} ({currentNonActive.store_code} · {currentNonActive.status})
          </option>
        )}
      </select>
      {isEditing && !value && (
        <p className="text-[11px] text-amber-400/80 mt-1">
          Currently unassigned — hidden on the storefront until assigned to an active store.
        </p>
      )}
      {helperText && (
        <p className="text-[11px] text-white/40 mt-1">{helperText}</p>
      )}
    </div>
  );
}
