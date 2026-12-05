# ctrl_vis.py — tìm các mặt nhìn thấy từ bên ngoài (dựng mã mặt từ nhiều hướng trong Chrome) + ảnh xem trước
import sys, pickle, struct, asyncio, math, os, json
import numpy as np
from playwright.async_api import async_playwright

src, workdir, outvis = sys.argv[1], sys.argv[2], sys.argv[3]
res = pickle.load(open(src, 'rb'))
V = []; N = []; C = []; I = []; off = 0
for k, (f, v, n, t, col) in enumerate(res):
    fid = k + 1
    V.append(v); N.append(n); I.append(t + off); off += len(v)
    C.append(np.tile(np.array([fid & 255, (fid >> 8) & 255, (fid >> 16) & 255, 255], np.uint8), (len(v), 1)))
V = np.vstack(V).astype('<f4'); N = np.vstack(N).astype('<f4'); I = np.vstack(I).astype('<u4'); Cid = np.vstack(C)
Ccol = np.vstack([np.tile((np.array(col if col else (0.7, 0.7, 0.7)) * 255).astype(np.uint8).tolist() + [255], (len(v), 1)).astype(np.uint8) for (f, v, n, t, col) in res])
os.makedirs(workdir, exist_ok=True)
for name, CC in (('id.bin', Cid), ('col.bin', Ccol)):
    open(os.path.join(workdir, name), 'wb').write(struct.pack('<II', len(V), len(I)) + V.tobytes() + N.tobytes() + CC.tobytes() + I.tobytes())
c = ((V.min(0) + V.max(0)) / 2).tolist(); r = float(np.linalg.norm(V.max(0) - V.min(0)) / 2) * 1.02
# hướng: phân bố đều trên mặt cầu (Fibonacci)
K = int(sys.argv[4]) if len(sys.argv) > 4 else 96
dirs = []
for i in range(K):
    z = 1 - 2 * (i + 0.5) / K; rr = math.sqrt(1 - z * z); ph = i * math.pi * (3 - math.sqrt(5))
    dirs.append([rr * math.cos(ph), rr * math.sin(ph), z])
dirs += [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
        pg = await b.new_page(viewport={'width': 1024, 'height': 1024})
        root = '/home/claude/cad'
        async def serve(route):
            path = route.request.url.split('://cad.local', 1)[1].split('?')[0]
            fp = os.path.normpath(os.path.join(root, path.lstrip('/')))
            if not fp.startswith(root) or not os.path.isfile(fp): return await route.fulfill(status=404, body='')
            ct = 'text/html' if fp.endswith('.html') else 'application/octet-stream'
            await route.fulfill(status=200, body=open(fp, 'rb').read(), content_type=ct)
        await pg.route('http://cad.local/**', serve)
        await pg.goto('http://cad.local/tools/vis.html')
        print(await pg.evaluate("setup('../work/id.bin')"), flush=True)
        seen = set()
        for k, d in enumerate(dirs):
            ids = await pg.evaluate("([d,c,r])=>ids(d,c,r)", [d, c, r]); seen.update(ids)
        print('visible faces', len(seen), 'of', len(res), flush=True)
        await pg.evaluate("setup('../work/col.bin')")
        for nm, d in (('front', [1, 0, 0]), ('iso', [1, -1, 0.7]), ('iso2', [-1, 1, 0.7]), ('top', [0, 0, 1]), ('y', [0, 1, 0]), ('z', [0, 0, -1])):
            await pg.evaluate("([d,c,r])=>draw(d,c,r,true)", [d, c, r]); await pg.screenshot(path=os.path.join(workdir, f'prev_{nm}.png'))
        await b.close()
        json.dump(sorted(seen), open(outvis, 'w'))
asyncio.run(main())
