# step2mesh.py — đọc STEP (AP203/AP214, B-rep) và chia lưới tam giác, không cần thư viện CAD.
# Hỗ trợ mặt: PLANE, CYLINDRICAL, CONICAL, SPHERICAL, TOROIDAL, SURFACE_OF_LINEAR_EXTRUSION, B_SPLINE_SURFACE (kể cả rational).
# Đường biên: LINE, CIRCLE, ELLIPSE, B_SPLINE_CURVE (kể cả rational), SURFACE_CURVE/SEAM_CURVE.
import re, math, sys
import numpy as np
from earcut import earcut

TWO_PI = 2 * math.pi


# ---------------------------------------------------------------- đọc file
class Ref(int):
    pass


def tokenize_args(s, i=0):
    """Phân tích danh sách tham số bắt đầu sau '('. Trả về (list, vị trí sau ')')."""
    out = []; n = len(s)
    while i < n:
        c = s[i]
        if c in ' \t\r\n,':
            i += 1; continue
        if c == ')':
            return out, i + 1
        if c == '(':
            v, i = tokenize_args(s, i + 1); out.append(v); continue
        if c == "'":
            j = i + 1
            while True:
                k = s.index("'", j)
                if k + 1 < n and s[k + 1] == "'":
                    j = k + 2; continue
                break
            out.append(s[i + 1:k]); i = k + 1; continue
        if c == '#':
            j = i + 1
            while j < n and s[j].isdigit(): j += 1
            out.append(Ref(int(s[i + 1:j]))); i = j; continue
        if c == '.':
            j = s.index('.', i + 1); out.append(s[i:j + 1]); i = j + 1; continue
        if c == '$' or c == '*':
            out.append(None); i += 1; continue
        if c.isalpha():   # tham số có kiểu, ví dụ LENGTH_MEASURE(1.0)
            j = i
            while s[j] not in '(': j += 1
            name = s[i:j].strip(); v, i = tokenize_args(s, j + 1); out.append((name, v)); continue
        j = i
        while j < n and s[j] not in ' \t\r\n,)': j += 1
        tok = s[i:j]
        try:
            out.append(float(tok))
        except ValueError:
            out.append(tok)
        i = j
    return out, i


ENT_RE = re.compile(r'#(\d+)\s*=\s*', re.S)


class StepFile:
    def __init__(self, path):
        txt = open(path, 'r', errors='replace').read()
        d = txt.index('DATA;'); e = txt.rindex('ENDSEC;')
        body = txt[d + 5:e]
        self.raw = {}
        # tách thực thể theo ';' nằm ngoài chuỗi: tách nhanh rồi ghép lại các mảnh có số dấu nháy lẻ
        parts = []; acc = None
        for piece in body.split(';'):
            if acc is not None:
                acc += ';' + piece
                if acc.count("'") % 2 == 0: parts.append(acc); acc = None
            elif piece.count("'") % 2:
                acc = piece
            else:
                parts.append(piece)
        for p in parts:
            m = ENT_RE.search(p)
            if not m: continue
            self.raw[int(m.group(1))] = p[m.end():].strip()
        self.cache = {}

    def get(self, ref):
        """Trả về (tên, args) hoặc với thực thể phức hợp: ('COMPLEX', {tên: args})."""
        ref = int(ref)
        if ref in self.cache: return self.cache[ref]
        s = self.raw[ref]
        if s.startswith('('):
            parts = {}; i = 1
            while True:
                while s[i] in ' \t\r\n': i += 1
                if s[i] == ')': break
                j = s.index('(', i); name = s[i:j].strip(); args, i = tokenize_args(s, j + 1); parts[name] = args
            r = ('COMPLEX', parts)
        else:
            j = s.index('('); name = s[:j].strip(); args, _ = tokenize_args(s, j + 1); r = (name, args)
        self.cache[ref] = r
        return r

    def type(self, ref):
        s = self.raw[int(ref)]
        if s.startswith('('): return 'COMPLEX'
        return s[:s.index('(')].strip()

    def find(self, name):
        pat = re.compile(r'^' + name + r'\s*\(')
        return [k for k, s in self.raw.items() if pat.match(s)]


# ---------------------------------------------------------------- hình học cơ bản
def unit(v):
    v = np.asarray(v, float); n = np.linalg.norm(v); return v / n if n > 0 else v


