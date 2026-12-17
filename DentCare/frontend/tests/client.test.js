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
