# Lab Robot MotoMINI — mô phỏng phòng thí nghiệm robot công nghiệp

Trang web mô phỏng 3D phòng thí nghiệm robot Yaskawa, chạy hoàn toàn trong trình duyệt: cánh tay **MotoMINI** với bộ điều khiển **YRC1000micro** và bộ lập trình cầm tay, machine controller **MP3300**, băng tải có cảm biến quang, mâm xoay A1, thanh trượt B1/C1, Control Panel, I/O Box, camera và máy tính. Sinh viên thao tác bằng nút trên bộ lập trình ảo hoặc viết chương trình (job INFORM, ladder, motion MPE720, mã máy tính gửi khung Ethernet) như trên thiết bị thật.

- Sinh viên thực hiện: _(họ tên, MSSV)_
- Tài liệu hướng dẫn thí nghiệm (Word, 59 trang, 8 bài + phụ lục): [`docs/Huong-dan-thi-nghiem-Lab-Robot-MotoMINI.docx`](docs/Huong-dan-thi-nghiem-Lab-Robot-MotoMINI.docx)
- Bản chạy trực tuyến: `https://<tên-tài-khoản>.github.io/<tên-kho>/` _(sau khi bật GitHub Pages, xem bên dưới)_

## Các bài thí nghiệm

| Bài | Nội dung | Mô phỏng có |
|---|---|---|
| 1 | Vận hành robot công nghiệp | Bộ lập trình đủ 3 chế độ TEACH/PLAY/REMOTE, JOG 4 hệ tọa độ (JOINT, CARTESIAN, TOOL, USER), dạy điểm, job INFORM, chạy thử, nam châm OUT#1, công tắc IN#5–8, đèn OUT#5–8 |
| 2 | Giao tiếp robot và machine controller | Ladder cho MP3300, băng tải + cảm biến DI_11, phối hợp I/O với robot; điều khiển robot qua Ethernet bằng MSG-SNDE, soạn khung, giám sát gói tin |
| 3 | Điều khiển servo dùng machine controller | Ngôn ngữ motion MPE720 (ZRN cách 19, MOV, MVS, MVT, IOW, WHILE, IF, FOR, TIM…), gọi bằng MSEE, giới hạn mềm, công tắc hành trình, alarm trục, hệ luân chuyển kín |
| 4 | Giao tiếp robot và máy tính | Giao thức High-Speed Ethernet (header "YERC" 32 byte), ứng dụng máy tính kiểu Qt, console JavaScript gửi/nhận UDP, động học thuận |
| 5 | Kết hợp vision và robot | Camera ảo, tách vật theo độ bão hòa, tìm tâm và góc, hiệu chuẩn ảnh → robot, gắp bù góc; phương án camera trên máy tính |
| 6 | Hai robot dùng chung vùng làm việc | Hai robot, vùng giao thoa dạng hộp, bắt tay bằng I/O, phát hiện va chạm giữa hai robot |
| 7 | Chẩn đoán sự cố (bài mở rộng) | Gài ngẫu nhiên 1 trong 8 lỗi phần cứng, đồng hồ đo điện áp 12 điểm, nộp chẩn đoán, chấm điểm, ladder tự giám sát |
| 8 | Xếp pallet từ băng tải (bài mở rộng) | Máy cấp phôi, pallet 2×3 (tùy chọn 2 tầng, đặt lệch, xoay 8°), SFTON, khung USER#1, đo thời gian chu kỳ |

Ngoài ra: chế độ nhiệm vụ có chấm điểm và gợi ý từng bước, xuất báo cáo Markdown, lưu/nạp tệp dự án JSON, đồ thị chuyển động (xuất CSV), nhập/xuất job `.JBI`, mô hình 3D thật của robot và tủ điều khiển chuyển từ file CAD của Yaskawa.

## Chạy thử

**Cách 1 — GitHub Pages (khuyên dùng để nộp bài):** vào kho trên GitHub → **Settings** → **Pages** → mục _Build and deployment_ chọn **Source: Deploy from a branch**, **Branch: `main`**, thư mục **`/ (root)`** → **Save**. Sau 1–2 phút, trang chạy tại `https://<tên-tài-khoản>.github.io/<tên-kho>/`.