class Geo:
    def __init__(self, sf):
        self.sf = sf; self.edge_cache = {}

    def point(self, r):
        n, a = self.sf.get(r)
        if n == 'VERTEX_POINT': return self.point(a[1])
        return np.array(a[1][:3], float)

    def direction(self, r):
        n, a = self.sf.get(r); return unit(a[1][:3])

    def placement(self, r):
        n, a = self.sf.get(r)
        o = self.point(a[1])
        z = self.direction(a[2]) if a[2] is not None else np.array([0, 0, 1.])
        x = self.direction(a[3]) if len(a) > 3 and a[3] is not None else (np.array([1., 0, 0]) if abs(z[0]) < 0.9 else np.array([0, 1., 0]))
        x = unit(x - z * np.dot(x, z)); y = np.cross(z, x)
        return o, x, y, z

    # ----- đường cong -----
    def curve(self, r):
        n, a = self.sf.get(r)
        if n in ('SURFACE_CURVE', 'SEAM_CURVE', 'INTERSECTION_CURVE'):
            return self.curve(a[1])
        if n == 'TRIMMED_CURVE':
            return self.curve(a[1])
        if n == 'LINE':
            p = self.point(a[1]); vn, va = self.sf.get(a[2]); d = self.direction(va[1]) * va[2]
            return ('line', p, d)
        if n == 'CIRCLE':
            return ('circle', self.placement(a[1]), float(a[2]))
        if n == 'ELLIPSE':
            return ('ellipse', self.placement(a[1]), float(a[2]), float(a[3]))
        if n == 'B_SPLINE_CURVE_WITH_KNOTS':
            return ('bspline', bspline_curve(self, a, None))
        if n == 'COMPLEX':
            P = a
            if 'B_SPLINE_CURVE_WITH_KNOTS' in P:
                b = P['B_SPLINE_CURVE']; k = P['B_SPLINE_CURVE_WITH_KNOTS']
                w = P.get('RATIONAL_B_SPLINE_CURVE', [None])[0]
                args = [None, b[0], b[1], b[2], b[3], b[4], k[0], k[1], k[2]]
                return ('bspline', bspline_curve(self, args, w))
        raise NotImplementedError('curve ' + n)

    def edge_points(self, edge_ref, tol):
        """Điểm rời rạc của EDGE_CURVE theo chiều từ đỉnh đầu đến đỉnh cuối (đã lưu đệm)."""
        key = int(edge_ref)
        if key in self.edge_cache: return self.edge_cache[key]
        n, a = self.sf.get(edge_ref)
        p0 = self.point(a[1]); p1 = self.point(a[2]); same = a[4] == '.T.'
        c = self.curve(a[3])
        pts = sample_curve(c, p0, p1, same, tol)
        pts[0] = p0; pts[-1] = p1
        self.edge_cache[key] = pts
        return pts

    # ----- mặt -----
    def surface(self, r):
        n, a = self.sf.get(r)
        if n == 'PLANE': return Plane(self.placement(a[1]))
        if n == 'CYLINDRICAL_SURFACE': return Cylinder(self.placement(a[1]), float(a[2]))
        if n == 'CONICAL_SURFACE': return Cone(self.placement(a[1]), float(a[2]), float(a[3]) if not isinstance(a[3], tuple) else float(a[3][1][0]))
        if n == 'SPHERICAL_SURFACE': return Sphere(self.placement(a[1]), float(a[2]))
        if n == 'TOROIDAL_SURFACE': return Torus(self.placement(a[1]), float(a[2]), float(a[3]))
        if n == 'SURFACE_OF_LINEAR_EXTRUSION':
            c = self.curve(a[1]); vn, va = self.sf.get(a[2]); d = self.direction(va[1]) * va[2]
            return Extrusion(c, d)
        if n == 'B_SPLINE_SURFACE_WITH_KNOTS':
            return BSplineSurface(self, a[1:], None)
        if n == 'COMPLEX' and 'B_SPLINE_SURFACE_WITH_KNOTS' in a:
            b = a['B_SPLINE_SURFACE']; k = a['B_SPLINE_SURFACE_WITH_KNOTS']
            w = a.get('RATIONAL_B_SPLINE_SURFACE', [None])[0]
            return BSplineSurface(self, [b[0], b[1], b[2], b[3], b[4], b[5], b[6], k[0], k[1], k[2], k[3]], w)
        raise NotImplementedError('surface ' + n)


# ---------------------------------------------------------------- B-spline
def expand_knots(mults, knots):
    out = []
    for m, k in zip(mults, knots): out += [float(k)] * int(m)
    return np.array(out)


