import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, session } from '../api/client.js';
import { defaults, loadAccount, requestAccess } from '../api/account.js';
import { translate } from '../i18n/index.js';
import { useOnline } from '../hooks/useResource.js';

const Context = createContext(null);

export function AppProvider({children}) {
  const [user,setUser] = useState(null);
  const [preferences,setPreferences] = useState(defaults);
  const [ready,setReady] = useState(() => !session.read());
  const online = useOnline();
  const signOut = useCallback(() => {
    session.clear();
    setUser(null);
    setReady(true);
  }, []);
  useEffect(() => {
    window.addEventListener('dentcare:expired',signOut);
    return () => window.removeEventListener('dentcare:expired',signOut);
  }, [signOut]);

  useEffect(() => {
    const token = session.read();
    if (!token) return;
    const controller = new AbortController();
    loadAccount(token,null,controller.signal).then(account => {
      if (!controller.signal.aborted && session.read() === token) {
        setPreferences(account.preferences);
        setUser(account.user);
      }
    }).catch(error => {
      if (error.code === 'BAD_LOGIN_RESPONSE' && session.read() === token) session.clear();
    }).finally(() => { if (!controller.signal.aborted) setReady(true); });
    return () => controller.abort();
  }, []);

  async function authenticate(mode,body,remember,signal) {
    const result = await requestAccess(mode,body,remember,signal);
    if (result.user && !signal?.aborted) {
      setPreferences(result.preferences);
      setUser(result.user);
    }
    return result;
  }

  async function savePreferences({language,theme,emailReminders}) {
    const token = session.read();
    const { data } = await api('/settings/preferences', {method:'PATCH',body:{language,theme,emailReminders}});
    if (session.read() === token) setPreferences(old => ({...old,...data}));
  }

  const t = key => translate(preferences.language,key);
  return <Context.Provider value={{user,setUser,ready,preferences,savePreferences,authenticate,signOut,online,t}}>{children}</Context.Provider>;
}
export function useApp() { return useContext(Context); }
