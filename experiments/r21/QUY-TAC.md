# R21 của bài 3: rung pha, mất gói và đến bật tắt; quy tắc viết trước khi đo (2026-12-02)

- Lý do: phản biện 2, ý 1. Mô hình và S8 dùng trễ cố định (netem 30 ms không mất gói, không rung pha), tải đến theo Poisson; đề nghị thêm rung pha vô tuyến và WAN, đến theo cụm, báo p95 và p99.
- Mã CSE csf-cse-sm2.js (bản chuyển hai pha), như R22, R24, R26. Điều kiện máy như R26: performance, C1E, C3, C6 tắt, ấm 60 s, đo 180 s, 4 tenant, fabric bật. Lớp DMG dùng police-ack (96 kbit/s cho ACK) ở mọi lượt.

## Phần A: S1 ở edge (45 lượt)

- Cấu hình: B3 (nguyên khối), P (tách), Q (gộp DMRSUB), mọi pod ở node1.
- Điều kiện: N (Poisson như các loạt trước), O (đến bật tắt), OR (bật tắt cộng trễ vô tuyến).
- Bật tắt: mỗi tenant luân phiên BẬT và TẮT, độ dài phân bố mũ, trung bình 2 s và 4 s, độc lập giữa các tenant. Khi BẬT mọi thao tác nhân 3, khi TẮT không gửi, nên tốc độ trung bình giữ như tải danh định. Dãy BẬT TẮT của mỗi tenant ghi ở t<i>.csv.onoff.json.
- Trễ vô tuyến: netem mỗi chiều 4 ms, rung pha 2 ms, phân bố paretonormal (mục tiêu trễ mặt phẳng người dùng eMBB 4 ms của 3GPP TR 38.913), trên cầu uenet (đường xuống tới UE) và eth0 của mỗi UE (đường lên). Không mất gói (HARQ và RLC che mất gói trên vô tuyến).

## Phần B: S8 (50 lượt)

- Tải S3: t0 và t1 mỗi tenant tải 20 ảnh 1 MiB từ giây 10, mọi tenant giữ tải danh định, Poisson.
- Cấu hình: Qe (gộp, mọi pod ở edge, không WAN, đối chứng), Qh (gộp, DMG và MISC ở cloud), Ph (tách, DMG và MISC ở cloud), B3c (nguyên khối ở cloud).
- WAN: netem trên enp7s0 của lab, chỉ cho gói từ edge tới lab2 (192.168.1.25) mang pod cloud của lượt (VXLAN, khớp IP bên trong) hoặc gói của UE (192.168.100.0/24). Không đụng gói của pod bài khác. Trễ một chiều nên RTT tăng đúng bằng trễ.
  - W0: 30 ms cố định, như S8 cũ.
  - W1: 30 ms, rung pha 5 ms paretonormal, mất 0,1% (ngưỡng tỉ lệ mất gói của ITU-T Y.1541 lớp 0 và 1).
  - W2: 30 ms, rung pha 10 ms paretonormal, mất 1% (thử nặng).
  - rate 1gbit để netem giữ thứ tự gói khi có rung pha.

## Chung

- 5 vòng, mỗi vòng đủ mọi ô, xoay thứ tự. Phần A và phần B chạy riêng (sudo bash r21.sh A, rồi B).
- Đại lượng: REG, CIN, RET, DIS, NOTIFY gửi từ giây 15: p50, p95, p99 và tỉ lệ vi phạm SLO; thông báo chưa tới. Phần A tính mọi tenant; phần B tính t2, t3 (tenant khác) và lượt tải ảnh của t0, t1 (số xong, trung vị, lâu nhất). Tính bằng tinh-r21.py; ô là trung bình 5 lượt kèm nhỏ nhất và lớn nhất.
- Kiểm hiệu lực netem trước khi tải (lỗi kỹ thuật nếu sai): trung vị thời gian kết nối từ máy lab tới pod cloud ≥ 25 ms khi bật WAN; từ ue-t0 tới CSE ≥ 4 ms khi bật vô tuyến.
- Loại và chạy lại (tối đa 3 lần) chỉ khi: thiết lập tenant không đủ 201, hoặc lỗi kỹ thuật (CSE không trả 200, pod sai node, UE chưa gắn, netem không bật được hoặc không có hiệu lực, bộ tải thoát lỗi, quá 1200 s). Kết quả đo không được xét. Lượt hỏng giữ lại với đuôi -hong-k và công khai.
- Không chạy chồng giờ apt của lab: chuỗi tự đợi qua 02:44 tới 03:39 và 06:04 tới 07:49 trước mỗi lượt.
- Xong mỗi lượt và khi chuỗi dừng: gỡ netem (enp7s0 trở về fq_codel, cầu uenet và eth0 của UE trở về noqueue), gỡ tc fabric, trả điều kiện máy và dịch vụ oneM2M.
- Không chỉnh tham số sau khi xem kết quả. Phần mô hình (thêm các yếu tố này và TCP phát lại) làm sau, không thuộc bộ đo này.