def basis_matrix(t, U, p):
    """Hàm cơ sở B-spline bậc p tại các tham số t (mảng) -> ma trận (len(t), nctrl)."""
    t = np.atleast_1d(np.asarray(t, float)); m = len(U) - 1; nc = m - p
    lo, hi = U[p], U[nc]
    t = np.clip(t, lo, hi)
    span = np.searchsorted(U, t, side='right') - 1
    span = np.clip(span, p, nc - 1)
    N = np.zeros((len(t), p + 1)); N[:, 0] = 1
    left = np.zeros((len(t), p + 1)); right = np.zeros((len(t), p + 1))
    for j in range(1, p + 1):
        left[:, j] = t - U[span + 1 - j]; right[:, j] = U[span + j] - t
        saved = np.zeros(len(t))
        for r in range(j):
            den = right[:, r + 1] + left[:, j - r]
            tmp = np.where(den != 0, N[:, r] / np.where(den == 0, 1, den), 0)
            N[:, r] = saved + right[:, r + 1] * tmp
            saved = left[:, j - r] * tmp
        N[:, j] = saved
    B = np.zeros((len(t), nc))
    for r in range(p + 1):
        B[np.arange(len(t)), span - p + r] = N[:, r]
    return B


class bspline_curve:
    def __init__(self, g, a, w):
        # a: [name, degree, ctrl, form, closed, selfint, mults, knots, spec]
        self.p = int(a[1]); self.P = np.array([g.point(r) for r in a[2]])
        self.U = expand_knots(a[6], a[7]); self.w = np.array(w, float) if w is not None else None
        self.t0, self.t1 = self.U[self.p], self.U[len(self.U) - self.p - 1]

    def eval(self, t):
        B = basis_matrix(t, self.U, self.p)
        if self.w is None: return B @ self.P
        Bw = B * self.w; return (Bw @ self.P) / Bw.sum(1, keepdims=True)


def sample_curve(c, p0, p1, same, tol):
    kind = c[0]
    if kind == 'line':
        return np.array([p0, p1])
    if kind in ('circle', 'ellipse'):
        (o, x, y, z) = c[1]
        if kind == 'circle': ra = rb = c[2]
        else: ra, rb = c[2], c[3]
        ang = lambda p: math.atan2(np.dot(p - o, y) / rb, np.dot(p - o, x) / ra)
        a0, a1 = ang(p0), ang(p1)
        if same:
            if a1 <= a0 + 1e-9: a1 += TWO_PI
        else:
            if a1 >= a0 - 1e-9: a1 -= TWO_PI
        r = max(ra, rb)
        step = 2 * math.acos(max(-1, 1 - tol / r)) if tol < r else math.pi / 2
        nseg = max(2, int(math.ceil(abs(a1 - a0) / max(step, 1e-3))))
        nseg = min(nseg, 360)
        t = np.linspace(a0, a1, nseg + 1)
        return o + np.outer(ra * np.cos(t), x) + np.outer(rb * np.sin(t), y)
    if kind == 'bspline':
        b = c[1]
        nspan = max(1, len(np.unique(b.U)) - 1)
        T = np.linspace(b.t0, b.t1, max(64, nspan * 24) + 1); S = b.eval(T)
        i0 = int(np.argmin(np.linalg.norm(S - p0, axis=1))); i1 = int(np.argmin(np.linalg.norm(S - p1, axis=1)))
        closed = np.linalg.norm(S[0] - S[-1]) < 1e-6
        if same:
            if i1 > i0: idx = list(range(i0, i1 + 1))
            elif closed: idx = list(range(i0, len(S) - 1)) + list(range(0, i1 + 1))
            else: idx = [i0, i1]
        else:
            if i1 < i0: idx = list(range(i0, i1 - 1, -1))
            elif closed: idx = list(range(i0, -1, -1)) + list(range(len(S) - 2, i1 - 1, -1))
            else: idx = [i0, i1]
        pts = S[idx]
        if len(pts) < 2: pts = np.array([p0, p1])
        return simplify(pts, tol)
    raise NotImplementedError(kind)


def simplify(pts, tol):
    """Douglas–Peucker giữ đầu/cuối."""
    if len(pts) <= 2: return pts
    keep = np.zeros(len(pts), bool); keep[0] = keep[-1] = True
    stack = [(0, len(pts) - 1)]
    while stack:
        i, j = stack.pop()
        if j <= i + 1: continue
        a, b = pts[i], pts[j]; ab = b - a; L = np.dot(ab, ab)
        seg = pts[i + 1:j]
        if L < 1e-18: d = np.linalg.norm(seg - a, axis=1)
        else:
            tt = np.clip(((seg - a) @ ab) / L, 0, 1); d = np.linalg.norm(seg - (a + np.outer(tt, ab)), axis=1)
        k = int(np.argmax(d))
        if d[k] > tol:
            m = i + 1 + k; keep[m] = True; stack += [(i, m), (m, j)]
    return pts[keep]


