# Lab Robot MotoMINI — lộ trình phát triển

Mục tiêu: mô phỏng đầy đủ 5 bài thí nghiệm (Tóm tắt, Bài 1–4, Phụ lục; ĐHBK TP.HCM, 01/2021), hạn chót thứ Sáu 04/12/2026.
Mỗi lần chạy: làm 1–2 hạng mục kế tiếp chưa xong, tự review code, chạy test, xuất bản lại, ghi CHANGELOG bên dưới.

## Kiến trúc (tất cả là file tĩnh, không thư viện ngoài)
- js/kin.js — động học MotoMINI (trục L cao 169, lệch 20, 165/165/40 mm — khớp file CAD), FK, IK số DLS, Euler Yaskawa, quy đổi xung
- js/inform.js — biên dịch + chạy INFORM (Runner, host API). Có IMOV (BF/RF/TF/UF#(1), host.curXYZ/frameR), SETE/GETE (phần tử 1..6,
  đơn vị 0.001 mm / 0.0001° như YRC thật; SETE làm q = null để giải lại IK)
- js/ladder.js — ladder dạng text cho MP3300 (Scanner), bí danh địa chỉ thật (OB80000, IB80001, IB0C40C…)
- js/motion.js — trình thông dịch Motion MPE720 (Engine: ABS/INC, MOV, MVS, ZRN, IOW, TIM, WHILE, IF, VAR, gán thanh ghi)
- js/yerc.js — giao thức High-Speed Ethernet "YERC": dựng/giải khung, server phía robot (Yerc.handle với adapter), mã lỗi,
  khung mẫu (Yerc.frames), bảng trường để hiển thị — dùng chung cho MSG-SNDE (Bài 2) và máy tính (Bài 4)
- js/plotui.js — đồ thị chuyển động ở đầu tab Nhật ký: góc 6 khớp / tốc độ TCP / X Y Z, 20 s gần nhất, lấy mẫu 20 Hz, canvas theo DPR.
- Profile chuyển động (lab.js trapT/trap): hình thang, tăng/giảm tốc ≤ 0,25 s; MOVL giữ đúng V=, MOVJ khớp chậm nhất đúng VJ × VMAX
  (trước 02/12 tối: cycloid với T = 1,3 × quãng/tốc độ → đỉnh tốc độ ≈ 1,54 × lệnh).
