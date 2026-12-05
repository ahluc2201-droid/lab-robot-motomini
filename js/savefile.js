// savefile.js — lưu tệp khi trang chạy độc lập (GitHub Pages, máy chủ tĩnh): tạo Blob và tải xuống bằng thẻ <a download>.
// Trong artifact của Claude (có window.claude) thì trả false để dùng capability "downloads" / hộp chữ như cũ.
const SaveFile = (() => {
  function local(filename, text) {
    if (typeof window === 'undefined' || window.claude || typeof Blob === 'undefined') return false;
    try {
      const type = /\.json$/.test(filename) ? 'application/json' : /\.csv$/.test(filename) ? 'text/csv' : 'text/plain';
      const url = URL.createObjectURL(new Blob([text], { type: type + ';charset=utf-8' }));
      const a = document.createElement('a'); a.href = url; a.download = filename; a.style.display = 'none';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      return true;
    } catch (e) { return false; }
  }
  return { local };
})();
if (typeof module !== 'undefined') module.exports = SaveFile;