# ---------------------------------------------------------------- mặt cong
class Plane:
    periodic = (False, False)

    def __init__(self, pl): self.o, self.x, self.y, self.z = pl
    def inv(self, P): d = P - self.o; return np.stack([d @ self.x, d @ self.y], 1)
    def eval(self, uv): return self.o + np.outer(uv[:, 0], self.x) + np.outer(uv[:, 1], self.y)
    def normal(self, uv): return np.tile(self.z, (len(uv), 1))
    flat = True


class Cylinder:
    periodic = (True, False); flat = False

    def __init__(self, pl, r): (self.o, self.x, self.y, self.z), self.r = pl, r
    def inv(self, P):
        d = P - self.o; return np.stack([np.arctan2(d @ self.y, d @ self.x), d @ self.z], 1)
    def eval(self, uv):
        u, v = uv[:, 0], uv[:, 1]
        return self.o + self.r * (np.outer(np.cos(u), self.x) + np.outer(np.sin(u), self.y)) + np.outer(v, self.z)
    def normal(self, uv):
        u = uv[:, 0]; return np.outer(np.cos(u), self.x) + np.outer(np.sin(u), self.y)


class Cone:
    periodic = (True, False); flat = False

    def __init__(self, pl, r, ang):
        (self.o, self.x, self.y, self.z), self.r = pl, r
        self.t = math.tan(ang if abs(ang) < 1.6 else ang * math.pi / 180)
    def inv(self, P):
        d = P - self.o; return np.stack([np.arctan2(d @ self.y, d @ self.x), d @ self.z], 1)
    def eval(self, uv):
        u, v = uv[:, 0], uv[:, 1]; rr = self.r + v * self.t
        return self.o + rr[:, None] * (np.outer(np.cos(u), self.x) + np.outer(np.sin(u), self.y)) + np.outer(v, self.z)
    def normal(self, uv):
        u, v = uv[:, 0], uv[:, 1]
        rad = np.outer(np.cos(u), self.x) + np.outer(np.sin(u), self.y)
        n = rad - self.t * self.z[None, :]
        s = np.sign(self.r + v * self.t); s[s == 0] = 1
        return n / np.linalg.norm(n, axis=1, keepdims=True) * s[:, None]
    def pole_v(self, side): return -self.r / self.t if self.t != 0 else None


class Sphere:
    periodic = (True, False); flat = False

    def __init__(self, pl, r): (self.o, self.x, self.y, self.z), self.r = pl, r
    def inv(self, P):
        d = P - self.o; return np.stack([np.arctan2(d @ self.y, d @ self.x), np.arcsin(np.clip((d @ self.z) / self.r, -1, 1))], 1)
    def eval(self, uv):
        u, v = uv[:, 0], uv[:, 1]
        return self.o + self.r * (np.outer(np.cos(v) * np.cos(u), self.x) + np.outer(np.cos(v) * np.sin(u), self.y) + np.outer(np.sin(v), self.z))
    def normal(self, uv): return (self.eval(uv) - self.o) / self.r
    def pole_v(self, side): return side * math.pi / 2


class Torus:
    periodic = (True, True); flat = False

    def __init__(self, pl, R, r): (self.o, self.x, self.y, self.z), self.R, self.r = pl, R, r
    def inv(self, P):
        d = P - self.o; u = np.arctan2(d @ self.y, d @ self.x)
        rad = np.outer(np.cos(u), self.x) + np.outer(np.sin(u), self.y)
        q = d - self.R * rad
        return np.stack([u, np.arctan2(q @ self.z, np.sum(q * rad, 1))], 1)
    def eval(self, uv):
        u, v = uv[:, 0], uv[:, 1]; rad = np.outer(np.cos(u), self.x) + np.outer(np.sin(u), self.y)
        return self.o + (self.R + self.r * np.cos(v))[:, None] * rad + np.outer(self.r * np.sin(v), self.z)
    def normal(self, uv):
        u, v = uv[:, 0], uv[:, 1]; rad = np.outer(np.cos(u), self.x) + np.outer(np.sin(u), self.y)
        n = np.cos(v)[:, None] * rad + np.outer(np.sin(v), self.z)
        return n * (1 if self.r >= 0 else -1)


