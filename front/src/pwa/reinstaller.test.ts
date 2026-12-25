import { describe, expect, it, vi } from 'vitest';
import { reinstallApp, type ReinstallDeps } from './reinstaller';

/** Caches en mémoire, comme CacheStorage. */
function fauxCaches(contenu: Record<string, string[]>) {
  const stores = new Map(Object.entries(contenu).map(([nom, urls]) => [nom, new Map(urls.map((u) => [u, 'ancien']))]));
  const cache = (nom: string) => {
    const s = stores.get(nom)!;
    return {
      keys: async () => [...s.keys()].map((u) => new Request(u)),
      put: async (req: Request, res: Response) => void s.set(req.url, await res.text()),
    } as unknown as Cache;
  };
  return {
    stores,
    api: { keys: async () => [...stores.keys()], open: async (nom: string) => cache(nom), delete: async (nom: string) => stores.delete(nom) } as unknown as CacheStorage,
  };
}

const PRECACHE = 'workbox-precache-v2-http://localhost/';
const URLS = ['http://localhost/index.html', 'http://localhost/assets/index-a.js'];

function worker(state: ServiceWorkerState): ServiceWorker {
  return { state, scriptURL: 'http://localhost/sw.js', postMessage: vi.fn(), addEventListener: vi.fn(), removeEventListener: vi.fn() } as unknown as ServiceWorker;
}

function deps(over: Partial<ReinstallDeps> & { caches: CacheStorage; reg?: Partial<ServiceWorkerRegistration> }): ReinstallDeps & { reload: ReturnType<typeof vi.fn>; flush: ReturnType<typeof vi.fn> } {
  const reg = { update: vi.fn(async () => undefined), installing: null, waiting: null, active: worker('activated'), unregister: vi.fn(async () => true), ...over.reg } as unknown as ServiceWorkerRegistration;
  return {
    online: () => true,
    fetch: vi.fn(async () => new Response('neuf', { status: 200 })) as unknown as typeof fetch,
    serviceWorker: { register: vi.fn(async () => ({ installing: null, waiting: null, active: worker('activated') })), addEventListener: vi.fn() } as unknown as ServiceWorkerContainer,
    registration: () => reg,
    flush: vi.fn(async () => undefined),
    reload: vi.fn(),
    ...over,
  } as ReturnType<typeof deps>;
}

describe('« Mettre à jour l’app »', () => {
  it('sans réseau : refuse, n’envoie rien, n’efface rien', async () => {
    const c = fauxCaches({ [PRECACHE]: URLS, corps3d: ['x'] });
    const d = deps({ caches: c.api, online: () => false });
    expect(await reinstallApp(d)).toBe('hors-ligne');
    expect(d.flush).not.toHaveBeenCalled();
    expect([...c.stores.keys()]).toEqual([PRECACHE, 'corps3d']);
  });

  it('Wi-Fi sans Internet (le serveur ne répond pas) : refuse aussi', async () => {
    const c = fauxCaches({ [PRECACHE]: URLS });
    const d = deps({ caches: c.api, fetch: vi.fn(async () => Promise.reject(new TypeError('réseau'))) as unknown as typeof fetch });
    expect(await reinstallApp(d)).toBe('hors-ligne');
    expect(d.reload).not.toHaveBeenCalled();
  });

  it('même version : envoie la file, retélécharge tout, purge les autres caches, réinstalle le service worker, recharge', async () => {
    const c = fauxCaches({ [PRECACHE]: URLS, 'api-catalogue': ['x'], corps3d: ['y'] });
    const d = deps({ caches: c.api });
    expect(await reinstallApp(d)).toBe('ok');
    expect(d.flush).toHaveBeenCalled();
    expect([...c.stores.keys()]).toEqual([PRECACHE]);
    expect([...c.stores.get(PRECACHE)!.values()]).toEqual(['neuf', 'neuf']);
    expect(d.registration()!.unregister).toHaveBeenCalled();
    expect(d.serviceWorker!.register).toHaveBeenCalledWith('http://localhost/sw.js', { scope: '/' });
    expect(d.reload).toHaveBeenCalled();
  });

  it('coupure pendant le téléchargement : rien d’effacé, l’ancienne version reste, pas de rechargement', async () => {
    const c = fauxCaches({ [PRECACHE]: URLS, corps3d: ['y'] });
    let n = 0;
    const fetchMock = vi.fn(async () => (n++ === 0 ? new Response('{}', { status: 200 }) : n === 2 ? new Response('neuf') : Promise.reject(new TypeError('coupé'))));
    const d = deps({ caches: c.api, fetch: fetchMock as unknown as typeof fetch });
    expect(await reinstallApp(d)).toBe('echec-telechargement');
    expect([...c.stores.keys()]).toEqual([PRECACHE, 'corps3d']);
    expect([...c.stores.get(PRECACHE)!.values()]).toEqual(['ancien', 'ancien']);
    expect(d.registration()!.unregister).not.toHaveBeenCalled();
    expect(d.reload).not.toHaveBeenCalled();
  });

  it('nouvelle version dont l’installation échoue : l’ancienne reste active', async () => {
    const c = fauxCaches({ [PRECACHE]: URLS });
    const d = deps({ caches: c.api, reg: { installing: worker('redundant') } });
    expect(await reinstallApp(d)).toBe('echec-telechargement');
    expect(d.reload).not.toHaveBeenCalled();
    expect([...c.stores.keys()]).toEqual([PRECACHE]);
  });

  it('nouvelle version installée : purge, puis elle prend la main (SKIP_WAITING) et la page recharge', async () => {
    const c = fauxCaches({ [PRECACHE]: URLS, corps3d: ['y'] });
    const attente = worker('installed');
    const d = deps({ caches: c.api, reg: { waiting: attente } });
    expect(await reinstallApp(d)).toBe('ok');
    expect([...c.stores.keys()]).toEqual([PRECACHE]);
    expect(attente.postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' });
    expect(d.serviceWorker!.addEventListener).toHaveBeenCalledWith('controllerchange', expect.any(Function), { once: true });
  });
});
