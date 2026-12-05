# robot_mesh.py — chia lưới từng khâu MotoMINI từ STEP lắp ráp, đặt về tọa độ cụm (assembly)
import sys, pickle, time
import numpy as np
from step2mesh import StepFile, Geo, mat_from_placement, faces_of_shell, tessellate_faces

path, out, tol = sys.argv[1], sys.argv[2], float(sys.argv[3]) if len(sys.argv) > 3 else 0.1
t0 = time.time()
sf = StepFile(path); g = Geo(sf)
print('parsed', len(sf.raw), 'entities', round(time.time() - t0, 1), 's')
parts = {}
for r in sf.find('CONTEXT_DEPENDENT_SHAPE_REPRESENTATION'):
    _, (rrwt, pds) = sf.get(r)
    _, P = sf.get(rrwt)
    rep1, rep2 = P['REPRESENTATION_RELATIONSHIP'][2], P['REPRESENTATION_RELATIONSHIP'][3]
    idt = P['REPRESENTATION_RELATIONSHIP_WITH_TRANSFORMATION'][0]
    _, ia = sf.get(idt)
    T = mat_from_placement(g.placement(ia[3])) @ np.linalg.inv(mat_from_placement(g.placement(ia[2])))
    _, pa = sf.get(pds); _, na = sf.get(pa[2])
    name = na[5] if len(na) > 5 and isinstance(na[5], str) and na[5] else na[2]
    _, ra = sf.get(rep1)
    breps = [x for x in ra[1] if sf.type(x) == 'MANIFOLD_SOLID_BREP']
    faces = []
    for b in breps:
        _, ba = sf.get(b); faces += faces_of_shell(sf, ba[1])
    parts[name] = (T, faces)
    print(name, len(faces), 'faces', np.round(T[:3, 3], 2), np.round(T[:3, :3], 3).tolist())
res = {}
for name, (T, faces) in parts.items():
    t1 = time.time()
    meshes, stats = tessellate_faces(g, faces, tol)
    V = []; N = []; I = []; off = 0
    for f, v, n, t in meshes:
        V.append(v); N.append(n); I.append(t + off); off += len(v)
    V = np.vstack(V); N = np.vstack(N); I = np.vstack(I)
    V = V @ T[:3, :3].T + T[:3, 3]; N = N @ T[:3, :3].T
    res[name] = (V, N, I)
    print(f'{name}: {len(meshes)}/{len(faces)} mặt, {len(V)} đỉnh, {len(I)} tam giác, {time.time() - t1:.1f}s', stats)
    print('   bbox', np.round(V.min(0), 1), np.round(V.max(0), 1))
pickle.dump(res, open(out, 'wb'))