class Extrusion:
    periodic = (False, False); flat = False

    def __init__(self, c, d):
        self.d = d; self.dn = unit(d); self.L = np.linalg.norm(d)
        kind = c[0]
        if kind == 'bspline':
            b = c[1]; self.T = np.linspace(b.t0, b.t1, 2001); self.C = b.eval(self.T); self.ev = b.eval
        elif kind == 'line':
            p, dd = c[1], c[2]; self.T = np.linspace(-1e4, 1e4, 3); self.C = p + np.outer(self.T, unit(dd)); self.ev = lambda t: p + np.outer(np.atleast_1d(t), unit(dd))
        elif kind in ('circle', 'ellipse'):
            (o, x, y, z) = c[1]; ra = c[2]; rb = c[3] if kind == 'ellipse' else c[2]
            self.ev = lambda t: o + np.outer(ra * np.cos(np.atleast_1d(t)), x) + np.outer(rb * np.sin(np.atleast_1d(t)), y)
            self.T = np.linspace(-math.pi, math.pi, 2001); self.C = self.ev(self.T)
        else: raise NotImplementedError(kind)
        Cp = self.C - np.outer(self.C @ self.dn, self.dn); self.Cp = Cp
    def inv(self, P):
        out = np.zeros((len(P), 2))
        Pp = P - np.outer(P @ self.dn, self.dn)
        for k, p in enumerate(Pp):
            i = int(np.argmin(np.sum((self.Cp - p) ** 2, 1)))
            # tinh chỉnh tuyến tính giữa hai mẫu kề
            t = self.T[i]
            for j in (i - 1, i + 1):
                if 0 <= j < len(self.T):
                    a, b = self.Cp[i], self.Cp[j]; ab = b - a; L = ab @ ab
                    if L > 0:
                        s = np.clip((p - a) @ ab / L, 0, 1)
                        if s > 0: t = self.T[i] + s * (self.T[j] - self.T[i]); break
            c = self.ev(np.array([t]))[0]
            out[k] = (t, (P[k] - c) @ self.dn / self.L)
        return out
    def eval(self, uv): return self.ev(uv[:, 0]) + np.outer(uv[:, 1], self.d)
    def normal(self, uv):
        h = (self.T[1] - self.T[0]) * 0.5
        du = (self.ev(uv[:, 0] + h) - self.ev(uv[:, 0] - h))
        n = np.cross(du, self.d[None, :]); return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)


class BSplineSurface:
    periodic = (False, False); flat = False

    def __init__(self, g, a, w):
        # a: [pu, pv, ctrl grid, form, uclosed, vclosed, selfint, umults, vmults, uknots, vknots]
        self.pu, self.pv = int(a[0]), int(a[1])
        self.P = np.array([[g.point(r) for r in row] for row in a[2]])
        self.U = expand_knots(a[7], a[9]); self.V = expand_knots(a[8], a[10])
        self.W = np.array(w, float) if w is not None else None
        self.u0, self.u1 = self.U[self.pu], self.U[len(self.U) - self.pu - 1]
        self.v0, self.v1 = self.V[self.pv], self.V[len(self.V) - self.pv - 1]
        # lưới mẫu để đoán nghịch đảo
        gu = np.linspace(self.u0, self.u1, 41); gv = np.linspace(self.v0, self.v1, 41)
        UU, VV = np.meshgrid(gu, gv, indexing='ij'); self.guv = np.stack([UU.ravel(), VV.ravel()], 1)
        self.gpts = self.eval(self.guv)

    def eval(self, uv):
        Bu = basis_matrix(uv[:, 0], self.U, self.pu); Bv = basis_matrix(uv[:, 1], self.V, self.pv)
        if self.W is None:
            return np.einsum('ni,ijk,nj->nk', Bu, self.P, Bv)
        num = np.einsum('ni,ijk,ij,nj->nk', Bu, self.P, self.W, Bv); den = np.einsum('ni,ij,nj->n', Bu, self.W, Bv)
        return num / den[:, None]

    def derivs(self, uv):
        hu = (self.u1 - self.u0) * 1e-5; hv = (self.v1 - self.v0) * 1e-5
        du = (self.eval(uv + [hu, 0]) - self.eval(uv - [hu, 0])) / (2 * hu)
        dv = (self.eval(uv + [0, hv]) - self.eval(uv - [0, hv])) / (2 * hv)
        return du, dv

    def normal(self, uv):
        du, dv = self.derivs(uv); n = np.cross(du, dv); L = np.linalg.norm(n, axis=1, keepdims=True)
        return n / np.maximum(L, 1e-12)

    def inv(self, P):
        d = ((P[:, None, :] - self.gpts[None, :, :]) ** 2).sum(2)
        uv = self.guv[np.argmin(d, 1)].copy()
        for _ in range(12):
            S = self.eval(uv); du, dv = self.derivs(uv); r = P - S
            a11 = (du * du).sum(1); a12 = (du * dv).sum(1); a22 = (dv * dv).sum(1)
            b1 = (du * r).sum(1); b2 = (dv * r).sum(1); det = a11 * a22 - a12 * a12
            det = np.where(np.abs(det) < 1e-18, 1e-18, det)
            uv[:, 0] += (a22 * b1 - a12 * b2) / det; uv[:, 1] += (a11 * b2 - a12 * b1) / det
            uv[:, 0] = np.clip(uv[:, 0], self.u0, self.u1); uv[:, 1] = np.clip(uv[:, 1], self.v0, self.v1)
        return uv


