// model.js — đọc mô hình 3D thật của robot (models/*.bin, chuyển từ file CAD STEP của Yaskawa).
// Định dạng: "MMB1" · uint32 độ dài header · header JSON · từng khâu: vị trí Int16×3 (lượng tử theo min/scale),
// pháp tuyến Int8×3, chỉ số tam giác Uint16×3; mỗi khối đệm cho chia hết 4 byte. Không phụ thuộc DOM (test bằng node).
const RobotModel = (() => {
  const pad4 = n => (n + 3) & ~3;
  function decode(buf) {
    const u8 = new Uint8Array(buf), dv = new DataView(buf);
    if (u8.length < 8 || String.fromCharCode(u8[0], u8[1], u8[2], u8[3]) !== 'MMB1') throw new Error('Tệp mô hình không đúng định dạng');
    const hl = dv.getUint32(4, true);
    const hdr = JSON.parse(new TextDecoder().decode(u8.subarray(8, 8 + hl)));
    let off = 8 + hl;
    const parts = hdr.parts.map(p => {
      const nv = p.nv, nt = p.nt;
      if (off + pad4(nv * 6) + pad4(nv * 3) + pad4(nt * 6) > buf.byteLength) throw new Error('Tệp mô hình bị cắt cụt');
      const q = new Int16Array(buf.slice(off, off + nv * 6)); off += pad4(nv * 6);
      const n8 = new Int8Array(buf, off, nv * 3); off += pad4(nv * 3);
      const I = new Uint16Array(buf.slice(off, off + nt * 6)); off += pad4(nt * 6);
      const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3);
      for (let i = 0; i < nv; i++) for (let k = 0; k < 3; k++) {
        P[i * 3 + k] = p.min[k] + (q[i * 3 + k] + 32768) * p.scale[k];
        N[i * 3 + k] = n8[i * 3 + k] / 127;
      }
      for (let i = 0; i < I.length; i++) if (I[i] >= nv) throw new Error('Chỉ số đỉnh vượt phạm vi ở khâu ' + p.name);
      return { name: p.name, node: p.node, color: p.color || null, geo: { P, N, I } };
    });
    return { hdr, parts, triangles: parts.reduce((s, p) => s + p.geo.I.length / 3, 0) };
  }
  // tệp được lưu dạng base64 (.b64.txt) vì trang chỉ phục vụ các kiểu tệp web chuẩn
  function fromBase64(txt) {
    const s = txt.replace(/\s+/g, ''), bin = typeof atob === 'function' ? atob(s) : Buffer.from(s, 'base64').toString('binary');
    const u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    return u8.buffer;
  }
  // tải từ URL (trình duyệt); trả về null nếu không tải được để cảnh giữ mô hình khối đơn giản
  async function load(url) {
    try {
      const r = await fetch(url); if (!r.ok) throw new Error('HTTP ' + r.status);
      return decode(/\.txt$/.test(url) ? fromBase64(await r.text()) : await r.arrayBuffer());
    } catch (e) { console.warn('Không tải được mô hình 3D:', url, e.message); return null; }
  }
  return { decode, fromBase64, load };
})();
if (typeof module !== 'undefined') module.exports = RobotModel;
