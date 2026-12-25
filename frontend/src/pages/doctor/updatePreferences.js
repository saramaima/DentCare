import { useSyncExternalStore } from 'react';

const eventName='dentcare-doctor-updates';
const key=(id)=>'dentcare:doctor:updates:'+id;
function subscribe(callback) {
  window.addEventListener(eventName,callback);
  window.addEventListener('storage',callback);
  return ()=>{
    window.removeEventListener(eventName,callback);
    window.removeEventListener('storage',callback);
  };
}
export function useDoctorUpdates(id) {
  return useSyncExternalStore(subscribe,()=>{
    try {return localStorage.getItem(key(id))!=='off';}
    catch {return true;}
  });
}
export function saveDoctorUpdates(id,enabled) {
  localStorage.setItem(key(id),enabled ? 'on' : 'off');
  window.dispatchEvent(new Event(eventName));
}
