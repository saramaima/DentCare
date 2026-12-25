import { useCallback, useEffect, useState } from 'react';
import { api } from '../api/client.js';

export function useResource(path, query = {}, refreshKey) {
  const queryKey = JSON.stringify(query);
  const [revision, setRevision] = useState(0);
  const key = JSON.stringify([path,queryKey,refreshKey,revision]);
  const [state, setState] = useState(null);
  const refresh = useCallback(() => setRevision((value) => value + 1), []);
  useEffect(() => {
    if (!path) return;
    let active = true;
    const controller = new AbortController();
    api(path, { query: JSON.parse(queryKey), signal: controller.signal })
      .then((result) => { if (active) setState({key,result}); })
      .catch((error) => {
        if (active && error.name !== 'AbortError') setState({key,result:{error}});
      });
    return () => { active = false; controller.abort(); };
  }, [key,path,queryKey]);
  const result = path && state?.key === key ? state.result : {loading:Boolean(path)};
  return { ...result, refresh };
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

export function useChoices(path, query = {}, refreshKey) {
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
  }, [path,key,revision,refreshKey]);
  return {...state,refresh:() => setRevision((v) => v+1)};
}
