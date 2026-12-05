# ctrl_mesh.py — chia lưới tủ YRC1000micro (STEP AP214 một chi tiết, màu theo từng mặt)
import sys, pickle, time, collections
import numpy as np
from step2mesh import StepFile, Geo, tessellate_faces

path, out, tol, min_size = sys.argv[1], sys.argv[2], float(sys.argv[3]), float(sys.argv[4])
t0 = time.time(); sf = StepFile(path); g = Geo(sf)
print('parsed', len(sf.raw), round(time.time() - t0, 1), 's', flush=True)
# màu từng mặt: STYLED_ITEM → PSA → SSU → SSS → SSFA → FAS → FASC → COLOUR_RGB
col = {}
for r in sf.find('STYLED_ITEM'):
    _, a = sf.get(r); item = int(a[2])
    try:
        _, psa = sf.get(a[1][0]); _, ssu = sf.get(psa[0][0]); _, sss = sf.get(ssu[1]); _, ssfa = sf.get(sss[1][0])
        _, fas = sf.get(ssfa[0]); _, fasc = sf.get(fas[1][0]); _, rgb = sf.get(fasc[1])
        col[item] = tuple(round(float(x), 3) for x in rgb[1:4])
    except Exception as e:
        pass
print('colors', len(col), collections.Counter(col.values()).most_common(12), flush=True)
faces = sf.find('ADVANCED_FACE')
print('faces', len(faces), flush=True)
t1 = time.time()
meshes, stats = tessellate_faces(g, faces, tol, min_size, progress=True)
print('tess', len(meshes), round(time.time() - t1, 1), 's', stats, flush=True)
res = [(f, V.astype(np.float32), N.astype(np.float32), T.astype(np.int32), col.get(f)) for f, V, N, T in meshes]
allV = np.vstack([m[1] for m in res]); print('bbox', allV.min(0), allV.max(0), 'tris', sum(len(m[3]) for m in res))
pickle.dump(res, open(out, 'wb'))