- js/jbi.js — nhập/xuất job .JBI (THỬ NGHIỆM, chưa đối chiếu tệp thật): parse (//NAME, //POS ///POSTYPE PULSE|BASE|USER, Cxxxxx=…,
  //INST), toSim (C → biến P trống từ P060, xung → q + FK, USER → đổi qua sim.user1), build (///NPOS 0, CRLF), varList. Nút ở tab Job.
- js/jsguard.js — chèn __g() vào điều kiện while/do…while/for(;;) của mã console Bài 4 (không thêm dòng) + watchdog: luồng chính bị
  chiếm > 3 s (setInterval không chạy được) thì ném lỗi rõ ràng; netui hủy mọi hẹn giờ còn treo khi chương trình kết thúc.
- js/netui.js — tab Ethernet: sơ đồ mạng + bảng kết nối 218IFD, ứng dụng máy tính kiểu Qt, console JS (async, có Dừng),
  soạn khung → MW cho MSG-SNDE, giám sát gói tin (giữ yên danh sách khi trỏ chuột/chạm)
- js/lab.js — Lab.Sim: robot controller, I/O, băng tải, mâm xoay A1, trục B1/C1 (ZRN cách 19, giới hạn mềm, OT, alarm trục,
  va chạm nam châm trục C), MSEE + bit MPMn.*, vật thể, va chạm
- js/examples.js — ví dụ mẫu Bài 1, 2 (I/O + Ethernet), 3 (ladder + MPM001/002/003 + GL), 4 (console), 5 (job camera + khay), 6 (job R1/R2, điểm đổi sang tọa độ R2)
- Nhiều robot (Bài 6): Lab.Sim giữ robots[0..1]; các trường robot (q, mode, servo, runner, jobs, P, out…) là accessor trỏ vào
  sim.cur. sim.withRobot(r, f) đổi robot tạm thời; sim.selectRobot(i) = robot của bộ lập trình / tab Job / bàn phím.
  Mỗi robot có base {p, yaw}; toWorld/worldPose cho vật, va chạm mặt bàn, vẽ 3D. Robot 2 chỉ active ở cảnh 'bai6'.
- js/vision.js — camera ảo Bài 5 (logic thuần): mô hình pinhole (project/backProject), dựng ảnh RGBA từ vật + robot che khuất,
  tách vật theo độ bão hòa, vùng liên thông, tâm (moment bậc 1), góc vật vuông (pha Σ(du+i·dv)⁴ / 4), lọc nhiễu / chạm mép / dính nhau,
  hiệu chuẩn affine bình phương tối thiểu (toRobot, angleToRobot). Lab.Sim: camSnap/camProcess/camReprocess/camTrigger/camStep, b5Result.
- js/camui.js — tab Camera: ảnh màu / nhị phân / kết quả, chụp liên tục, xáo vật, ngưỡng, bảng vật, ghép cặp điểm ↔ TCP, bảng hiệu chuẩn.
- js/missions.js — chế độ nhiệm vụ (logic thuần): 10 nhiệm vụ (Bài 1, 2, 2·YC2, 3, 4, 5, 5·máy tính, 6, 7, 8), mỗi bước có hàm kiểm tra ok(S, ctx, tracker) + gợi ý;
  Tracker (bước "dính" khi đạt, đồng hồ, lỗi = sim.alarmCount + vi phạm vùng chung, chấm điểm), report() Markdown, projectFile()/parseProject().
- js/missionui.js — thẻ "Chế độ nhiệm vụ" đầu tab Bài thí nghiệm + dải hướng dẫn trên cảnh 3D (#msBanner), lịch sử điểm,
  xuất báo cáo .md / lưu dự án .json qua capability downloads (dự phòng: hộp chữ để chép), nạp dự án bằng input file.
- js/gl3d.js — bộ dựng hình WebGL tự viết (có lưới chỉ số đỉnh cho mô hình CAD); js/scene.js — mô hình 3D phòng lab
- js/model.js + models/motomini.b64.txt, models/yrc1000micro.b64.txt — mô hình 3D thật chuyển từ file CAD STEP của Yaskawa (Holu tải từ
  trang Yaskawa). Định dạng "MMB1": header JSON + từng khâu (vị trí Int16 lượng tử, pháp tuyến Int8, chỉ số Uint16). Robot: 7 khâu
  base/S/L/U/R/B/T đặt sẵn trong khung từng nút của buildRobot (tư thế CAD: B = +90°), ~89 nghìn tam giác. Tủ: chỉ giữ mặt nhìn thấy
  từ bên ngoài (dựng mã mặt từ 102 hướng), bỏ mặt < 5 mm, ~54 nghìn tam giác. Tải nền; lỗi tải → giữ khối đơn giản cũ.
  Công cụ chuyển (Python + numpy, tự viết, không cần thư viện CAD): tools/step2mesh.py (đọc STEP, chia lưới mặt phẳng/trụ/nón/cầu/xuyến/
  đùn/B-spline, earcut + chia mịn theo sai số), tools/earcut.py, tools/robot_mesh.py + export_robot.py, tools/ctrl_mesh.py + ctrl_vis.py
  + vis.html + ctrl_export.py.
- Khung người dùng: sim.user1 {p, R, teach} (dạy ở pendant ROBOT → USER COORDINATE: TEACH ORG/XX/XY + TÍNH KHUNG, Lab.frameFrom3),
  dùng cho JOG hệ USER, IMOV/SFTON … UF#(1), Ethernet coord 18, vẽ khung 3D; lưu trong dự án (kiểm tra det = 1).
- js/pendant.js — bộ lập trình; js/ui.js — ghép giao diện, tab (có tab Motion), vòng lặp, lưu localStorage
- js/faults.js — Bài 7 chẩn đoán sự cố (logic thuần): 8 lỗi (LIST), 12 điểm đo (POINTS), Session (gài lỗi vào sim.fault, đồng hồ đo có
  giữ MAX 5 s, nộp chẩn đoán, chấm điểm, sửa + kiểm chứng). Lab.Sim đọc sim.fault ở DI_0, DI_11/sensorOut, robotIn(1), setOut(1), DI_12, conveyorOn.
  js/faultui.js — khung chẩn đoán trong mục Bài 7 của tab Bài thí nghiệm; phiên đang làm lưu ở localStorage 'motomini-bai7-v1'
  (Session.toJSON / fromJSON), tải lại trang thì khôi phục; lỗi bị gỡ do đổi cảnh thì xóa bản lưu.
- Bài 8 (lab.js B8 + b8Result, examples bai8*): cảnh 'bai8' = băng tải Bài 2 + máy cấp phôi + tấm pallet 2×3 trên palette.
- Bóng đổ (gl3d.js drawShadows): bóng phẳng theo đèn trần lên mặt bàn và mặt palette, stencil chống tối chồng; nút cast = true
  (scene.js đánh dấu mọi vật đặt trên bàn + robot + vật). Nút "Bóng" trên thanh camera; tự tắt khi máy chậm ở độ phân giải thấp nhất.
- Không dùng alert/confirm/prompt (iframe sandbox có thể chặn): xác nhận bằng hai lần bấm trên nút.
- test/*.test.js — chạy bằng node (kin, inform, ladder, scenario, motion, ethernet, bai5, bai6, missions, model, bai7, bai8, fuzz, jsguard, imov, jbi — có assert, exit code ≠ 0 khi lỗi).
  Chạy đúng: `for f in test/*.test.js; do node $f >/dev/null 2>&1; echo "$f $?"; done` (đừng đặt $(…) trước $? — sẽ in mã của lệnh con).
  test/fuzz.test.js: chuỗi thao tác ngẫu nhiên có hạt giống (FUZZ_N chuỗi × FUZZ_ACT thao tác), kiểm tra bất biến (không NaN, đồng hồ không lùi,
  vật không lồng nhau / lọt bàn, vật đang hút ↔ robot cầm + OUT#1, robot 2 chỉ ở Bài 6, lỗi Bài 7 chỉ ở Bài 2, báo cáo/snapshot không ném lỗi).

## Thông số rút từ tài liệu (để không cần PDF)
- Robot I/O: IN#1–4 ← MC DO_1–4; IN#5–8 ← công tắc I4–I7 Control Panel; OUT#1 nam châm; OUT#3 → MC DI_12; OUT#5–8 → đèn Q4–Q7.
- MC DI: 0 START, 1 STOP, 2 Servo_ON, 3 Robot_ON, 4 POT_B, 5 NOT_B, 6 HOME_B, 7 POT_C, 8 NOT_C, 9 HOME_C, 10 HOME_A, 11 cảm biến băng tải,
  12 robot OUT#3, 16–23 công tắc I0–7 Control Panel, 24–31 công tắc I0–7 I/O Box.
  MC DO: 0 biến tần S1 (băng tải), 1–4 → robot IN#1–4, 5 nam châm MAG2 trên trục C, 16–23 đèn Q0–7 Control Panel, 24–31 đèn Q0–7 I/O Box.
- Bài 3: A1 mâm xoay, B1 trượt ngang, C1 trượt đứng (servo SGD7S, Mechatrolink, địa chỉ 03H–05H). Về zero cách 19 (chỉ tín hiệu input):
  chạy Creep Speed tới cạnh lên Zero Input rồi đi thêm Travel Distance. A1: creep 50°/s, speed 50°/s, travel 360°, input DI-10.
  B1/C1: creep 20 mm/s, speed 20 mm/s, travel 0. Bắt buộc về zero C1 trước rồi mới B1. Giới hạn mềm B1 +1/−280 mm, C1 +1/−60 mm.
  Biến A1.ServoOn (OB80000), A1.Running (IB80001). Lỗi: CPU.Status.Alarm SB402, Error SB403, [CallMotion].Status.Alarm/SystemPause,
  [A1].Alarm ≠ 0; reset bằng cạnh lên [A1].AlarmClear, [CallMotion].Control.AlarmReset.
  YC 1.2 MP0002: mỗi khi DI-12 bật, mâm xoay 90°. YC 1.3 ladder: Servo On (DI-02) bật/tắt cả 3 servo, đèn DO-16..18; START/STOP băng tải như Bài 2;
  START chạy motion, STOP dừng; alarm → DO-19 nhấp nháy; Robot On (DI-03) reset alarm.
  YC 2.3 MPM002: C1→GL100 rồi B1→GL200; chờ DI-12; mâm xoay 90°; C1→GL102, bật nam châm DO-5, C1→GL100; B1→GL202; C1→GL104, tắt DO-5, C1→GL100; B1→GL200; lặp.
  Ladder: DI-24 gọi MPM001 về zero (đèn DO-24..26 báo xong), DI-25 chạy/dừng MPM002, DI-26 tạm dừng/tiếp tục, DI-31 cạnh lên reset alarm.
  Hàm motion: ZRN[A1]0[B1]0[C1]0; WHILE SB1==1; … WEND; IOW IB0C40C==1; ABS; INC; MOV[A1]900[B1]-100; (bắt đầu cùng lúc) MVS (đồng bộ kết thúc); TIM1MS T250.
  Đơn vị tham chiếu 0.1 mm hoặc 0.1° (MOV[A1]900 = 90°).
  Quy ước của mô phỏng (không có trong tài liệu): cam HOME_A rộng 6° bắt đầu tại 0°, cam HOME_B/HOME_C rộng 3 mm bắt đầu tại 0 (cạnh lên
  khi đi chiều +); OT: B1 −292/+12 mm, C1 −66/+6 mm; MOV nhanh 50°/s, 50 mm/s; MVS F = đơn vị tham chiếu/phút; TIM ×10 ms, TIM1MS ×1 ms.
  Nam châm trục C: x = 75 − B1, z = 118 + C1 (mm), y = 250. GL mẫu: GL100 0, GL102 −580, GL104 −430, GL200 −100, GL202 −1450.
  MSEE trong ladder dạng cuộn dây: cạnh lên = chạy, cạnh xuống = dừng; MPMn.PAUSE, MPMn.ARST (cạnh lên, reset cả alarm trục);
  trạng thái MPMn.BUSY/HOLD/DONE/ALM; trục A1.SERVO/ACLR (ghi), A1.RUNNING/BUSY/ZRNOK/ALARM/POS (đọc).
- Bài 2 Ethernet: MC MP3300 IP 192.168.1.1; robot 192.168.1.1x (x = 1..6), cổng 10040, UDP, BIN. Robot phải ở REMOTE.
  Header 32 byte little-endian: Identifier "YERC" (0x43524559), header size 0x20, data size, reserve1 3, processing division 1 (robot),
  ACK 0, request ID, block no 0, reserve2 "99999999", command no, instance, attribute, service, padding.
  Servo ON: cmd 0x83, instance 2, attribute 1, service 0x10 (Set_Attribute_Single), data 1 (ON) / 2 (OFF). HOLD: instance 1. Start job: cmd 0x86, instance 1, data 1.
  Ladder MSG-SNDE: Dev-Type 16 (218IFD), Pro-Type 2 (no protocol), Cir-No 1, Ch-No 1, DATA_SIZE 18 word. YC 2.1: Robot_ON lần 1 bật servo, lần 2 tắt; DI-31 chạy job.
  Quy ước của mô phỏng: cú pháp text (MSG-SNDE dev pro cir ch MWxxx size), cạnh lên của rung gửi một lần; bit MSGn.BUSY/DONE/ERR,
  MSGn.STS/AST = status/added status robot trả (255 = không trả lời); hằng hex H0083 / 0x83. Máy tính 192.168.1.100.
  Trong REMOTE nút SERVO ON READY của pendant bị khóa (servo bật từ ngoài). Đổi chế độ xóa HOLD bằng lệnh.
  Mã lỗi (quy ước mô phỏng, cần đối chiếu tài liệu thật): status 0x08 lệnh lạ, 0x09 instance/attribute sai, 0x1F + added status:
  0x1010 service sai, 0x1011 sai số byte, 0x1012 dữ liệu sai, 0x2010 đang chạy, 0x2050 HOLD lệnh, 0x2060 alarm, 0x2070 servo OFF,
  0x2080 không ở REMOTE, 0x3040 job không có/lỗi, 0x3450 E-STOP, 0x4040 ngoài vùng làm việc, 0x4050 không có I/O/biến.
  Lệnh hỗ trợ: 0x72, 0x75 (inst 1 xung, 101 Descartes), 0x78 (byte I/O 1–4 = IN, 1001–1004 = OUT; mô phỏng cho ghi OUT để có nút
  Tool On, robot thật chỉ ghi Network input 2701…), 0x7A B, 0x7B I (2 byte), 0x7C D, 0x7D R (float), 0x7F biến P (13 số: kiểu 16/17,
  …, X Y Z µm, Rx Ry Rz 0.0001°; ghi → q = null), 0x82, 0x83, 0x86, 0x87, 0x8A (26 số; coord 16/17/18/19), 0x8B (22 số).
  Quy đổi tốc độ: 100 % khớp ≈ 1000 mm/s ≈ 300 °/s.
- Bài 4: máy tính (Qt C++) là client của High-Speed Ethernet Server. Mã lệnh sau KHÔNG có trong tài liệu lab mà lấy từ hiểu biết chung về
  YRC1000 (đối chiếu "YRC1000micro Instruction for Ethernet Function" nếu có): đọc trạng thái 0x72, đọc vị trí 0x75 (instance 101 = Descartes,
  1 = xung), di chuyển Descartes 0x8A (instance 1 khớp tuyệt đối, 2 thẳng tuyệt đối, 3 thẳng tăng dần), di chuyển xung 0x8B.
  Phản hồi: status 0 = OK, added status = mã lỗi. Tỷ lệ xung/độ: S 34816/30, L 102400/90, U 51200/90, R/B/T 10204/30.
  Giao diện mẫu: Connection (IP 192.168.1.11, Port 10040, File Port 10041, Connect), Basic control (Go home, Tool On, Servo On),
  Current Position (X Y Z Roll Pitch Yaw, Get Position, Robot Status), Set Position (X…Yaw, Speed, XYZ/RPY, Link Abs/Line Abs/Line Inc),
  Incremental Position (− + từng trục, DISTANCE, SPEED), Get Joint + Calculate Forward Kinematic (J1..J6 → X…Yaw).
- Kích thước MotoMINI từ file CAD Yaskawa (000_ARM_BEND_29_HP4_LIGHT_ASM): trục S tại tâm đế, trục L cao 169 mm so với mặt đế (trước
  02/12 mô phỏng dùng 103 — sai), lệch S–L 20, L–U 165, U–tâm cổ tay 165, cổ tay–mặt bích 40, mặt bích Ø30,4. Tủ YRC1000micro (bản
  GP4/GP7/GP8): 425 × 277 × 180 mm + chân 4 mm, quạt ở mặt sau, mặt đấu nối (cáp robot) quay ra phòng.
- Bài 6 (do Holu đặt, quy ước của mô phỏng): robot 2 ở (370, −240) quay 180°, IP 192.168.1.12; trạm đệm (190, −150) trên palette,
  khu xếp hàng R2 (330, −50) trên bàn; hộp giao thoa mặc định X 120…275, Y −215…−78, Z 0…260 mm (tọa độ robot 1).
  Dây: OUT#9–12 ↔ IN#9–12 hai robot, OUT#16 = TCP trong hộp (tự động) → IN#16 robot kia, IN#13 = cảm biến trạm đệm (cả hai).
  Va chạm hai robot: capsule bán kính 62/32/28/20/11 mm (thân, tay dưới, tay trên, cổ tay, nam châm) + vật đang cầm 16 mm.
  Khóa cứng (tùy chọn): robot dừng ở biên hộp khi robot kia đang trong hộp. Job mẫu: bắt tay bằng OUT#9 (R1 ưu tiên, R2 nhường).
- Bài 7 (bài thực tế mới, quy ước mô phỏng): hệ thống Bài 2 + job/ladder mẫu, gài 1 trong 8 lỗi: wire_di0, sensor_dead, sensor_stuck, wire_di11,
  inverter, wire_in1, wire_out1, wire_out3. Đèn LED trên thân cảm biến quang = tín hiệu ra của cảm biến (sensorOut), không phải DI_11.
  Điểm: 100 − 15 × lần nộp sai − 2 × số lần đo vượt 8; xem đáp án = 0. Kiểm chứng sau sửa: có vật MỚI lên mâm + DO_2.
  "Đặt lại cảnh" Bài 2 giữ lỗi; đổi sang cảnh khác thì gỡ lỗi.
- Bài 8 (bài thực tế mới, quy ước mô phỏng): 6 ô pallet (130/170/210, −195/−145), bước cột 40 mm, hàng 50 mm, tấm pallet x 98…242,
  y −222…−118 trên palette. Máy cấp phôi thả vật ở y = 315 khi đầu băng tải trống và băng tải chạy, tối đa 6 vật. Vật dừng ở cảm biến
  tại y ≈ −58 (gắp ở đó). Đạt: 6/6 ô lệch ≤ 4 mm, không vật lạc, chu kỳ trung bình (vật đầu → vật cuối) < 3 s; mẫu ≈ 2,0 s (≈ 1,8 s trước khi đổi sang profile hình thang).
  Tùy chọn pallet đặt lệch (sim.b8shift = [12, −8] mm, b8cells()/b8plate(), lưu trong dự án): bài tập dạy lại riêng ô 1.
  Tùy chọn 2 tầng (sim.b8layers, lưu trong dự án): 12 ô, tầng 2 ở z = mặt palette + 20; vật nằm lệch tầng hoặc tầng vượt số tầng = vật lạc.
- Bài 5 (tóm tắt): lấy vị trí + góc vật từ camera Cognex hoặc camera thường + OpenCV, chuyển tọa độ, gắp bù góc nghiêng.
  Quy ước của mô phỏng: camera 320×240 px tại (170, −175, 620) mm nhìn thẳng xuống, lắp lệch 2.5°, f = 822 px (≈ 0.72 mm/px ở mặt vật),
  ảnh lật (v hướng xuống). 4 vật 25×25×20 mm ngẫu nhiên trên palette (seed b5seed, nút "Xáo vật mới"), góc −45…45°. Khay đích 4 ô
  (150, −60/−20/20/60) trên bàn, ngoài khung hình. Dây: robot OUT#14 cạnh lên → chụp; xử lý 150 ms → IN#14 = ON. Kết quả: B050 số vật,
  B051 màu vật 1 (0 đỏ, 1 vàng, 2 xanh ngọc, 3 tím), P050 = X Y Zmặt-vật 180 0 Rz. Chưa hiệu chuẩn → B050 = 0. Đạt: 4/4 vật trong khay,
  lệch góc < 3°, RMS hiệu chuẩn < 1 mm.

## Việc cần làm (theo thứ tự ưu tiên)
1. [x] Bài 3: trình thông dịch Motion MPE720 (VAR/END_VAR, ZRN cách 19, MOV/MVS ABS/INC, IOW, WHILE/WEND, TIM1MS, IF/IEND, gán GL/DB/OB),
       MSEE từ ladder (Run/Stop/Pause/AlarmReset, Status.Alarm), giới hạn mềm B1 +1/−280, C1 +1/−60, đèn DO-24..26 báo về zero,
       DO-19 nhấp nháy khi alarm; ví dụ mẫu MPM001/MPM002; trục C nhặt vật trên mâm xoay đưa về đầu băng tải (hệ luân chuyển kín).
2. [x] Bài 2 phần Ethernet: chế độ REMOTE, khung High-Speed Ethernet (header 32 byte "YERC", cmd 0x83 servo, 0x86 start job…),
       MSG-SNDE trong ladder, nút Robot_ON bật/tắt servo, DI_31 chạy job.
3. [x] Bài 4: tab "Máy tính (Qt)": giao diện giống Hình Yêu cầu 1 (Connection, Basic control, Current/Set/Incremental position,
       Get joints + FK), console viết code JS gửi/nhận byte UDP tới server mô phỏng 192.168.1.1x:10040; hiển thị hex frame.
4. [x] Bài 6 (Holu chọn, ưu tiên trước Bài 5): HAI ROBOT DÙNG CHUNG VÙNG LÀM VIỆC + KHÓA LIÊN ĐỘNG (interlock).
       - Tách robot thành lớp riêng (q, servo, chế độ, runner INFORM, jobs, biến P, OUT/IN, alarm) để Lab.Sim chứa mảng robots[];
         robot 2 có ma trận đặt gốc riêng (vị trí + góc xoay trên bàn). Giữ nguyên hành vi robot 1 và mọi test cũ phải qua.
       - Robot 2 (MotoMINI thứ hai, YRC1000micro riêng) đặt đối diện robot 1 sao cho hai vùng làm việc giao nhau ở một
         "trạm đệm" chung (ví dụ khay trung chuyển cạnh băng tải). Cảnh mới "Bài 6 · hai robot" trong ô chọn cảnh.
       - Bộ lập trình có công tắc chọn R1/R2 (mỗi robot có mode, servo, job, P riêng); HUD hiện cả hai; tab Job chọn robot.
       - Dây nối interlock: R1 OUT#9–12 → R2 IN#9–12 và R2 OUT#9–12 → R1 IN#9–12 (ghi rõ trong giao diện).
       - Vùng giao thoa dạng hộp (giống "cubic interference area" của Yaskawa): mỗi robot tự bật một ngõ ra khi TCP nằm trong
         vùng chung (ví dụ OUT#16), có thể cấu hình hộp trên giao diện và vẽ hộp bán trong suốt trong cảnh 3D.
       - Phát hiện va chạm giữa hai robot (khoảng cách giữa các khâu xấp xỉ hình trụ/capsule): chạm → ALARM cả hai, ngắt servo.
       - Kịch bản mẫu: R1 gắp vật từ băng tải đặt lên trạm đệm; R2 lấy vật từ trạm đệm xếp vào palette/hộp. Bắt tay
         xin–cấp quyền vào vùng chung (REQ/GRANT/BUSY) bằng WAIT/DOUT; job mẫu cho cả hai và nút "Kiểm tra": đủ số vật,
         không lần nào cả hai robot cùng ở trong vùng chung, không va chạm.
       - Bài tập gợi ý: xóa một lệnh WAIT trong job mẫu để thấy va chạm; tự viết handshake; so sánh thời gian chu kỳ.
5. [x] Bài 5: camera ảo nhìn xuống bàn, vật xoay ngẫu nhiên, tìm tâm/góc, hiệu chuẩn ảnh→robot, gắp bù góc (làm nếu còn thời gian).
6. [x] Trải nghiệm: chế độ "nhiệm vụ" có chấm điểm, hướng dẫn từng bước, xuất báo cáo (chép job/ladder), lưu/nạp file dự án.
7. [x] Review tổng thể, tối ưu hiệu năng di động, kiểm tra truy cập bàn phím.
8. [x] (Holu yêu cầu 02/12) Mô hình 3D thật từ file CAD Yaskawa: robot MotoMINI + tủ YRC1000micro.
9. [x] (Holu yêu cầu 02/12) Bóng đổ lên mặt bàn / palette.
10. [x] (Holu yêu cầu 02/12, bài thực tế mới) Bài 7 · Chẩn đoán sự cố.
11. [x] (Holu yêu cầu 02/12, bài thực tế mới) Bài 8 · Xếp pallet từ băng tải, đo thời gian chu kỳ.
12. [x] (Holu "tiếp tục" 02/12 tối) Chế độ nhiệm vụ cho Bài 7 và Bài 8.
13. [x] (Holu: làm liên tục tới hết phiên, 02/12 tối, v14–v35) Sửa 3 lỗi treo / sai (INFORM thiếu ")", console vòng lặp quên await,
       đồng hồ lùi khi đặt lại cảnh), profile tốc độ hình thang; thêm IMOV/SETE/GETE, ladder MUL/DIV/INC/DEC, motion FOR/MVT/POS,
       Ethernet biến I/D/R/P, khung USER#1 dạy 3 điểm, Bài 7 watchdog + lỗi DI_0 + lưu phiên, Bài 8 2 tầng / lệch / xoay, Bài 5 camera
       trên máy tính, nhập/xuất .JBI, đồ thị chuyển động, dải chào mừng, test fuzz.

## Quy ước chấm điểm (chế độ nhiệm vụ)
- 70 điểm hoàn thành (chia đều các bước) + 15 thời gian (≤ thời gian chuẩn: đủ; giảm tuyến tính về 0 ở 3× chuẩn) + 15 an toàn
  (−5 mỗi alarm / E-STOP / lần hai robot cùng ở vùng chung; tính theo tỉ lệ bước đã xong). Mỗi gợi ý −3. Nạp ví dụ mẫu khi đang làm → tối đa 50.
- Bài 7 (m7): chỉ tính phiên chẩn đoán gài SAU khi bấm Bắt đầu (sim.faultSes.t0 ≥ t0); an toàn = −5 mỗi lần nộp chẩn đoán sai, alarm do
  chính lỗi gây ra không trừ; job/ladder mẫu nạp sẵn nên không giới hạn 50. Bài 8 (m8): 6 bước, bước cuối = 6/6 ô + chu kỳ < 3 s.
- Đồng hồ mô phỏng sim.time chỉ tăng: reset() ("Đặt lại cảnh", nạp dự án) không đưa về 0.
- Bắt đầu nhiệm vụ = đặt lại cảnh của bài + xóa thống kê Ethernet; job, điểm P, ladder, hiệu chuẩn camera được giữ.
  Tiến độ lưu trong trình duyệt (khôi phục sau khi tải lại trang) và trong tệp dự án.

## Kế hoạch các lần chạy còn lại
- 30/11: Bài 2 Ethernet + Bài 4 — XONG.
- 01/12 (đêm, Holu yêu cầu đẩy nhanh): Bài 6 — XONG.
- 01/12 sáng: Bài 5 (camera ảo, tìm tâm/góc, hiệu chuẩn, gắp bù góc) — XONG. 01/12 (chạy thêm 1 giờ theo yêu cầu Holu): mục 6 — XONG.
- 01/12 (chạy thêm theo yêu cầu Holu): mục 7 — XONG. Mọi hạng mục đã xong trước hạn.
- 01/12 chiều: review nhanh, sửa lỗi đổi cảnh khi job đang chạy + đầu trang trên điện thoại.
- 02/12: review nhanh — mọi test qua, Bài 6 chạy bằng click đạt 3/3; sửa nhãn 3D chồng nhau / bị HUD che — XONG.
- 02/12 chiều (Holu yêu cầu): mô hình 3D thật từ file CAD Yaskawa cho robot + tủ YRC1000micro — XONG; bóng đổ, Bài 7, Bài 8 — XONG.
- 02/12 chiều (lần chạy theo lịch): review nhanh — sửa nút xác nhận Bài 7, đếm chu kỳ Bài 8.
- 03/12: review nhanh — không lỗi; theo câu hỏi của Holu ghi rõ cảnh dùng chung (Bài 1, 4 · Bài 2, 7), sửa ô chọn cảnh bị cắt trên điện thoại.
- 04/12: chỉ sửa lỗi, đánh bóng, tổng kết — XONG (v39).

## CHANGELOG
- 2026-12-04 (v39, lần chạy cuối): sửa lỗi trên điện thoại — trang tự nhảy xuống bộ lập trình ngay khi mở và mỗi lần con trỏ job đổi dòng
  (scrollIntoView kéo cả trang); nay chỉ cuộn bên trong màn hình pendant, tab đang ẩn thì cuộn bù khi mở lại. Review cuối: 16 bộ test
  node qua; trang thật: 9 bài Chuẩn bị cảnh + Nạp mẫu + Kiểm tra không lỗi, Bài 1 (3/3 ô B) và Bài 8 (6/6 ô, chu kỳ 2,01 s) chạy trọn bằng
  click, HOLD → START → E-STOP đúng, 150 thao tác ngẫu nhiên trên desktop không lỗi trang, 390 px không tràn ngang (thanh tab cuộn ngang).
- 2026-12-03 (v38, Holu hỏi vì sao ô chọn cảnh nhảy số 1, 2, 3, 5, 6, 8): ô chọn là danh sách CẢNH, Bài 4 dùng chung cảnh Bài 1, Bài 7
  dùng chung cảnh Bài 2 → ghi rõ "Bài 1, 4 · palette A1–C", "Bài 2, 7 · băng tải, mâm xoay" + chú thích khi rê chuột, nhật ký đổi cảnh
  ghi "dùng chung cho Bài 4/7". Điện thoại: đầu trang rút tên còn "MotoMINI", ô chọn cảnh giãn hết chỗ trống (390 px: 117 px → 197 px,
  "Bài 6 · hai robot" không còn bị cắt). Review sáng 03/12: 16 bộ test qua, 9 bài nạp mẫu + kiểm tra, 200 thao tác ngẫu nhiên, không lỗi.
- 2026-12-02 (v37, tối — tiếp tục): đồ thị chuyển động có "Xuất CSV" (t, 6 khớp, X Y Z, tốc độ TCP — 20 s gần nhất) để vẽ lại trong báo
  cáo. Rà lại: kiểu biến INFORM (B 0…255, I 16 bit, D làm tròn, R thực) đúng; điện thoại 390 px không tràn ngang.
- 2026-12-02 (v36, tối — tiếp tục): Bài 6 đo chu kỳ (sim.b6places / b6Cycle): HUD có dòng "Xếp hàng n vật · chu kỳ x s", Kiểm tra ghi chu
  kỳ trung bình — làm được bài tập (4) so sánh khi đổi hộp giao thoa (job mẫu ≈ 7,4 s/vật). test/bai6.test.js +1.
- 2026-12-02 (v35, tối — tiếp tục): bài tập pallet xoay nhắc xoay trục T 8° khi dạy lại ô 1. Bấm loạn 2 × 160 thao tác trên v34: không lỗi.
- 2026-12-02 (v34, tối — tiếp tục): motion thêm POS [trục]giá_trị (đặt tọa độ chương trình tại vị trí hiện tại — dời gốc chương trình,
  giới hạn mềm vẫn tính theo điểm zero, ZRN xóa độ dời). Kiểm tra thêm bằng đo đạc: MOVC giữ đúng V trên cung, JOG LOW/MED/HIGH =
  10/40/100 mm/s đúng thông số. test/motion.test.js +3 kiểm thử.
- 2026-12-02 (v33, tối — tiếp tục): đồ thị chuyển động (tab Nhật ký): góc khớp, tốc độ TCP, X Y Z trong 20 s — thấy rõ khác biệt MOVJ /
  MOVL. Nhờ đồ thị phát hiện LỖI MÔ PHỎNG: MOVL V=100 cho TCP chạy tới 153 mm/s (profile cycloid kéo dài 1,3 lần nhưng đỉnh tốc độ gấp
  đôi trung bình). Nay dùng profile hình thang: MOVL giữ đúng 100 mm/s ở đoạn giữa, MOVJ khớp chậm nhất đúng VJ × tốc độ tối đa.
  Thời gian chu kỳ đổi nhẹ (Bài 8 mẫu 1,78 → 2,01 s, vẫn < 3 s); test Bài 7 watchdog nới cửa sổ lên 45 s. test/imov.test.js +2 kiểm thử
  khóa tốc độ. Mọi 16 bộ test đều qua.
- 2026-12-02 (v32, tối — tiếp tục): tab Job INFORM có "Nhập .JBI" / "Xuất .JBI" (thử nghiệm): mang job lưu từ YRC1000 thật vào mô
  phỏng — vị trí dạy sẵn C00000… (xung, Descartes hoặc theo USER#1) đổi thành biến P trống từ P060, lệnh MOV đổi theo; xuất job đang
  chọn ra .JBI (CRLF, ///NPOS 0) + liệt kê giá trị các biến P job dùng để nhập tay vào robot thật. Tên trùng thì thêm hậu tố -2.
  test/jbi.test.js (11 kiểm thử, gồm chạy job vừa nhập tới END). Kiểm tra trên trang thật bằng tệp mẫu.
- 2026-12-02 (v31, tối — tiếp tục): hướng dẫn Bài 4 thêm bước trao đổi biến B/I/D/R/P với job robot. Rà lại trên mã mới nhất: điện thoại
  390 px không phần tử nào tràn ngang (4 cảnh × 9 tab), bấm loạn 2 × 160 thao tác không lỗi trang; 15 bộ test node đều qua.
- (v34) POS đã làm: trục có thêm pofs, axisPos = x − off − pofs; giới hạn mềm kiểm tra theo điểm zero; ZRN đặt pofs = 0.
- 2026-12-02 (v30, tối — tiếp tục): motion thêm MVT [trục]đích … T ms (định vị theo thời gian, các trục tới cùng lúc). POS chưa làm: cần
  lớp tọa độ chương trình tách khỏi điểm zero (giới hạn mềm đang tính theo điểm zero). test/motion.test.js +2 kiểm thử.
- 2026-12-02 (v29, tối — tiếp tục): chế độ nhiệm vụ thêm "Bài 5 · máy tính" (6 bước: hiệu chuẩn, REMOTE, camera() trên máy tính, ghi
  P050 bằng 0x7F, chạy job 0x86, 4/4 vật thẳng hàng). test/missions.test.js: chạy trọn nhiệm vụ đạt 100 điểm.
- 2026-12-02 (v28, tối — tiếp tục): Bài 5 thêm phương án "camera thường + máy tính" (đúng như tài liệu tóm tắt Bài 5): console máy tính có
  `await camera()` (chụp + xử lý ảnh, trả x/y/rz đã hiệu chuẩn), nút "Ví dụ camera (Bài 5)" nạp chương trình máy tính + job PCPICK:
  máy tính ghi P050 bằng 0x7F, chọn job 0x87, chạy 0x86, chờ robot dừng. Bằng click trên trang thật: 4/4 vật vào khay thẳng hàng.
  Kiểm tra Bài 5 tính cả lần chụp từ máy tính. test/bai5.test.js +3 kiểm thử.
- 2026-12-02 (v27, tối — tiếp tục): bộ lập trình VARIABLE có thêm DOUBLE (D) và REAL (R) — xem được kết quả GETE (0.001 mm) và biến
  máy tính ghi qua Ethernet.
- 2026-12-02 (v26, tối — tiếp tục): High-Speed Ethernet thêm 0x7B/0x7C/0x7D (biến I, D, R) và 0x7F (biến vị trí P: đọc, ghi cả 13 số) —
  máy tính (Bài 4) gửi tọa độ cho job robot, ví dụ camera trên PC ghi P050 rồi robot MOV tới. Console có F.readVar / F.writeVar /
  F.readP / F.writeP. test/ethernet.test.js +6 kiểm thử (gồm robot chạy tới đúng P050 do máy tính gửi).
- 2026-12-02 (v25, tối — tiếp tục): motion MPE720 thêm FOR … TO … BY …; NEXT; (BY âm được, BY = 0 → alarm thay vì lặp vô hạn) và hằng
  số hex H00FF trong biểu thức. test/motion.test.js +3 kiểm thử. Rà độ phủ ladder/motion: còn thiếu MCW, MVT, POS, PLN, SKP (ít dùng
  trong các bài của lab, ghi lại để làm nếu cần).
- 2026-12-02 (v24, tối — tiếp tục): ladder thêm (MUL …) (DIV …) (INC …) (DEC …) (một lần ở cạnh lên; chia 0 → giữ nguyên + SB403) và
  (SET X) như (S X); viết so sánh kiểu [GL100 > 5] / GL100>5 nay được gợi ý dạng đúng {GL100 > 5}. test/ladder.test.js có assert (8).
- 2026-12-02 (v23, tối — tiếp tục): bộ lập trình: dòng đệm trống + INSERT + ENTER chèn "MOVJ P… VJ=25.00" và lưu vị trí hiện tại vào
  P trống kế tiếp (như dạy điểm trên pendant thật); thông báo ghi rõ dòng vừa chèn. INFORM: "MOVJ VJ=25.00" (thiếu P, kiểu job in từ
  robot thật) báo lỗi có hướng dẫn. Báo cáo .md ghi khung USER#1 đã dạy và cấu hình pallet Bài 8. Fuzz thêm thao tác dạy khung /
  đổi pallet. Hướng dẫn Bài 1 nhắc USER COORDINATE và mẹo INSERT + ENTER.
- 2026-12-02 (v22, tối — tiếp tục): dạy khung người dùng USER#1 bằng 3 điểm như YRC thật (Bộ lập trình → ROBOT → USER COORDINATE:
  TEACH ORG / XX / XY, TÍNH KHUNG, MẶC ĐỊNH; báo lỗi khi điểm quá gần / thẳng hàng). SFTON P… UF#(1): độ lệch đọc theo trục USER#1.
  Bài 8 thêm "pallet bị xoay 8°" (bài tập 4): chỉ dạy lại ô 1 thì sai lưới; dạy USER#1 theo mép pallet + SFTON P040 UF#(1) → 6/6 ô,
  sai lệch 0,4 mm (kiểm tra bằng click trên trang thật). Kin.cross/det3. test/bai8.test.js +4 kiểm thử.
- 2026-12-02 (v21, tối — tiếp tục): INFORM thêm IMOV (đi thẳng tương đối theo khung đế, dụng cụ TF hoặc USER#1), SETE / GETE (đọc–ghi
  X/Y/Z/Rx/Ry/Rz của biến P, đơn vị như robot thật) — hay dùng khi xếp pallet và gắp theo camera; có trong INFORM LIST của bộ lập
  trình và trợ giúp tab Job. test/imov.test.js (8 kiểm thử), fuzz thêm các lệnh mới (2 hạt giống × 300 bộ, không lỗi).
- 2026-12-02 (v20, tối — tiếp tục): lần đầu mở trang có dải "Chào bạn!" phía trên các tab (3 bước bắt đầu, nút "Mở Bài thí nghiệm"),
  không chặn thao tác, đóng rồi không hiện lại (localStorage 'motomini-welcome-v1'). Rà các "Bài tập" của Bài 1–6: đều làm được trên
  mô phỏng (đã có test cho bỏ WAIT ở Bài 6, ZRN sai thứ tự ở Bài 3).
- 2026-12-02 (v19, tối — tiếp tục): Bài 7 bài tập 3 làm được thật: nút "Thêm ladder tự giám sát" nối 3 rung watchdog (Examples.bai7Monitor)
  vào ladder đang nạp — Q7 băng tải chạy > 10 s không thấy vật, Q6 đã báo robot có vật + mâm trống mà > 15 s chưa lấy, Q5 robot báo
  đã đặt vật nhưng vật chưa hề rời cảm biến (N:DI_11 → M20). Chạy bình thường không báo nhầm; phát hiện 7/8 lỗi (đứt dây DI_0 thì
  ladder không thể biết — câu hỏi mở cho sinh viên). Bài 8 bài tập 3 trước đây không làm được (khung USER#1 cố định) → thay bằng
  "pallet bị đặt lệch (+12, −8 mm)": job cũ sai cả 6 ô, chỉ dạy lại P011/P012 là đúng 6/6. test/bai7 +11, test/bai8 +3 kiểm thử.
- 2026-12-02 (v18, tối — tiếp tục): Bài 7 lưu phiên chẩn đoán trong trình duyệt — lỡ tải lại trang vẫn giữ lỗi đã gài, các lần đo, các
  lần nộp, kết quả (đã sửa thì không gài lại; đổi cảnh làm gỡ lỗi thì không khôi phục). test/bai7.test.js thêm 3 kiểm thử. Rà soát:
  giao diện điện thoại 390 px ở 4 cảnh × 9 tab không phần tử nào tràn ngang; chế độ tối hiển thị đúng; bấm loạn thêm 2 × 150 thao tác
  trên mã mới nhất — không lỗi trang.
- 2026-12-02 (v17, tối — tiếp tục): Bài 7 thêm lỗi thứ 8 "đứt dây nút START → DI_0" và nhóm điểm đo "Control Panel → MP3300" (tiếp điểm
  nút START, cầu đấu DI_0): nhấn START rồi đo trong 5 s, chế độ MAX cho thấy nút có 24 V còn DI_0 luôn 0 V — luyện cách bắt tín hiệu
  nút nhấn ngắn. Nhiệm vụ Bài 7: bước "vận hành" công nhận lần nhấn START cả khi ladder không nhận được. test/bai7.test.js thêm kiểm thử
  đặc trưng của lỗi mới + đối chứng DI_0 nhận xung ở 7 lỗi còn lại; test/missions.test.js thêm 1 kiểm thử.
- 2026-12-02 (v16, tối — tiếp tục): console JavaScript Bài 4 không còn treo trang khi vòng lặp quên await (vd. `do { r = request(…) }
  while (!r.ok)` — trước đây chiếm luồng chính, nút Dừng vô hiệu, phải đóng tab). js/jsguard.js chèn kiểm tra vào điều kiện vòng lặp;
  quá 3 s không nhường lượt → "Lỗi ở dòng 5: Vòng lặp chạy liên tục hơn 3 giây mà không nhường lượt (thiếu await…)". Khi chương trình
  kết thúc, mọi hẹn giờ còn treo bị hủy (vòng lặp kiểu trên tạo ~300 nghìn hẹn giờ trong 3 s làm lần chạy sau chờ rất lâu).
  test/jsguard.test.js (15 kiểm thử). Kiểm tra trên trang thật: vòng lặp hỏng bị dừng đúng dòng, ví dụ mẫu chạy lại ngay, nút Dừng vẫn
  dừng vòng lặp có await.
- 2026-12-02 (v15, tối — tiếp tục): LỖI NGHIÊM TRỌNG đã sửa — job INFORM có I/O thiếu dấu ")" (gõ dở "WAIT IN#(1", "DOUT OT#(1 ON")
  làm bộ tách token lặp vô hạn (indexOf = −1 đưa con trỏ về đầu dòng) → hết bộ nhớ, TREO cả trang khi bấm Kiểm tra cú pháp / nhập ở dòng
  đệm pendant. Nay báo "Thiếu dấu ) trong IN#(1" đúng dòng. Cũng chặt hơn: SET/ADD… kiểm tra toán hạng thứ hai (trước "SET B000 ((" qua
  biên dịch rồi chạy báo "Chia cho 0"), báo thừa ký tự; MOVJ/MOVL nhắc phần đuôi không hiểu (trước bị bỏ qua lặng lẽ). Phát hiện nhờ phần
  mới của test/fuzz.test.js: đột biến ngẫu nhiên job/ladder/motion mẫu (150 bộ; đã chạy thêm 3 hạt giống × 300 bộ) + 2000 khung UDP
  rác gửi robot — mọi lỗi phải có số dòng, không ném lỗi, không treo. test/inform.test.js thêm 5 kiểm thử có assert.
- 2026-12-02 (v14, tối — tiếp tục theo yêu cầu Holu): báo cáo .md có mục "Bài 7 · Nhật ký chẩn đoán sự cố" (nguyên nhân, từng lần đo với
  kết quả, từng lần nộp đúng/sai, đã sửa/kiểm chứng — đúng bài tập (1) của Bài 7) và "Bài 8 · Kết quả xếp pallet". Bài 8: chọn 1 tầng /
  2 tầng ngay trong mục bài (trước đây bài tập (2) bảo sửa lab.js — sinh viên không làm được); máy cấp phôi, Kiểm tra, HUD, nhiệm vụ đều theo
  số ô. test/fuzz.test.js mới: 150 chuỗi × 60 thao tác ngẫu nhiên (đổi cảnh, đặt lại, E-STOP, HOLD, JOG, FWD/BWD, nút, công tắc, gài/sửa
  lỗi, camera, nhiệm vụ, chạy job mẫu) — không phát hiện lỗi. Chạy thử "bấm loạn" 4 × 150 thao tác trên trang thật: không lỗi trang.
  Sửa nhỏ: thời gian trong báo cáo không còn hiện "60 giây".
- 2026-12-02 (v13, tối — Holu nhắn "tiếp tục công việc"): chế độ nhiệm vụ có thêm Bài 7 (gài lỗi → vận hành → đo ≥ 2 điểm → chẩn
  đoán đúng → sửa + kiểm chứng; nộp sai −5) và Bài 8 (băng tải + máy cấp phôi → job PLAY → 1 ô → 3 ô → 6/6 ô → chu kỳ < 3 s); báo cáo
  .md kèm kết quả kiểm tra của hai bài. Sửa lỗi: "Đặt lại cảnh" đưa đồng hồ mô phỏng về 0 → đồng hồ đo MAX của Bài 7 báo 24 V sai từ
  xung cũ (đúng lúc bài yêu cầu bấm Đặt lại cảnh để kiểm chứng), đồng hồ nhiệm vụ bị lùi và cộng thừa điểm thời gian; nay sim.time chỉ tăng.
  test/missions.test.js 28 kiểm thử (thêm nhiệm vụ Bài 7, Bài 8, đồng hồ không lùi), test/bai7.test.js thêm kiểm thử MAX sau đặt lại.
  Ghi chú quy trình: vòng lặp kiểm tra exit code ở lần v12 in nhầm mã của basename — đã chạy lại đúng, mọi bộ test đều qua.
- 2026-12-02 (v12, lần chạy chiều theo lịch — review nhanh, mọi hạng mục đã xong): 12 bộ test node đều qua; chạy trang thật bằng click
  (desktop 1440×900, điện thoại 390×844, không lỗi trang, không cuộn ngang): Bài 8 đạt 6/6 ô, chu kỳ 1,78 s; Bài 7 gài lỗi → đo 10 điểm
  → nộp sai 1 lần → đúng (81/100) → sửa → kiểm chứng đạt. Sửa: hai nút của Bài 7 ("Gài lỗi ngẫu nhiên" khi đang làm dở, "Xem đáp án")
  dùng confirm() — trong iframe sandbox của artifact hộp thoại có thể bị chặn, confirm() trả false nên nút như bị liệt → nay xác nhận
  hai bước ngay trên nút (đổi chữ + màu vàng, bấm lần nữa trong 4 s); không hỏi lại nếu lỗi đã bị gỡ do đổi cảnh. Bài 8: vật đặt chồng
  lên vật khác không còn bị tính là một lần "vào ô" (làm sai thời gian chu kỳ). test/bai8.test.js thêm 1 kiểm thử (13).
- 2026-12-02 (v11, chiều — Holu yêu cầu làm tiếp + sáng tạo bài thực tế): bóng đổ phẳng (đèn trần, stencil, nút "Bóng", tự tắt khi
  máy chậm). Bài 7 · Chẩn đoán sự cố: 7 lỗi phần cứng gài ngầm vào hệ thống Bài 2, đồng hồ đo 10 điểm có giữ MAX (bắt xung OUT#3),
  nộp chẩn đoán + giải thích + cách sửa ngoài xưởng, chấm điểm, kiểm chứng sau sửa; LED cảm biến nay hiện tín hiệu ra của cảm biến.
  Bài 8 · Xếp pallet 2×3: cảnh mới (máy cấp phôi, tấm pallet đánh số), job mẫu dạy 1 ô + 2 độ lệch dùng SFTON + bộ đếm, HUD số ô và
  chu kỳ, Kiểm tra. test/bai7.test.js (31 kiểm thử: triệu chứng + kết quả đo đặc trưng từng lỗi), test/bai8.test.js (12 kiểm thử).
  Sửa: nút "Đặt lại cảnh" không xóa lỗi đang chẩn đoán; tệp dự án chấp nhận cảnh bai8.
- 2026-12-02 (v10, chiều — Holu yêu cầu mô hình thật hơn): robot MotoMINI và tủ YRC1000micro nay dùng lưới chuyển từ file CAD STEP
  của Yaskawa (Holu tải về). Tự viết bộ đọc STEP + chia lưới (không có FreeCAD/thư viện CAD), lọc mặt khuất của tủ bằng dựng mã mặt
  nhiều hướng. Sửa động học theo CAD: trục L cao 169 mm (trước là 103) → TCP ở home Z = 334. Điểm chờ P010 của robot 2 (Bài 6) dời sang
  (300, −130, 170) vì điểm cũ sát chân đế không còn với tới. Camera "Robot" và "Tủ điều khiển" đặt lại cho thấy trọn robot / kệ thiết bị.
  Nhãn YRC1000micro lên nắp tủ, đèn trạng thái lên mặt đấu nối. test/model.test.js (9 kiểm thử: giải mã, 7 khâu, pháp tuyến, thể tích
  dương, kích thước khớp động học, tệp hỏng). Mọi test cũ giữ nguyên kết quả; Bài 6 bằng click vẫn đạt 3/3.
- 2026-12-02 (v9, review nhanh): 9 bộ test node đều qua; chạy trang thật (desktop 1440×900, điện thoại 390×844) đi qua mọi tab ở mọi
  cảnh không có lỗi; Bài 6 làm bằng click từ "Chuẩn bị cảnh" tới "Kiểm tra kết quả" đạt 3/3 vật, không vi phạm vùng chung, không va chạm.
  Sửa: nhãn trên cảnh 3D không còn chồng lên nhau (Bài 6: "Robot 2" bị "Vùng giao thoa" che) hay nằm dưới HUD / dải nhiệm vụ (điện thoại):
  nhãn vướng được dịch lên/xuống một bậc, hết chỗ thì tạm ẩn; nhãn sát mép được kẹp vào trong khung, vật nằm ngoài khung nhìn thì ẩn nhãn.
- 2026-12-01 (v8, lần chạy chiều — review nhanh): mọi test node + chạy trang thật (desktop 1440×900, điện thoại 390×844) đều qua,
  Bài 5 chạy bằng click từ đầu tới "Kiểm tra" đạt 4/4. Sửa: đổi cảnh / "Xáo vật mới" / bắt đầu nhiệm vụ khi job đang chạy trước đây để
  job chạy tiếp trên bàn đã sắp lại (vật đang hút biến mất nhưng OUT#1 vẫn ON, xung OUT#14 đang dở có thể làm job kẹt ở WAIT IN#14) →
  nay Sim.setScene dừng job + chuyển động của từng robot (ghi nhật ký), tắt nam châm nếu đang hút vật, kết thúc các xung PULSE đang dở.
  Điện thoại: tên trang không còn bị cắt giữa chữ (ẩn chữ "Cảnh", ô chọn cảnh hẹp lại, có dấu … khi quá hẹp; ô chọn có aria-label).
  test/bai5.test.js thêm 5 kiểm thử đổi cảnh khi đang chạy (30 kiểm thử).
- 2026-12-01 (v7, chạy thêm theo yêu cầu Holu): mục 7 — review, hiệu năng di động, bàn phím.
  Hiệu năng: không vẽ 3D khi khung cảnh bị cuộn khuất (IntersectionObserver); độ phân giải 3D tự giảm khi khung hình > 40 ms
  (R.scale 1 → 0.5, có chặn dao động; giả lập điện thoại chậm 4×: 100 → 33 ms/khung); nhãn 3D dời bằng transform thay vì dựng lại HTML
  mỗi khung; HUD, bit DI/DO, bảng Bài 6, sơ đồ ladder chỉ ghi lại HTML khi nội dung đổi.
  Bàn phím: thanh tab theo mẫu tablist (role/aria-selected, ← → Home End); bộ lập trình không còn ghi lại menu mỗi 0,1 s (trước đây làm
  mất ô đang chọn bằng Tab) và giữ focus khi màn hình đổi; giữ Space/Enter trên nút JOG, FWD/BWD, TEST START, HIGH SPEED, ENABLE,
  nút Control Panel, JOG trục A1/B1/C1 = giữ nút; Space chỉ bấm nút khi nút được chọn bằng bàn phím, còn lại vẫn là Enable Switch;
  Esc trong hộp thoại không bật E-STOP; danh sách gói tin giữ yên khi đang chọn bằng bàn phím. Nhãn cho mọi ô nhập / trình soạn thảo
  (kiểm tra tự động: không còn điều khiển nào thiếu tên). Hộp "Phím tắt" thêm cách dùng Tab / mũi tên / Space trên nút.
- 2026-12-01 (v6, chạy thêm 1 giờ theo yêu cầu Holu): mục 6 trải nghiệm. Chế độ nhiệm vụ cho cả 7 bài: tự đánh dấu từng bước, gợi ý
  (−3), đồng hồ so với thời gian chuẩn, đếm lỗi, điểm /100, dải hướng dẫn bước hiện tại trên cảnh 3D, lịch sử điểm. Xuất báo cáo
  Markdown (tên sinh viên, kết quả nhiệm vụ, kiểm tra bài đang mở, job INFORM từng robot, bảng điểm P, ladder, motion, thanh ghi,
  Ethernet, hiệu chuẩn camera, lỗi gần nhất). Lưu / nạp tệp dự án .json (kiểm tra định dạng, báo lỗi rõ). Lab.Sim đếm alarmCount.
  test/missions.test.js (16 kiểm thử: chấm điểm Bài 5 và Bài 6 với job mẫu, trừ điểm, báo cáo, tệp dự án).
- 2026-12-01 (v5): Bài 5 — kết hợp vision và robot. js/vision.js (camera pinhole, dựng ảnh có nhiễu + vignette + robot che khuất,
  tách vật theo độ bão hòa, vùng liên thông, tâm + góc bằng moment bậc 4, phân loại màu, hiệu chuẩn affine + RMS), cảnh "Bài 5 · camera"
  (vật ngẫu nhiên, camera treo, khung nhìn vẽ trong 3D, khay đích 4 ô), tab Camera (js/camui.js), dây OUT#14/IN#14 + B050/B051/P050,
  HUD camera, pendant hiện IN/OUT#14, bài thí nghiệm "Bài 5" có ví dụ mẫu (SFTON dịch ô khay) + Kiểm tra + bài tập.
  index.html bỏ lớp vỏ HTML lồng nhau. test/bai5.test.js (25 kiểm thử; ví dụ mẫu đạt 30/30 bộ vật ngẫu nhiên).
- 2026-12-01 (v4, chạy thêm theo yêu cầu Holu): Bài 6 — hai robot dùng chung vùng làm việc. Lab.Sim tách trạng thái từng robot
  (accessor + withRobot/selectRobot), khung đặt gốc robot 2, IK nhiều điểm xuất phát (tránh kỳ dị cổ tay ở home), dây interlock
  OUT/IN#9–12, OUT/IN#16 vùng giao thoa, IN#13 cảm biến trạm đệm, hộp giao thoa cấu hình được + khóa cứng, va chạm capsule giữa
  hai robot → ALARM cả hai, Ethernet robot 2 ở .12. Giao diện: cảnh "Bài 6 · hai robot", nút chọn Robot 1/2 trên tab Bộ lập trình
  (pendant, tab Job, phím tắt theo robot đang chọn), HUD hiện robot còn lại + vùng chung + khoảng hở, khung "Hai robot · khóa liên
  động" ở tab Control Panel (bit IN/OUT, hộp, khóa cứng, thống kê), 3D: robot 2, trạm đệm, khu xếp hàng, hộp đổi màu xanh/vàng/đỏ,
  pendant hiện IN/OUT#9–16. Bài thí nghiệm "Bài 6" có ví dụ mẫu + Kiểm tra + bài tập. test/bai6.test.js (25 kiểm thử).
  Sửa: thuộc tính hidden luôn thắng display của CSS.
- 2026-11-30 (v3): Bài 2 YC 2 (Ethernet) + Bài 4 (máy tính). js/yerc.js (khung YERC, server robot, mã lỗi), tab "Ethernet" (js/netui.js):
  sơ đồ mạng + bảng kết nối 218IFD (Cir-No → IP:cổng), ứng dụng máy tính kiểu Qt (Connect, Go home, Tool On, Servo On, Get Position,
  Robot Status, Link Abs/Line Abs/Line Inc, Incremental Position, Get Joint + Calculate Forward Kinematic có so sánh sai lệch),
  console JavaScript (request/udp.send/recv/F.*/fk…, nút Dừng, báo dòng lỗi), soạn khung → MW + sinh dòng ladder, giám sát gói tin
  (bảng từng trường + hex). Ladder: lệnh MSG-SNDE, hằng hex, chuẩn hóa MW00100 → MW100. Robot: chế độ REMOTE thật sự (servo/job từ
  ngoài), HOLD bằng lệnh, chip HUD "ETH ⇄" / "HOLD (lệnh)". Bài thí nghiệm mới "Bài 2 · YC 2" và "Bài 4" có ví dụ mẫu + Kiểm tra.
  Sửa: nút nhấn Control Panel giữ tối thiểu 60 ms để ladder không bỏ sót cú chạm rất nhanh. test/ethernet.test.js (53 kiểm thử).
- 2026-11-29 (v2): Bài 3 đầy đủ — tab Motion (soạn/biên dịch/nạp, chạy–tạm dừng–dừng–reset, tô dòng đang chạy, bảng thanh ghi GL
  với nút "← vị trí trục"), trình thông dịch Motion (js/motion.js), về zero cách 19 (C1 bắt buộc trước B1), giới hạn mềm, công tắc OT,
  alarm trục + chương trình, MSEE từ ladder, va chạm của nam châm trục C, cảnh "Bài 3" (trục lệch, chưa về zero), HUD hiện vị trí
  A1/B1/C1 và trạng thái chương trình; ví dụ mẫu YC 1.2/1.3/2.3 tạo hệ luân chuyển kín (robot → mâm xoay → trục C → băng tải).
  Sửa: lề số dòng không còn giữ dấu "đang chạy" cũ (cả tab Job INFORM); thanh tab xuống dòng trên màn hình rộng.
- 2026-11-29: Holu chọn thêm Bài 6 (hai robot + interlock), xếp trước Bài 5; hạn chót 04/12/2026.
- 2026-11-29 (v1): Bài 1 đầy đủ (jog 4 hệ tọa độ, 4 mức tốc độ, servo/enable 3 vị trí, E-STOP, dạy điểm P, INFORM, TEST/PLAY,
  FWD/BWD, IN/OUT, va chạm); Bài 2 phần I/O (ladder text + sơ đồ thang SVG, băng tải, cảm biến, mâm xoay); phòng lab 3D.
