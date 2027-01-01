import { useEffect, useMemo, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { badgeHistoryKey, mergeBadgeUnlocks, parseBadgeHistory } from '../src/badgeCatalog';

type History = { key: string; ids: string[]; readFailed?: boolean };
// Only evaluate after the matching account's product/usage data is loaded.
// Store locally per account; never overwrite an unreadable history.
export function useBadgeHistory(scope: string, enabled: boolean, eligible: readonly string[], cloudIds: readonly string[] = []) {
  const key = badgeHistoryKey(scope);
  const [record, setRecord] = useState<History | null>(null);
  const queue = useRef<Promise<void>>(Promise.resolve());
  useEffect(() => {
    let active = true;
    queue.current.then(() => AsyncStorage.getItem(key)).then(raw => {
      if (active) setRecord({ key, ids: parseBadgeHistory(raw) });
    }).catch(error => {console.warn('[Badge history read]', error);if(active)setRecord({key,ids:[],readFailed:true});});
    return () => { active = false; };
  }, [key]);
  const matching = record?.key === key ? record : null;
  const ids = useMemo(() => mergeBadgeUnlocks(matching?.ids ?? [], enabled ? eligible : [], enabled ? cloudIds : []), [matching, enabled, eligible, cloudIds]);
  useEffect(() => {
    if (!matching || matching.readFailed || !enabled || ids.length === matching.ids.length) return;
    setRecord({ key, ids });
    queue.current = queue.current.then(() => AsyncStorage.setItem(key, JSON.stringify(ids)))
      .catch(error => console.warn('[Badge history write]', error));
  }, [key, matching, enabled, ids]);
  return { ids, ready: !!matching };
}
