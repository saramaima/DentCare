import { afterEach, expect, test, vi } from 'vitest';
import { api, session } from '../src/api/client.js';

afterEach(() => vi.unstubAllGlobals());

test('posts exactly the contract booking fields using a bearer token', async () => {
  const storage = new Map();
  vi.stubGlobal('sessionStorage', {
    getItem: (name) => storage.get(name),
    setItem: (name,value) => storage.set(name,value),
  });
  const fetcher = vi.fn(async () => ({ok:true,json:async () => ({success:true,data:{id:2,status:'CONFIRMED'}})}));
  vi.stubGlobal('fetch',fetcher);
  session.save('test-token');
  const request = {doctorId:7,serviceId:2,startAt:'2027-01-10T10:00:00+02:00'};
  await expect(api('/appointments',{method:'POST',body:request})).resolves.toMatchObject({data:{status:'CONFIRMED'}});
  expect(fetcher).toHaveBeenCalledWith('/api/v1/appointments',expect.objectContaining({
    method:'POST', headers:{Accept:'application/json','Content-Type':'application/json',Authorization:'Bearer test-token'},
    body:JSON.stringify(request),cache:'no-store',
  }));
});

test('an old unauthorized response does not clear a newer session', async () => {
  const storage = new Map();
  vi.stubGlobal('sessionStorage', {
    getItem: (name) => storage.get(name),
    setItem: (name,value) => storage.set(name,value),
    removeItem: (name) => storage.delete(name),
  });
  const dispatchEvent = vi.fn();
  vi.stubGlobal('window',{dispatchEvent});
  let reply;
  vi.stubGlobal('fetch',() => new Promise((resolve) => {reply = resolve;}));
  session.save('old-token');
  const pending = api('/me');
  session.save('new-token');
  reply({ok:false,status:401,json:async () => ({success:false,error:{code:'FORBIDDEN'}})});
  await expect(pending).rejects.toMatchObject({status:401});
  expect(session.read()).toBe('new-token');
  expect(dispatchEvent).not.toHaveBeenCalled();
});

test('the remember option persists the demo or API session and sign-out clears it', () => {
  function storage() {
    const entries = new Map();
    return {
      getItem: (key) => entries.get(key),
      setItem: (key,value) => entries.set(key,value),
      removeItem: (key) => entries.delete(key),
    };
  }
  vi.stubGlobal('sessionStorage',storage());
  vi.stubGlobal('localStorage',storage());
  session.save('remembered',true);
  expect(session.read()).toBe('remembered');
  expect(sessionStorage.getItem('dentcare.session')).toBeUndefined();
  session.save('temporary');
  expect(localStorage.getItem('dentcare.session')).toBeUndefined();
  expect(session.read()).toBe('temporary');
  session.clear();
  expect(session.read()).toBeUndefined();
});