# ---------------------------------------------------------------- chia lưới một mặt
def loop_points(g, loop_ref, tol):
    n, a = g.sf.get(loop_ref)
    if n == 'VERTEX_LOOP':
        return None
    pts = []
    for oe in a[1]:
        on, oa = g.sf.get(oe)
        e = g.edge_points(oa[3], tol)
        if oa[4] != '.T.': e = e[::-1]
        if pts: pts.extend(e[1:])
        else: pts.extend(e)
    P = np.array(pts)
    if len(P) > 1 and np.linalg.norm(P[0] - P[-1]) < 1e-7: P = P[:-1]
    # bỏ điểm trùng liên tiếp
    keep = np.ones(len(P), bool); keep[1:] = np.linalg.norm(np.diff(P, axis=0), axis=1) > 1e-9
    return P[keep]


def unwrap_loop(uv, per):
    uv = uv.copy(); wind = [0, 0]
    for k in (0, 1):
        if not per[k]: continue
        a = np.unwrap(uv[:, k]); uv[:, k] = a
        close = (uv[0, k] - uv[-1, k] + math.pi) % TWO_PI - math.pi
        total = uv[-1, k] - uv[0, k] + close
        wind[k] = int(round(total / TWO_PI))
    return uv, wind


def poly_area(uv):
    x, y = uv[:, 0], uv[:, 1]; return 0.5 * np.sum(x * np.roll(y, -1) - np.roll(x, -1) * y)


