import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, session } from '../api/client.js';
import { translate } from '../i18n/index.js';
import { useOnline } from '../hooks/useResource.js';

const Context = createContext(null);
const defaults = { language:'en', theme:'light', emailReminders:true };

export function AppProvider({ children }) {
  const [user, setUser] = useState(null);
  const [preferences, setPreferences] = useState(defaults);
  const [ready, setReady] = useState(!session.read());
  const online = useOnline();

  const signOut = useCallback(() => { session.clear(); setUser(null); setReady(true); }, []);
  useEffect(() => {
    const expire = () => signOut();
    window.addEventListener('dentcare:expired', expire);
    return () => window.removeEventListener('dentcare:expired', expire);
  }, [signOut]);

  useEffect(() => {
    let active = true;
    if (!session.read()) return;
    api('/me').then(async ({ data }) => {
      if (!active) return;
      setUser(data);
      const result = await api('/me/preferences').catch(() => null);
      if (active && result) setPreferences(result.data);
    }).finally(() => { if (active) setReady(true); }).catch(() => {});
    return () => { active = false; };
  }, []);

  async function authenticate(mode, body, remember) {
    const { data } = await api('/auth/' + mode, { method:'POST', body });
    session.save(data.token,remember);
    const [profile, settings] = await Promise.allSettled([api('/me'), api('/me/preferences')]);
    if (session.read() !== data.token) {
      throw [profile, settings].find((result) => result.status === 'rejected' && result.reason.status === 401)?.reason
        ?? new Error('Session expired');
    }
    const profileData = profile.status === 'fulfilled' ? profile.value.data : {};
    setPreferences(settings.status === 'fulfilled' ? settings.value.data : defaults);
    setUser({...data.user,...profileData});
  }

  async function savePreferences(body) {
    const { data } = await api('/me/preferences', { method:'PUT', body });
    setPreferences(data);
  }
  const t = (key) => translate(preferences.language, key);
  return <Context.Provider value={{ user, setUser, ready, preferences, savePreferences, authenticate, signOut, online, t }}>{children}</Context.Provider>;
}
export function useApp() { return useContext(Context); }