**Cách 2 — trên máy tính:** trong thư mục dự án chạy một máy chủ tĩnh bất kỳ, ví dụ

```bash
python3 -m http.server 8000
```

rồi mở <http://localhost:8000>. Cần trình duyệt có WebGL (Chrome, Edge, Firefox bản mới).

> Không nên mở `index.html` bằng cách nhấp đúp (giao thức `file://`): trình duyệt chặn việc tải mô hình 3D trong thư mục `models/`, trang vẫn chạy nhưng robot và tủ điều khiển chỉ hiện dạng khối đơn giản.

## Kiểm thử

Phần logic (động học, trình biên dịch INFORM, ladder, motion, giao thức Ethernet, camera, các bài thí nghiệm, chấm điểm) tách khỏi giao diện và có 16 bộ kiểm thử chạy bằng Node.js, không cần cài thêm gói nào:

```bash
node test/run-all.js      # hoặc: npm test
```

`test/fuzz.test.js` chạy hàng nghìn thao tác ngẫu nhiên (đổi cảnh, E-STOP, HOLD, JOG, chạy job…) và kiểm tra các bất biến của mô phỏng.

## Cấu trúc thư mục

```
index.html            trang chính
css/app.css           giao diện
js/kin.js             động học MotoMINI (FK, IK, góc Euler, quy đổi xung)
js/inform.js          biên dịch và chạy job INFORM
js/ladder.js          ladder dạng text cho MP3300
js/motion.js          trình thông dịch motion MPE720
js/yerc.js            giao thức High-Speed Ethernet (khung "YERC", mã lỗi)
js/vision.js          camera ảo, xử lý ảnh, hiệu chuẩn (Bài 5)
js/lab.js             mô phỏng thiết bị: robot, I/O, băng tải, trục A1/B1/C1, vật thể, va chạm
js/examples.js        chương trình mẫu của từng bài
js/missions.js        chế độ nhiệm vụ, chấm điểm, báo cáo, tệp dự án
js/faults.js          Bài 7: lỗi gài sẵn, điểm đo, chấm chẩn đoán
js/jbi.js             nhập/xuất job .JBI
js/jsguard.js         chống treo trang khi console có vòng lặp vô hạn
js/gl3d.js            bộ dựng hình WebGL tự viết (có bóng đổ)
js/model.js           đọc mô hình 3D nén (định dạng MMB1)
js/scene.js           dựng cảnh 3D phòng thí nghiệm
js/pendant.js         bộ lập trình cầm tay
js/netui.js, camui.js, missionui.js, faultui.js, plotui.js, savefile.js, ui.js   giao diện các tab
models/*.b64.txt      mô hình 3D robot MotoMINI và tủ YRC1000micro (base64)
tools/                công cụ Python chuyển file CAD STEP sang lưới tam giác (dùng một lần, không cần để chạy trang)
test/                 kiểm thử bằng Node.js
docs/                 tài liệu hướng dẫn thí nghiệm (Word)
ROADMAP.md            đặc tả rút từ tài liệu thí nghiệm, quy ước của mô phỏng và nhật ký phát triển
```

## Công nghệ

HTML, CSS và JavaScript thuần, **không dùng thư viện ngoài** và không cần mạng sau khi tải trang. Bộ dựng hình 3D (`js/gl3d.js`) viết trực tiếp trên WebGL. Công cụ chuyển file CAD (`tools/step2mesh.py`) tự đọc định dạng STEP và chia lưới bề mặt chỉ với Python + NumPy.

## Ghi chú

- Thông số thiết bị, sơ đồ nối dây và yêu cầu các bài lấy từ tài liệu thí nghiệm của phòng lab. Những chỗ tài liệu không nói rõ (một số mã lỗi Ethernet, kích thước cam về zero, bố trí Bài 5–8…) là quy ước riêng của mô phỏng và được ghi rõ trong `ROADMAP.md`.
- Mô hình 3D của robot MotoMINI và tủ YRC1000micro được chuyển từ file CAD do Yaskawa công bố trên trang của hãng; bản quyền các mô hình này thuộc Yaskawa, chỉ dùng cho mục đích học tập.