def tess_face(g, face_ref, tol, stats):
    n, a = g.sf.get(face_ref)
    same = a[3] == '.T.'
    S = g.surface(a[2])
    loops = []
    for b in a[1]:
        bn, ba = g.sf.get(b)
        P = loop_points(g, ba[1], tol)
        if P is None or len(P) < 3: continue
        if ba[2] != '.T.': P = P[::-1]
        if not same: P = P[::-1]          # sau bước này: vật liệu nằm bên trái theo pháp tuyến Su×Sv
        loops.append(P)
    if not loops: return None
    per = S.periodic
    luv = []
    for P in loops:
        uv = S.inv(P); uv, w = unwrap_loop(uv, per); luv.append((P, uv, w))
    # xử lý băng quanh trục (loop có winding ≠ 0 theo u)
    band = [x for x in luv if x[2][0] != 0]
    reg = [x for x in luv if x[2][0] == 0 and x[2][1] == 0]
    vband = [x for x in luv if x[2][1] != 0 and x[2][0] == 0]
    if vband:  # băng theo v (xuyến) — đổi vai trò u/v bằng cách hoán đổi tọa độ rồi xử lý như băng u
        stats['vband'] = stats.get('vband', 0) + 1
    polys = []   # danh sách (P3d, uv) là các vòng sẵn cho earcut: vòng đầu là vòng ngoài
    extra_pts = []
    if len(band) == 2:
        A, B = band if band[0][2][0] > 0 else band[::-1]
        if A[2][0] > 0 and B[2][0] < 0:
            PA, uA, _ = A; PB, uB, _ = B
            u_start = uA[0, 0]
            # B: chọn điểm có u gần u_start (mod 2π) làm điểm bắt đầu, đặt ở u_start + 2π và đi giảm dần
            du = (uB[:, 0] - u_start) % TWO_PI
            j = int(np.argmin(np.minimum(du, TWO_PI - du)))
            PB = np.roll(PB, -j, 0); uB = np.roll(uB, -j, 0)
            uB, _ = unwrap_loop(uB, per)
            # B bắt đầu ở u_start + 2π (cùng điểm mod 2π) rồi đi giảm dần về u_start
            uB[:, 0] += round(((u_start + TWO_PI) - uB[0, 0]) / TWO_PI) * TWO_PI
            P = np.vstack([PA, PA[:1], PB, PB[:1]])
            uv = np.vstack([uA, uA[:1] + [TWO_PI, 0], uB, uB[:1] - [TWO_PI, 0]])
            polys.append((P, uv))
        else:
            stats['bad_band'] = stats.get('bad_band', 0) + 1; return None
    elif len(band) == 1:
        PA, uA, w = band[0]
        side = 1 if w[0] > 0 else -1
        if not hasattr(S, 'pole_v'):
            stats['bad_band'] = stats.get('bad_band', 0) + 1; return None
        vp = S.pole_v(side)
        if isinstance(S, Cone):
            # đỉnh nón: phía nào đúng do hướng vòng quyết định, kiểm tra cùng phía với miền
            vp = S.pole_v(side)
        u_end = uA[-1, 0] + ((uA[0, 0] - uA[-1, 0] + math.pi) % TWO_PI - math.pi)  # = uA[0]+2πk
        pole = S.eval(np.array([[0.0, vp]]))[0]
        P = np.vstack([PA, PA[:1], pole[None], pole[None]])
        uv = np.vstack([uA, [[u_end, uA[0, 1]]], [[u_end, vp]], [[uA[0, 0], vp]]])
        polys.append((P, uv))
    elif len(band) > 2:
        stats['bad_band'] = stats.get('bad_band', 0) + 1; return None
    # vòng thường
    if reg:
        if polys:
            outer_uv = polys[0][1]
            holes = reg
        else:
            areas = [poly_area(x[1]) for x in reg]
            k = int(np.argmax(np.abs(areas)))
            polys.append((reg[k][0], reg[k][1])); outer_uv = reg[k][1]
            holes = [x for i, x in enumerate(reg) if i != k]
        u0, u1 = outer_uv[:, 0].min(), outer_uv[:, 0].max()
        v0, v1 = outer_uv[:, 1].min(), outer_uv[:, 1].max()
        for P, uv, w in holes:
            uv = uv.copy()
            if per[0]:
                c = uv[:, 0].mean(); m = (u0 + u1) / 2; uv[:, 0] += round((m - c) / TWO_PI) * TWO_PI
            if per[1]:
                c = uv[:, 1].mean(); m = (v0 + v1) / 2; uv[:, 1] += round((m - c) / TWO_PI) * TWO_PI
            polys.append((P, uv))
    if not polys: return None
    # vòng ngoài phải ngược chiều kim đồng hồ (vật liệu bên trái); nếu không, mặt bị đảo -> đảo lại
    flip = poly_area(polys[0][1]) < 0
    # scale tham số để earcut ổn định (góc rad và mm khác thang)
    allP = np.vstack([p for p, _ in polys]); alluv = np.vstack([u for _, u in polys])
    data = alluv.ravel().tolist(); holes_idx = []; c = 0
    for i, (p, u) in enumerate(polys):
        if i > 0: holes_idx.append(c)
        c += len(p)
    tri = earcut(data, holes_idx)
    if not tri:
        stats['earcut_fail'] = stats.get('earcut_fail', 0) + 1; return None
    tri = np.array(tri, int).reshape(-1, 3)
    V3 = allP.copy(); UV = alluv.copy(); nb = len(V3)
    # tinh chỉnh: chia cạnh trong (không phải cạnh biên) khi lệch so với mặt cong > tol
    if not S.flat:
        boundary = set()
        c = 0
        for p, u in polys:
            m = len(p)
            for i in range(m): boundary.add((min(c + i, c + (i + 1) % m), max(c + i, c + (i + 1) % m)))
            c += m
        V3, UV, tri = refine(S, V3, UV, tri, boundary, tol)
    N = S.normal(UV)
    if not same: N = -N
    # pháp tuyến tại các đỉnh biên: tính lại theo nghịch đảo thật (đỉnh cực có thể sai)
    # hướng tam giác theo pháp tuyến
    A = V3[tri[:, 0]]; B = V3[tri[:, 1]]; C = V3[tri[:, 2]]
    fn = np.cross(B - A, C - A)
    avg = N[tri[:, 0]] + N[tri[:, 1]] + N[tri[:, 2]]
    bad = (fn * avg).sum(1) < 0
    tri[bad] = tri[bad][:, [0, 2, 1]]
    # đỉnh suy biến (cực) -> dùng pháp tuyến tam giác
    nn = np.linalg.norm(N, axis=1)
    if np.any(nn < 0.5) or np.any(~np.isfinite(nn)):
        fn2 = np.cross(V3[tri[:, 1]] - V3[tri[:, 0]], V3[tri[:, 2]] - V3[tri[:, 0]])
        acc = np.zeros_like(V3)
        for k in range(3): np.add.at(acc, tri[:, k], fn2)
        badv = (nn < 0.5) | ~np.isfinite(nn)
        N[badv] = acc[badv] / np.maximum(np.linalg.norm(acc[badv], axis=1, keepdims=True), 1e-12)
    # bỏ tam giác diện tích 0
    A = V3[tri[:, 0]]; B = V3[tri[:, 1]]; C = V3[tri[:, 2]]
    ar = np.linalg.norm(np.cross(B - A, C - A), axis=1)
    tri = tri[ar > 1e-10]
    return V3, N, tri


