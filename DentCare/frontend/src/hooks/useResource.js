import { useCallback, useEffect, useState } from 'react';
import { api } from '../api/client.js';

export function useResource(path, query = {}, refreshKey) {
  const key = JSON.stringify(query);
  const [revision, setRevision] = useState(0);
  const [state, setState] = useState({ loading: true });
  const refresh = useCallback(() => setRevision((value) => value + 1), []);
  useEffect(() => {
    if (!path) { setState({}); return; }
    let active = true;
    const controller = new AbortController();
    setState({ loading: true });
    api(path, { query: JSON.parse(key), signal: controller.signal })
      .then((result) => { if (active) setState(result); })
      .catch((error) => { if (active && error.name !== 'AbortError') setState({ error }); });
    return () => { active = false; controller.abort(); };
  }, [path, key, revision, refreshKey]);
  return { ...state, loading: Boolean(path && state.loading), refresh };
}

export function useOnline() {
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);
  return online;
}

export function useChoices(path, query = {}) {
  const key = JSON.stringify(query);
  const [state, setState] = useState({ loading:true });
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let active = true;
    if (!path) { setState({ data:[] }); return; }
    const controller = new AbortController();
    setState({ loading:true });
    async function load() {
      const all = [];
      let pages = 1;
      for (let page = 1; page <= pages && active; page += 1) {
        const result = await api(path, { query:{...JSON.parse(key),page,limit:100}, signal:controller.signal });
        all.push(...result.data);
        pages = result.meta?.totalPages || 1;
      }
      if (active) setState({ data:all });
    }
    load().catch((error) => { if (active) setState({error}); });
    return () => { active = false; controller.abort(); };
  }, [path,key,revision]);
  return {...state,refresh:() => setRevision((v) => v+1)};
}
