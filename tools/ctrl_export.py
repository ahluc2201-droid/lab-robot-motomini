# ctrl_export.py — chỉ chia lưới các mặt nhìn thấy của YRC1000micro, bỏ mặt quá nhỏ / lỗi, gom theo màu, ghi models/yrc1000micro.bin
# CAD: x 0..425 (bề ngang), y lên (đáy vỏ y=−125, chân y=−129.2, nắp y=55), z: mặt đấu nối ở z≈0 (+z ra ngoài), quạt ở z≈−277.
# Khung nút trong scene.js: gốc = giữa mép dưới chân của mặt đấu nối; X = z_c (ra phía trước), Y = x_c − 212.5, Z = y_c + 129.2.
import sys, json, pickle, struct, time
import numpy as np
from step2mesh import StepFile, Geo, tessellate_faces

step, ctrlpkl, visjson, dst, tol, min_size = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4], float(sys.argv[5]), float(sys.argv[6])
res0 = pickle.load(open(ctrlpkl, 'rb')); vis = set(json.load(open(visjson)))
faces = [res0[k - 1][0] for k in vis]; col = {res0[k - 1][0]: res0[k - 1][4] for k in vis}
t0 = time.time(); sf = StepFile(step); g = Geo(sf)
meshes, stats = tessellate_faces(g, faces, tol, min_size)
print('tess', len(meshes), 'of', len(faces), round(time.time() - t0, 1), 's', stats)
PAL = {(0.796, 0.824, 0.937): [0.84, 0.85, 0.86], (0.753, 0.753, 0.753): [0.22, 0.23, 0.25]}
groups = {}; bogus = 0
for f, V, N, T in meshes:
    A = V[T[:, 1]] - V[T[:, 0]]; B = V[T[:, 2]] - V[T[:, 0]]; ar = np.linalg.norm(np.cross(A, B), axis=1).sum() / 2
    e = V.max(0) - V.min(0); box = 2 * (e[0] * e[1] + e[1] * e[2] + e[0] * e[2]) + 1e-6
    if ar > 1.5 * box: bogus += 1; continue
    L = np.stack([V[:, 2], V[:, 0] - 212.5, V[:, 1] + 129.2], 1)
    Ln = np.stack([N[:, 2], N[:, 0], N[:, 1]], 1)
    c = tuple(PAL.get(col.get(f), [0.6, 0.6, 0.62]))
    groups.setdefault(c, []).append((L, Ln, T))
print('bỏ mặt lỗi', bogus)


def pad(b): return b + b'\0' * ((-len(b)) % 4)


hdr = {'version': 1, 'units': 'mm', 'source': 'Yaskawa 350050-100 YRC1000micro GP4_GP7_GP8 (STEP)', 'parts': []}; blobs = []; total = 0
for c, items in groups.items():
    chunk = []; nv = 0

    def flush(chunk):
        global total
        if not chunk: return
        V = np.vstack([x[0] for x in chunk]); N = np.vstack([x[1] for x in chunk]); I = []; o = 0
        for x in chunk: I.append(x[2] + o); o += len(x[0])
        I = np.vstack(I)
        lo = V.min(0); hi = V.max(0); sc = np.maximum(hi - lo, 1e-6) / 65535.0
        q = (np.clip(np.round((V - lo) / sc), 0, 65535).astype(np.int64) - 32768).astype('<i2')
        nq = np.clip(np.round(N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9) * 127), -127, 127).astype('i1')
        blobs.append(pad(q.tobytes()) + pad(nq.tobytes()) + pad(I.astype('<u2').tobytes()))
        hdr['parts'].append({'name': 'YRC', 'node': 'yrc', 'nv': int(len(V)), 'nt': int(len(I)), 'min': [round(float(x), 4) for x in lo], 'scale': [float(x) for x in sc], 'color': list(c)})
        total += len(I)
    for it in items:
        if nv + len(it[0]) > 65000: flush(chunk); chunk = []; nv = 0
        chunk.append(it); nv += len(it[0])
    flush(chunk)
hj = json.dumps(hdr, separators=(',', ':')).encode(); hj += b' ' * ((-len(hj)) % 4)
out = b'MMB1' + struct.pack('<I', len(hj)) + hj + b''.join(blobs)
open(dst, 'wb').write(out)
print('parts', len(hdr['parts']), 'tris', total, 'bytes', len(out))
