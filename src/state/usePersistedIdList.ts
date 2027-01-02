import { usePersistedState } from "./usePersistedState";
import { parseStringList } from "./persistedParsers";

/** A saved list of ids in the app config under `key` (a JSON list of strings), with a membership check and a toggle. */
export function usePersistedIdList(key: string) {
  const [ids, setIds] = usePersistedState<string[]>(key, [], { parse: parseStringList });
  const has = (id: string) => ids.includes(id);
  const toggle = (id: string) =>
    setIds((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]));
  return { ids, has, toggle };
}