## Phần C: chẩn đoán tải ảnh chậm ở W0 (viết ngày 2026-12-03, trước khi đo)

- Lý do: ở phần B, tải ảnh ở W0 (trung vị 100 tới 126 s) chậm hơn W1, W2 (69 tới 73 s); một nhóm lượt tải gần như đứng tới sau giây 180. Giả thuyết: policer đường xuống DMG (4 Mbit/s, burst 64k, bỏ gói) với trễ 30 ms cố định làm các luồng TCP đồng pha, bị bỏ nhiều gói một lúc và rơi vào hết giờ chờ (RTO); rung pha phá sự đồng pha.
- Cấu hình Qh (giống phần B), 4 hồ sơ WAN, 2 vòng, xoay thứ tự, 8 lượt: W0, W1 (lặp lại phần B), W0J (trễ 30 ms, rung pha 5 ms paretonormal, không mất gói), W0L (trễ 30 ms cố định, mất 0,1%). sudo bash r21.sh C, kết quả ở results-r21c.
- Ghi thêm mỗi lượt: /proc/net/snmp và /proc/net/netstat của pod DMG trước và sau tải (tcp-truoc.txt, tcp-sau.txt), số đếm mọi policer trên core sau tải (tcdl.txt). Tính bằng tinh-chan-doan.py.
- Dự đoán nếu giả thuyết đúng: W0 có số lần hết giờ (TCPTimeouts) và số gói policer bỏ cao hơn hẳn W1; W0J nhanh gần như W1 và ít hết giờ; W0L chậm gần như W0. Nếu W0J chậm như W0 thì giả thuyết sai. Nếu W0L nhanh như W1 thì mất gói, không phải rung pha, là yếu tố chính.
- Loạt này chỉ để giải thích, không thay và không gộp vào bảng R21 phần B. Tiêu chí loại lượt như phần A, B.

## Phần D: tìm chặng mất gói khi tải ảnh (viết ngày 2026-12-03, trước khi đo)

- Lý do: ở phần C, DMG phát lại 24698 tới 39683 đoạn mỗi lượt, nhưng policer chỉ bỏ 438 tới 1014 gói. Phần lớn gói mất sau policer. Soát chỉ đọc: RcvbufErrors của UDP bằng 0 trong ueransim và mọi UE; giao diện core, access, eth0, uesimtun0 không báo bỏ gói. Còn nghi UPF (chạy ở không gian người dùng) và ứng dụng UERANSIM (gNB, UE).
- Cấu hình: Qe với "-", Qh với W0, Qh với W0J; 2 vòng, xoay thứ tự, 6 lượt, khoảng 35 phút. sudo bash r21.sh D, kết quả ở results-r21d.
- Ghi thêm mỗi lượt (goc.sh dem, chỉ đọc, trước và sau tải: dem-truoc.txt, dem-sau.txt): ip -s link của core và access trên máy lab; /proc/net/snmp, /proc/net/netstat và ip -s link trong không gian mạng của ueransim và ue-t0 tới ue-t3. Giữ số đếm TCP của DMG và policer như phần C.
- Đếm theo chặng, đường xuống, phần tăng trong lượt: vào UPF = TX của core; ra UPF = RX của access; gNB nhận và gửi = RX, TX eth0 của ueransim; UE nhận = RX eth0 của UE; UE đưa lên TCP = RX uesimtun0 của UE. Mất ở chặng = chênh lệch hai đầu chặng. Tính bằng tinh-dem.py.
- Dự đoán: W0 mất nhiều hơn W0J, Qe mất ít nhất. Nếu chênh lệch core TX và access RX lớn thì UPF bỏ gói. Nếu chênh lệch gNB nhận và tổng UE nhận lớn thì gNB bỏ gói. Nếu chênh lệch eth0 RX và uesimtun0 RX của UE lớn thì UE bỏ gói. Gói nền (thao tác của t2, t3, ACK) cũng đi các chặng này, nên chỉ so chênh lệch giữa các chặng, không so với số đoạn DMG phát lại.
- Loạt này chỉ để giải thích, không vào bảng R21. Tiêu chí loại lượt như phần A, B.
- Sửa cách đếm sau lượt đầu (2026-12-03 09:30, trước khi xem lượt W0): ueransim dùng mạng của máy, không có eth0 riêng, nên gNB nhận = RX của access (cũng là ra UPF), và chặng gNB = RX access trừ tổng RX eth0 của UE. Gói RLS giữa gNB và UE (nhịp tim, điều khiển) làm hiệu này có thể âm; chỉ so giữa các hồ sơ (Qe, W0, W0J), không đọc giá trị tuyệt đối. Tương tự cho UE: eth0 RX có cả gói RLS không đi lên uesimtun0. Lượt Qe đầu: vào UPF 51916, ra UPF 50374, UE nhận 51469, UE lên TCP 50301.
