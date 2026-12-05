// examples.js — Ví dụ mẫu bám theo tài liệu thí nghiệm (sinh viên có thể nạp để đối chiếu)
const Examples = (() => {
  const G = (typeof Lab !== 'undefined' ? Lab : require('./lab.js')).GEO;
  const c = G.palette.cells, t = G.palette.top, H = 20, DOWN = [180, 0, 0];
  const at = (xy, z) => [xy[0], xy[1], z, ...DOWN];
  const cv = G.conveyor, ro = G.rotary;

  // Bài 1 — Hình 13: P0 home, P1..P6 gắp A1..A3, P7..P10 xếp chồng ở B, P11..P14 ở C
  const bai1Points = {
    1: at(c.A1, t + H + 50), 2: at(c.A1, t + H), 3: at(c.A2, t + H + 50), 4: at(c.A2, t + H), 5: at(c.A3, t + H + 50), 6: at(c.A3, t + H),
    7: at(c.B, t + 3 * H + 50), 8: at(c.B, t + H), 9: at(c.B, t + 2 * H), 10: at(c.B, t + 3 * H),
    11: at(c.C, t + 3 * H + 50), 12: at(c.C, t + H), 13: at(c.C, t + 2 * H), 14: at(c.C, t + 3 * H),
  };
  const pick = (name, up, dn) => `NOP\nMOVJ P${up} VJ=15.00\nMOVL P${dn} V=40.0\nDOUT OT#(1) ON\nTIMER T=0.20\nMOVL P${up} V=60.0\nEND`;
  const place = (up, dn) => `NOP\nMOVJ P${up} VJ=15.00\nMOVL P${dn} V=40.0\nDOUT OT#(1) OFF\nTIMER T=0.20\nMOVL P${up} V=60.0\nEND`;
  const bai1Jobs = {
    MAIN: `' Bai 1 - Yeu cau 2.1: gap A1, A2, A3 xep chong o B
NOP
MOVJ P000 VJ=20.00
CALL JOB:PICK-A1
CALL JOB:PLACE-B1
CALL JOB:PICK-A2
CALL JOB:PLACE-B2
CALL JOB:PICK-A3
CALL JOB:PLACE-B3
MOVJ P000 VJ=20.00
END`,
    'PICK-A1': pick('A1', '001', '002'), 'PICK-A2': pick('A2', '003', '004'), 'PICK-A3': pick('A3', '005', '006'),
    'PLACE-B1': place('007', '008'), 'PLACE-B2': place('007', '009'), 'PLACE-B3': place('007', '010'),
    'PLACE-C1': place('011', '012'), 'PLACE-C2': place('011', '013'), 'PLACE-C3': place('011', '014'),
    IO: `' Bai 1 - Yeu cau 2.2b: bat I4/I5/I6 -> gap A1/A2/A3; I7 chon dich B (OFF) hay C (ON)
' Dem so vat da tha o B (B010) va o C (B011) de chon do cao xep chong
NOP
SET B010 0
SET B011 0
MOVJ P000 VJ=20.00
*CHO
WAIT IN#(5)=ON T=0.1
IF ( IN#(5)=ON ) THEN
  CALL JOB:PICK-A1
ELSEIF ( IN#(6)=ON ) THEN
  CALL JOB:PICK-A2
ELSEIF ( IN#(7)=ON ) THEN
  CALL JOB:PICK-A3
ELSE
  JUMP *CHO
ENDIF
IF ( IN#(8)=OFF ) THEN
  INC B010
  CALL JOB:PLACE-B1 IF B010=1
  CALL JOB:PLACE-B2 IF B010=2
  CALL JOB:PLACE-B3 IF B010=3
  PULSE OT#(5) T=1.000
ELSE
  INC B011
  CALL JOB:PLACE-C1 IF B011=1
  CALL JOB:PLACE-C2 IF B011=2
  CALL JOB:PLACE-C3 IF B011=3
  PULSE OT#(6) T=1.000
ENDIF
' cho nguoi dung gat cong tac ve OFF
WAIT IN#(5)=OFF
WAIT IN#(6)=OFF
WAIT IN#(7)=OFF
JUMP *CHO IF B010<3
END`,
  };

  // Bài 2 — Yêu cầu 1.2: gắp trên băng tải đặt lên mâm xoay
  const pickY = cv.sensorY + 2, slot = [ro.cx, ro.cy - ro.slotR];
  const bai2Points = {
    1: [cv.x, pickY, cv.top + H + 40, ...DOWN], 2: [cv.x, pickY, cv.top + H, ...DOWN],
    3: [130, 60, 170, ...DOWN],
    4: [slot[0], slot[1], ro.top + H + 40, ...DOWN], 5: [slot[0], slot[1], ro.top + H, ...DOWN],
  };
  const bai2Jobs = {
    MAIN: `' Bai 2 - Yeu cau 1.2: bang tai -> mam xoay
NOP
MOVJ P000 VJ=20.00
*LOOP
WAIT IN#(1)=ON
WAIT IN#(2)=OFF
MOVJ P001 VJ=20.00
MOVL P002 V=50.0
DOUT OT#(1) ON
TIMER T=0.20
MOVL P001 V=80.0
MOVJ P003 VJ=25.00
MOVJ P004 VJ=20.00
MOVL P005 V=50.0
DOUT OT#(1) OFF
TIMER T=0.20
MOVL P004 V=80.0
MOVJ P003 VJ=25.00
PULSE OT#(3) T=0.100
MOVJ P000 VJ=20.00
JUMP *LOOP
END`,
  };
  const bai2Ladder = `// Bai 2 - Yeu cau 1.1 (ladder dang text, xem huong dan o tab Ladder)
// START/STOP giu trang thai bang tai (M0 = "dang chay")
[DI_0 | M0] /DI_1 -> (M0)
// Bang tai chay khi M0 va chua co vat chan cam bien
M0 /DI_11 -> (DO_0)
// Bao robot co vat o vi tri gap
M0 DI_11 -> (DO_1)
// Robot bao da tha vat (OT#3 -> DI_12): bao mam xoay co vat
P:DI_12 -> (S DO_2) (S DO_24)
// Nguoi dung lay vat ra va bat I0 tren I/O box
DI_24 -> (R DO_2) (R DO_24)`;
  // Bài 3 — YC 1.3 + YC 2.3: robot đặt vật lên mâm xoay, trục C (thanh trượt B/C) lấy vật đưa về đầu băng tải → hệ luân chuyển kín
  const bai3Ladder = `// Bai 3 - YC 1.3 + YC 2.3: robot + bang tai + mam xoay A1 + truc B1/C1 (he luan chuyen kin)
// --- Servo ON (DI_2): moi lan nhan doi trang thai servo ca 3 truc; den Q0..Q2 Control Panel (DO_16..18)
P:DI_2 /M1 -> (S M2)
P:DI_2 M1 -> (R M2)
M2 -> (M1) (A1.SERVO) (B1.SERVO) (C1.SERVO)
A1.RUNNING -> (DO_16)
B1.RUNNING -> (DO_17)
C1.RUNNING -> (DO_18)
// --- START/STOP bang tai nhu Bai 2
[DI_0 | M0] /DI_1 -> (M0)
M0 /DI_11 -> (DO_0)
M0 DI_11 -> (DO_1)
// Robot tha vat (OUT#3 -> DI_12): chot DO_2 = "mam xoay dang ban"; MPM002 xoa DO_2 sau khi xoay xong
P:DI_12 -> (S DO_2)
// --- I/O Box: I0 (DI_24) goi MPM001 ve zero; Q0..Q2 (DO_24..26) bao tung truc da ve zero
DI_24 -> (MSEE 1)
A1.ZRNOK -> (DO_24)
B1.ZRNOK -> (DO_25)
C1.ZRNOK -> (DO_26)
// I1 (DI_25) chay/dung MPM002, I2 (DI_26) tam dung/tiep tuc
DI_25 -> (MSEE 2)
DI_26 -> (MPM002.PAUSE)
// Reset alarm: I7 (DI_31) hoac nut ROBOT ON (DI_3) - canh len
[DI_31 | DI_3] -> (MPM001.ARST) (MPM002.ARST)
// --- Co alarm: Q3 Control Panel (DO_19) nhap nhay
[MPM001.ALM | MPM002.ALM | A1.ALARM | B1.ALARM | C1.ALARM] -> (M3)
M3 /T1 -> (TON T0 250)
T0 -> (TON T1 250)
M3 /T0 -> (DO_19)`;
  const bai3Motion = {
    1: `"MPM001 - Bai 3 YC 2.3: ve zero cac truc (cach 19 - chi dung tin hieu INPUT)
"Bat buoc C1 ve truoc B1 de truc C khong quet vao mam xoay / bang tai
ZRN [C1]0;
ZRN [B1]0 [A1]0;
END;`,
    2: `"MPM002 - Bai 3 YC 2.3: lay vat tren mam xoay dua ve dau bang tai
"Don vi tham chieu 0.1 mm / 0.1 do: MOV [A1]900 = xoay 90 do
VAR;
  C_TREN : GL100;   "C1 o tren cao
  C_MAM  : GL102;   "C1 ha toi mat vat tren mam xoay
  C_BANG : GL104;   "C1 ha toi khi vat cham bang tai
  B_MAM  : GL200;   "B1 tren o lay vat cua mam xoay
  B_BANG : GL202;   "B1 tren bang tai
END_VAR;
ABS;
MOV [C1]C_TREN;
MOV [B1]B_MAM;
WHILE SB1==1;
  "Cho DI-12 (robot da dat vat). Dung bit chot DO_2 de khong lo xung OUT#3 chi dai 100 ms
  IOW DO_2==1;
  INC;
  MOV [A1]900;           "xoay 90 do: vat vua dat chay toi duoi truc C
  ABS;
  DO_2 = 0;              "bao robot: mam xoay san sang nhan vat tiep theo
  MOV [C1]C_MAM;
  DO_5 = 1;              "bat nam cham MAG2
  TIM T30;               "cho 0.3 s
  MOV [C1]C_TREN;
  MOV [B1]B_BANG;
  MVS [C1]C_BANG F6000;  "ha cham 10 mm/s (F = don vi tham chieu/phut)
  DO_5 = 0;
  TIM T30;
  MOV [C1]C_TREN;
  MOV [B1]B_MAM;
WEND;
END;`,
    3: `"MPM003 - Bai 3 YC 1.2: moi lan DI-12 bat, mam xoay quay 90 do
INC;
WHILE SB1==1;
  IOW DI_12==1;
  MOV [A1]900;
  IOW DI_12==0;          "cho xung OUT#3 tat roi moi doi lan tiep
WEND;
END;`,
  };
  // vị trí đo được bằng JOG (đơn vị 0.1 mm): C1 0 → nam châm cao 118 mm; mặt vật trên mâm 60 mm; vật chạm băng tải khi nam châm ở 75 mm
  const bai3Regs = { GL100: 0, GL102: -580, GL104: -430, GL200: -100, GL202: -1450 };
  // Bài 2 — YC 2.1: robot ở REMOTE, MP3300 gửi khung High-Speed Ethernet bằng MSG-SNDE
  // Khung 36 byte = 18 word (MW, little-endian): header 32 byte + 4 byte dữ liệu
  const hdr = (base, cmd, inst) => `SB1 -> (MOV MW${base} H4559) (MOV MW${base + 1} H4352)   // "YERC"
-> (MOV MW${base + 2} H0020) (MOV MW${base + 3} H0004)   // header size 32, data size 4
-> (MOV MW${base + 4} H0103) (MOV MW${base + 5} H0000)   // reserve1 3, processing division 1, ACK 0, request ID 0
-> (MOV MW${base + 6} 0) (MOV MW${base + 7} 0)           // block no 0
-> (MOV MW${base + 8} H3939) (MOV MW${base + 9} H3939) (MOV MW${base + 10} H3939) (MOV MW${base + 11} H3939)   // reserve2 "99999999"
-> (MOV MW${base + 12} H${cmd}) (MOV MW${base + 13} H000${inst})   // command no, instance
-> (MOV MW${base + 14} H1001) (MOV MW${base + 15} 0)     // attribute 1, service 0x10 (Set_Attribute_Single), padding
-> (MOV MW${base + 17} 0)                                // word cao của dữ liệu 32 bit`;
  const bai2EthLadder = `// Bai 2 - YC 2.1: dieu khien robot qua Ethernet (Mode Switch cua robot o REMOTE)
// Ket noi Cir-No 1 = robot 192.168.1.11 cong 10040, UDP, BIN (xem tab Ethernet)
// --- Khung Servo ON/OFF tai MW100..MW117: command 0x83, instance 2
${hdr(100, '0083', 2)}
// --- Khung chay job tai MW200..MW217: command 0x86, instance 1, du lieu = 1
${hdr(200, '0086', 1)}
SB1 -> (MOV MW216 1)
// --- ROBOT ON (DI_3): lan 1 bat servo, lan 2 tat servo (M11 = servo mong muon)
P:DI_3 /M11 -> (S M12)
P:DI_3 M11 -> (R M12)
M12 -> (M11)
M12 -> (MOV MW116 1)
/M12 -> (MOV MW116 2)
DI_3 -> (MSG-SNDE 16 2 1 1 MW100 18)
// --- I7 tren I/O Box (DI_31): chay job dang chon tren robot
DI_31 -> (MSG-SNDE 16 2 1 2 MW200 18)
// --- Den bao: Q0 I/O Box = servo dang bat theo lenh, Q7 = loi gui khung
M11 -> (DO_24)
[MSG1.ERR | MSG2.ERR] -> (DO_31)
// --- Bang tai nhu YC 1.1 de job MAIN co vat de gap
[DI_0 | M0] /DI_1 -> (M0)
M0 /DI_11 -> (DO_0)
M0 DI_11 -> (DO_1)
P:DI_12 -> (S DO_2)
DI_25 -> (R DO_2)`;

  // Bài 7 — bài tập 3: ladder tự giám sát (thêm vào sau ladder Bài 2). Ngoài xưởng gọi là "watchdog": một tín hiệu lẽ ra phải đổi
  // trong một khoảng thời gian mà không đổi → báo động, kỹ thuật viên biết ngay chỗ cần đo thay vì dò cả dây chuyền.
  const bai7Monitor = `// --- Bai 7 - bai tap 3: tu giam sat (watchdog) ---
// Q7 I/O Box (DO_31): bang tai chay (DO_0) qua 10 s ma cam bien DI_11 khong thay vat
//   -> het phoi, hong cam bien / dut day DI_11, bien tan loi
DO_0 /DI_11 -> (TON T10 10000)
T10 -> (S DO_31)
// Q6 (DO_30): da bao robot co vat (DO_1), mam xoay dang trong (DO_2 tat) ma qua 15 s robot chua lay vat
//   -> robot khong nhan duoc IN#1 (dut day, robot khong o PLAY, chua START)
DO_1 /DO_2 -> (TON T11 15000)
T11 -> (S DO_30)
// Q5 (DO_29): robot bao da dat vat (canh len DI_12) ma tu luc bao co vat, cam bien chua lan nao tat
//   (vat chua he duoc nhac len) -> nam cham khong hut duoc vat, hoac cam bien bao co vat sai
// M20 = "vat o cam bien da duoc lay di": canh xuong DI_11 dat M20, moi lan robot bao dat vat thi kiem tra roi xoa
N:DI_11 -> (S M20)
P:DI_12 /M20 -> (S DO_29)
P:DI_12 -> (R M20)
// I7 tren I/O Box (DI_31): xoa bao dong sau khi da sua
DI_31 -> (R DO_31) (R DO_30) (R DO_29)`;
  // Bài 4 — chương trình mẫu cho console (JavaScript thay cho C++/Qt)
  const bai4Code = `// Bài 4 – ví dụ: đọc trạng thái, bật servo, đi thẳng tới một điểm rồi đọc lại vị trí
// Robot phải ở REMOTE. Xem danh sách hàm ở mục "Thư viện" bên dưới.
const IP = '192.168.1.11';

let r = await request(IP, F.status());               // 0x72, instance 1, attribute 0, service 0x01
let [d1, d2] = readI32(r.data);
print('Trạng thái:', statusText(d1, d2));

r = await request(IP, F.servo(true));                // 0x83, instance 2, dữ liệu 1 = ON
print('Servo ON →', r.text);
if (!r.ok) throw new Error('robot từ chối — ' + r.text + ' (cần REMOTE, không E-STOP, không alarm)');

// MOVL tuyệt đối (0x8A instance 2) tới X=200 Y=0 Z=150 mm, Rx=180°, tốc độ 500 × 0.1 mm/s = 50 mm/s
r = await request(IP, F.moveXYZ(2, { xyz: [200, 0, 150, 180, 0, 0], speed: 500 }));
print('MOVL →', r.text);

// chờ robot dừng: bit 3 của data 1 = "đang chạy"
do { await sleep(200); r = await request(IP, F.status()); } while (readI32(r.data)[0] & 8);

r = await request(IP, F.posXYZ());                   // 0x75 instance 101: X Y Z (µm), Rx Ry Rz (0.0001°)
print('Vị trí:', decodePos(r.data).xyz.map(v => v.toFixed(2)).join(', '));

r = await request(IP, F.posPulse());                 // 0x75 instance 1: xung từng khớp
const q = pulseToDeg(decodePos(r.data).pulse);
print('Khớp (°):', q.map(v => v.toFixed(2)).join(', '));
print('FK tự tính:', fk(q).map(v => v.toFixed(2)).join(', '));
print('Khung gửi đi cuối cùng:', hex(lastFrame()));`;
  // Bài 6 — hai robot dùng chung trạm đệm. Điểm ghi theo tọa độ thế giới rồi đổi sang tọa độ của từng robot.
  const KN = typeof Kin !== 'undefined' ? Kin : require('./kin.js');
  const B6 = (typeof Lab !== 'undefined' ? Lab : require('./lab.js')).B6;
  const toR2 = w => { const Rb = KN.rz(B6.r2.yaw * KN.RAD), Rt = KN.tr(Rb), T = KN.xyzToPose(w); return KN.poseToXYZ({ p: KN.mv(Rt, KN.sub(T.p, B6.r2.p)), R: KN.mul(Rt, T.R) }).map(v => Math.round(v * 1000) / 1000); };
  const bf = B6.buffer, ot = B6.out, pt = G.palette.top;
  const bai6Points1 = {
    1: [cv.x, pickY, cv.top + H + 40, ...DOWN], 2: [cv.x, pickY, cv.top + H, ...DOWN],
    3: [bf[0], bf[1], pt + H + 80, ...DOWN], 4: [bf[0], bf[1], pt + H, ...DOWN],
  };
  const bai6Points2 = Object.fromEntries(Object.entries({
    10: [300, -130, 170, ...DOWN], 11: [bf[0], bf[1], pt + H + 80, ...DOWN], 12: [bf[0], bf[1], pt + H, ...DOWN],
    13: [ot[0], ot[1], 3 * H + 60, ...DOWN], 14: [ot[0], ot[1], H, ...DOWN], 15: [ot[0], ot[1], 2 * H, ...DOWN], 16: [ot[0], ot[1], 3 * H, ...DOWN],
  }).map(([k, w]) => [k, toR2(w)]));
  const bai6Jobs1 = {
    MAIN: `' Bai 6 - ROBOT 1: bang tai -> tram dem (vung chung)
' Day noi: OUT#9 R1 -> IN#9 R2 va OUT#9 R2 -> IN#9 R1 = "dang xin / dang o vung chung"
' IN#13 = cam bien tram dem (co vat), IN#1 = vat da toi cam bien bang tai
NOP
MOVJ P000 VJ=25.00
*LOOP
WAIT IN#(1)=ON
MOVJ P001 VJ=30.00
MOVL P002 V=80.0
DOUT OT#(1) ON
TIMER T=0.20
MOVL P001 V=120.0
WAIT IN#(13)=OFF
' --- xin vao vung chung: R1 duoc uu tien
DOUT OT#(9) ON
WAIT IN#(9)=OFF
MOVJ P003 VJ=30.00
MOVL P004 V=80.0
DOUT OT#(1) OFF
TIMER T=0.20
MOVL P003 V=120.0
MOVJ P001 VJ=30.00
' --- da ra khoi vung chung
DOUT OT#(9) OFF
JUMP *LOOP
END`,
  };
  const bai6Jobs2 = {
    MAIN: `' Bai 6 - ROBOT 2: tram dem -> khu xep hang (3 vat xep chong)
NOP
SET B000 0
MOVJ P010 VJ=25.00
*LOOP
WAIT IN#(13)=ON
' --- xin vao vung chung: R2 nhuong neu R1 cung xin
*XIN
WAIT IN#(9)=OFF
DOUT OT#(9) ON
IF ( IN#(9)=ON ) THEN
  DOUT OT#(9) OFF
  JUMP *XIN
ENDIF
MOVJ P011 VJ=30.00
MOVL P012 V=80.0
DOUT OT#(1) ON
TIMER T=0.20
MOVL P011 V=120.0
MOVJ P010 VJ=30.00
' --- da ra khoi vung chung
DOUT OT#(9) OFF
INC B000
MOVJ P013 VJ=30.00
IF ( B000=1 ) THEN
  MOVL P014 V=60.0
ELSEIF ( B000=2 ) THEN
  MOVL P015 V=60.0
ELSE
  MOVL P016 V=60.0
ENDIF
DOUT OT#(1) OFF
TIMER T=0.20
MOVL P013 V=120.0
MOVJ P010 VJ=30.00
JUMP *LOOP IF B000<3
END`,
  };
  const bai6Ladder = `// Bai 6 - bang tai cap vat cho robot 1 (nhu Bai 2 YC 1.1)
[DI_0 | M0] /DI_1 -> (M0)
M0 /DI_11 -> (DO_0)
M0 DI_11 -> (DO_1)`;
  // Bài 5 — camera + robot: gắp vật theo kết quả camera (P050 có góc Rz), đặt thẳng hàng vào khay 4 ô
  const B5 = (typeof Lab !== 'undefined' ? Lab : require('./lab.js')).B5, tr0 = B5.tray[0];
  const bai5Points = { 11: [tr0[0], tr0[1], H + 60, ...DOWN], 12: [tr0[0], tr0[1], H, ...DOWN] };
  // điểm "độ lệch" (không phải tư thế robot): ghi thẳng giá trị, không giải IK
  const bai5Offsets = { 9: [0, 0, 50, 0, 0, 0], 38: [0, 0, 0, 0, 0, 0], 39: [0, B5.tray[1][1] - tr0[1], 0, 0, 0, 0] };
  const bai5Jobs = {
    MAIN: `' Bai 5 - YC 3: gap vat theo ket qua camera, dat thang hang vao khay
' Day noi: OUT#14 -> kich chup camera (canh len) · IN#14 <- camera xu ly xong
' Camera ghi: B050 = so vat tim thay, P050 = X Y Z Rx Ry Rz cua vat 1 (Rz = goc nghieng), B051 = mau
' P009 = (0,0,50) do cao tiep can · P011/P012 = o 1 cua khay (tren / dat) · P039 = buoc giua hai o · P038 = 0
NOP
SET P040 P038
MOVJ P000 VJ=25.00
*CHUP
' chi chup khi robot nam ngoai khung hinh
PULSE OT#(14) T=0.10
WAIT IN#(14)=ON
JUMP *HET IF B050=0
SET P051 P050
ADD P051 P009
MOVJ P051 VJ=30.00
MOVL P050 V=60.0
DOUT OT#(1) ON
TIMER T=0.20
MOVL P051 V=100.0
' dat vao o tiep theo voi Rz = 0 -> vat nam thang hang
SFTON P040
MOVJ P011 VJ=30.00
MOVL P012 V=60.0
DOUT OT#(1) OFF
TIMER T=0.20
MOVL P011 V=100.0
SFTOF
ADD P040 P039
JUMP *CHUP
*HET
MOVJ P000 VJ=25.00
END`,
  };
  // Bài 5 · phương án "camera thường + OpenCV trên máy tính": máy tính chụp, tính tọa độ, ghi P050 qua Ethernet (0x7F) rồi cho robot chạy job PCPICK
  const bai5PcJob = `' Bai 5 - camera tren may tinh: may tinh ghi P050 (vi tri + goc vat) roi chay job nay qua Ethernet
' P009 = (0,0,50) do cao tiep can · P011/P012 = o 1 cua khay · P039 = buoc giua hai o · P040 = do lech o hien tai (may tinh dat ve 0)
NOP
SET P051 P050
ADD P051 P009
MOVJ P051 VJ=30.00
MOVL P050 V=60.0
DOUT OT#(1) ON
TIMER T=0.20
MOVL P051 V=100.0
SFTON P040
MOVJ P011 VJ=30.00
MOVL P012 V=60.0
DOUT OT#(1) OFF
TIMER T=0.20
MOVL P011 V=100.0
SFTOF
ADD P040 P039
MOVJ P000 VJ=25.00
END`;
  const bai5PcCode = `// Bài 5 · camera trên máy tính (thay cho camera thông minh): máy tính chụp ảnh, tìm vật, gửi tọa độ cho robot
// Chuẩn bị: cảnh Bài 5, hiệu chuẩn camera (tab Camera), robot ở REMOTE. Nút "Ví dụ camera" đã nạp job PCPICK + điểm khay.
const IP = '192.168.1.11';
let r = await request(IP, F.writeP(40, [0, 0, 0, 0, 0, 0]));   // P040 = 0: bắt đầu từ ô 1 của khay
if (!r.ok) throw new Error('Ghi P040 lỗi: ' + r.text + ' (robot phải ở REMOTE)');
r = await request(IP, F.servo(true)); print('Servo ON →', r.text);
for (let k = 1; k <= 4; k++) {
  const objs = await camera();               // chụp + xử lý ảnh trên máy tính
  if (!objs.length) { print('Không còn vật trong khung hình'); break; }
  const o = objs[0];
  if (o.x == null) throw new Error('Camera chưa hiệu chuẩn — làm YC 2 ở tab Camera trước');
  print(\`Vật \${k}: \${o.colorName} · X \${o.x.toFixed(1)} Y \${o.y.toFixed(1)} mm · Rz \${o.rz.toFixed(1)}°\`);
  r = await request(IP, F.writeP(50, [o.x, o.y, o.z, 180, 0, o.rz]));   // 0x7F: ghi biến vị trí P050
  r = await request(IP, F.selectJob('PCPICK'));                        // 0x87
  r = await request(IP, F.start());                                    // 0x86
  if (!r.ok) throw new Error('Không chạy được job: ' + r.text);
  do { await sleep(200); r = await request(IP, F.status()); } while (readI32(r.data)[0] & 8);   // chờ robot dừng
}
print('Xong — xem tab Bài thí nghiệm → Bài 5 → Kiểm tra kết quả');`;
  // Bài 8 — xếp pallet 2×3 từ băng tải: dạy 1 ô (P011/P012) + 2 độ lệch (P039 sang cột, P037 xuống hàng), dùng SFTON
  const B8 = (typeof Lab !== 'undefined' ? Lab : require('./lab.js')).B8, c1 = B8.cells[0];
  // vật dừng khi chạm tia cảm biến: tâm vật ở y ≈ sensorY + 8 → gắp đúng tâm để đặt vào ô không bị lệch
  const y8 = cv.sensorY + 8;
  const bai8Points = { 1: [cv.x, y8, cv.top + H + 40, ...DOWN], 2: [cv.x, y8, cv.top + H, ...DOWN], 11: [c1[0], c1[1], pt + H + 30, ...DOWN], 12: [c1[0], c1[1], pt + H, ...DOWN] };
  const bai8Offsets = { 37: [-2 * (B8.cells[1][0] - c1[0]), B8.cells[3][1] - c1[1], 0, 0, 0, 0], 38: [0, 0, 0, 0, 0, 0], 39: [B8.cells[1][0] - c1[0], 0, 0, 0, 0, 0] };
  const bai8Jobs = {
    MAIN: `' Bai 8 - xep pallet 2x3 tu bang tai (may cap phoi cap du 6 vat)
' P011/P012 = o dau tien (tren / dat) · P039 = buoc sang cot (+40 mm X) · P037 = xuong hang moi (-80 X, +50 Y) · P038 = 0
' B020 = so vat da xep, B021 = cot hien tai (0..2), P040 = do lech cua o hien tai
NOP
SET B020 0
SET B021 0
SET P040 P038
MOVJ P000 VJ=30.00
*LOOP
WAIT IN#(1)=ON
MOVJ P001 VJ=50.00
MOVL P002 V=150.0
DOUT OT#(1) ON
TIMER T=0.15
MOVL P001 V=250.0
SFTON P040
MOVJ P011 VJ=50.00
MOVL P012 V=150.0
DOUT OT#(1) OFF
TIMER T=0.15
MOVL P011 V=250.0
SFTOF
INC B020
INC B021
IF ( B021<3 ) THEN
  ADD P040 P039
ELSE
  SET B021 0
  ADD P040 P037
ENDIF
JUMP *LOOP IF B020<6
MOVJ P000 VJ=30.00
END`,
  };
  const bai8Ladder = `// Bai 8 - bang tai cap vat cho robot (nhu Bai 2 YC 1.1); may cap phoi tu tha vat khi dau bang tai trong
[DI_0 | M0] /DI_1 -> (M0)
M0 /DI_11 -> (DO_0)
M0 DI_11 -> (DO_1)`;
  return { bai5PcJob, bai5PcCode, bai7Monitor, bai1Points, bai1Jobs, bai5Points, bai5Offsets, bai5Jobs, bai2Points, bai2Jobs, bai2Ladder, bai2EthLadder, bai3Ladder, bai3Motion, bai3Regs, bai4Code,
    bai6Points1, bai6Points2, bai6Jobs1, bai6Jobs2, bai6Ladder, bai8Points, bai8Offsets, bai8Jobs, bai8Ladder };
})();
if (typeof module !== 'undefined') module.exports = Examples;
