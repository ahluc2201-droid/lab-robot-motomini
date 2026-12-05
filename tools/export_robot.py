# export_robot.py — đổi lưới MotoMINI (tọa độ cụm CAD, Y hướng lên) sang khung từng khâu của scene.js rồi ghi models/motomini.bin
# CAD: trục S thẳng đứng tại x=50.5, z=0; mặt đế y=0; tư thế trong file: S=L=U=R=0, B=+90° (mặt bích hướng xuống), T=0.
# Robot: X = x_c − 50.5 (ra trước), Y = −z_c (sang trái), Z = y_c (lên).
import sys, json, pickle, struct, math
import numpy as np

src, dst = sys.argv[1], sys.argv[2]
D1, A1, A2, D4, D6 = 169, 20, 165, 165, 40
res = pickle.load(open(src, 'rb'))


def ry(t):
    c, s = math.cos(t), math.sin(t); return np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])


RB = ry(math.pi / 2)
# gốc và hướng của các nút trong buildRobot ở tư thế CAD (đơn vị mm, hệ robot)
FR = {
    'BASE_AXIS': ('base', np.zeros(3), np.eye(3)),
    'S_AXIS': ('S', np.array([0, 0, 60.]), np.eye(3)),
    'L_AXIS': ('L', np.array([A1, 0, D1]), np.eye(3)),
    'U_AXIS': ('U', np.array([A1, 0, D1 + A2]), np.eye(3)),
    'R_AXIS': ('R', np.array([A1 + 80, 0, D1 + A2]), np.eye(3)),
    'B_AXIS': ('B', np.array([A1 + D4, 0, D1 + A2]), RB),
    'T_AXIS': ('T', np.array([A1 + D4, 0, D1 + A2]) + RB @ np.array([D6 - 6, 0, 0]), RB),
}
COL = {'T_AXIS': [0.62, 0.64, 0.67]}
hdr = {'version': 1, 'units': 'mm', 'source': 'Yaskawa MotoMINI STEP (000_ARM_BEND_29_HP4_LIGHT_ASM)', 'parts': []}
blobs = []


def pad(b):
    return b + b'\0' * ((-len(b)) % 4)


for name in ['BASE_AXIS', 'S_AXIS', 'L_AXIS', 'U_AXIS', 'R_AXIS', 'B_AXIS', 'T_AXIS']:
    V, N, I = res[name]
    P = np.stack([V[:, 0] - 50.5, -V[:, 2], V[:, 1]], 1)
    Nn = np.stack([N[:, 0], -N[:, 2], N[:, 1]], 1)
    node, o, R = FR[name]
    L = (P - o) @ R            # = Rᵀ·(p − o) cho từng hàng
    Ln = Nn @ R
    Ln /= np.maximum(np.linalg.norm(Ln, axis=1, keepdims=True), 1e-9)
    # đổi trục không đổi chiều tay (det = +1) nên giữ nguyên thứ tự đỉnh tam giác
    lo = L.min(0); hi = L.max(0); sc = np.maximum(hi - lo, 1e-6) / 65535.0
    q = np.round((L - lo) / sc).astype(np.int64) - 32768
    q = np.clip(q, -32768, 32767).astype('<i2')
    nq = np.clip(np.round(Ln * 127), -127, 127).astype('i1')
    assert len(L) < 65536
    idx = I.astype('<u2')
    b = pad(q.tobytes()) + pad(nq.tobytes()) + pad(idx.tobytes())
    hdr['parts'].append({'name': name, 'node': node, 'nv': int(len(L)), 'nt': int(len(I)), 'min': [round(float(x), 4) for x in lo],
                         'scale': [float(x) for x in sc], 'color': COL.get(name)})
    blobs.append(b)
    print(name, node, len(L), len(I), 'bbox local', np.round(lo, 1), np.round(hi, 1))
hj = json.dumps(hdr, separators=(',', ':')).encode()
hj = hj + b' ' * ((-len(hj)) % 4)
out = b'MMB1' + struct.pack('<I', len(hj)) + hj + b''.join(blobs)
open(dst, 'wb').write(out)
print('wrote', dst, len(out), 'bytes')