def refine(S, V3, UV, tri, boundary, tol, max_iter=7):
    V3 = list(V3); UV = list(UV); tri = [tuple(t) for t in tri]
    mid = {}
    for it in range(max_iter):
        # quyết định chia theo cạnh
        edges = {}
        for t in tri:
            for i in range(3):
                a, b = t[i], t[(i + 1) % 3]; k = (a, b) if a < b else (b, a)
                edges[k] = None
        todo = [k for k in edges if k not in mid and k not in boundary]
        if not todo: break
        ka = np.array(todo)
        uva = np.array([UV[i] for i in ka[:, 0]]); uvb = np.array([UV[i] for i in ka[:, 1]])
        um = (uva + uvb) / 2
        pa = np.array([V3[i] for i in ka[:, 0]]); pb = np.array([V3[i] for i in ka[:, 1]])
        sm = S.eval(um)
        dev = np.linalg.norm(sm - (pa + pb) / 2, axis=1)
        split = dev > tol
        if not split.any(): break
        for k, s, u, p in zip(todo, split, um, sm):
            if s:
                mid[k] = len(V3); V3.append(p); UV.append(u)
            else:
                mid[k] = -1
        new = []; changed = False
        for t in tri:
            m = []
            for i in range(3):
                a, b = t[i], t[(i + 1) % 3]; k = (a, b) if a < b else (b, a)
                m.append(mid.get(k, -1))
            ns = sum(1 for x in m if x >= 0)
            a, b, c = t
            if ns == 0: new.append(t); continue
            changed = True
            mab, mbc, mca = m
            if ns == 3:
                new += [(a, mab, mca), (mab, b, mbc), (mca, mbc, c), (mab, mbc, mca)]
            elif ns == 1:
                if mab >= 0: new += [(a, mab, c), (mab, b, c)]
                elif mbc >= 0: new += [(a, b, mbc), (a, mbc, c)]
                else: new += [(a, b, mca), (mca, b, c)]
            else:
                if mab < 0: new += [(a, b, mbc), (a, mbc, mca), (mca, mbc, c)]
                elif mbc < 0: new += [(a, mab, mca), (mab, b, c), (mca, mab, c)]
                else: new += [(a, mab, mbc), (a, mbc, c), (mab, b, mbc)]
        tri = new
        # các cạnh đã quyết định "không chia" có thể được xem lại ở vòng sau khi là cạnh mới: giữ nguyên quyết định
        if not changed: break
    return np.array(V3), np.array(UV), np.array(tri, int)


# ---------------------------------------------------------------- toàn bộ file
def mat_from_placement(pl):
    o, x, y, z = pl; M = np.eye(4); M[:3, 0] = x; M[:3, 1] = y; M[:3, 2] = z; M[:3, 3] = o; return M


def faces_of_shell(sf, shell_ref):
    n, a = sf.get(shell_ref)
    if n == 'ORIENTED_CLOSED_SHELL':
        return faces_of_shell(sf, a[2])
    return list(a[1])


def tessellate_faces(g, face_refs, tol, min_size=0.0, progress=False):
    stats = {}; out = []
    for i, f in enumerate(face_refs):
        try:
            r = tess_face(g, f, tol, stats)
        except NotImplementedError as e:
            stats[str(e)] = stats.get(str(e), 0) + 1; continue
        except Exception as e:
            k = 'err ' + type(e).__name__ + ' ' + str(e)[:60]; stats[k] = stats.get(k, 0) + 1; continue
        if r is None: continue
        V, N, T = r
        if min_size > 0 and np.linalg.norm(V.max(0) - V.min(0)) < min_size:
            stats['small'] = stats.get('small', 0) + 1; continue
        out.append((int(f), V, N, T))
        if progress and i % 500 == 0: print(f'  {i}/{len(face_refs)}', file=sys.stderr, flush=True)
    return out, stats
