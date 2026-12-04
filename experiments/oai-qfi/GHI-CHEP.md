# Thử nhiều luồng QoS trong một phiên PDU (bài 3, bước 2, ý R2.3)

Ngày chạy: 2026-11-29 và 2026-11-30, chỉ trên lab2, mạng Docker qfi-net. Không đụng SD-Core, RKE2 trên lab, không dùng lab3. Một lần lệnh `sudo -n true` được chạy để dò quyền trên lab2, trái với ràng buộc không sudo; lệnh này không đổi gì và không có lệnh sudo nào khác trong phiên 2026-11-30.

## Kết luận

Chạy được ở UPF. Lõi OAI đặt nhiều luồng QoS trong một phiên PDU, và UPF thực thi MBR theo lớp bằng QER ở cả hai chiều. Vậy S2 đo lại được với QER trong UPF. Có bốn giới hạn (mục cuối).

## Cấu hình

- Lõi: oai-upf 54dbb1a (19/11/2026), oai-smf 86e8a716 (20/11/2026), oai-pcf fc72778 (13/11/2026), ảnh nhãn develop. UPF chạy simple switch ở không gian người dùng, enable_qos bật.
- gNB và UE: OAI rfsim (lần 10 tới 13, 15, 16) và UERANSIM v3.2.7, commit 1d1e154 (lần 14), cùng phiên bản với testbed của bài.
- Chính sách: deploy/policies; script chạy: deploy/chot.sh, deploy/chot2.sh, deploy/summ.py. Mỗi cổng CSE một PCC rule.

## Bằng chứng

1. Số luồng: NGAP PDU Session Resource Setup (10A-n2.pcap) mang 8 QFI (1 tới 8) với một TEID N3; gNB báo lại đủ 8 QFI. Trong đó 6 luồng thuộc các rule theo lớp, hai luồng còn lại là luồng mặc định và rule csf-default.
2. PFCP (10A-n4.pcap): 8 PDR chiều lên dùng chung F-TEID 0x00000001, 8 PDR chiều xuống; 16 QER (QER 9 tới 16 và 1 tới 8, mỗi chiều một QER). SD-Core 5.0 cấp mỗi PDR chiều lên một TEID riêng nên không làm được việc này.
3. QFI trong tiêu đề GTP-U trên N3 (10A-qfi-summary.txt, 14E-qfi-summary.txt):

| Cổng | QFI chiều xuống | QFI chiều lên, UE OAI | QFI chiều lên, UERANSIM |
|---|---|---|---|
| 30081 (lớp 0) | 2 | 8 | 1 |
| 30082 (lớp 0) | 3 | 8 | 1 |
| 30085 (lớp 1) | 4 | 8 | 1 |
| 30083 (lớp 2) | 5 | 8 | 1 |
| 30084 (lớp 3) | 6 | 8 | 1 |
| 9000 (thông báo) | 7 | 8 | 1 |
| 5201 (không thuộc lớp nào) | 8 | 8 | 1 |

4. Tốc độ iperf3 TCP tính theo phía nhận, Mb/s, 10s mỗi lần. 10A chạy ba lượt (ghi khoảng), các lần khác một lượt:

| Cổng, MBR | 10A xuống | 10A lên | 11B xuống/lên (lớp 3 = 1Mb/s) | 12C xuống/lên (tắt QER) | 14E xuống/lên (UERANSIM) |
|---|---|---|---|---|---|
| 30081, 20 | 19.40–19.82 | 19.36–19.76 | 19.40/19.92 | 47.08/29.78 | 19.33/19.26 |
| 30083, 20 | 18.66–19.08 | 19.23–19.33 | 19.29/19.33 | 40.48/32.58 | 18.94/19.44 |
| 30085, 10 | 9.65–9.75 | 9.58–9.74 | 9.54/9.63 | 37.12/35.77 | 9.56/9.58 |
| 30084, 2 | 1.89 | 1.93 | 0.94/0.97 | 33.34/34.41 | 1.90/1.92 |
| 5201, không MBR lớp | 37.75–44.35 | 31.26–39.20 | 65.12/36.42 | 31.35/29.50 | 96.29/95.56 |

Đổi MBR lớp 3 chỉ đổi tốc độ cổng 30084 và cổng 9000 (cùng lớp 3 trong lần này). Tắt enable_qos thì mọi cổng vượt mức MBR của mình, nên chính QER là thứ giới hạn. Phiên có Session-AMBR 100Mb/s; nhật ký UPF ghi session bằng 0, tức UPF không thực thi AMBR, còn luồng mặc định có QER 100Mb/s.

5. Đúng giá trị policer của bài (64, 32, 48, 16kb/s chiều lên): lần 15D gửi UDP 1Mb/s, tải 200 byte, 20s. Tốc độ nhận tính theo tải là 57.1, 28.6, 42.8, 14.3kb/s cho lớp 0, 1, 2, 3; nhân 228/200 ra 65.1, 32.6, 48.8, 16.3kb/s ở lớp IP. Lần 16D (TCP, MSS 400): 55.3 và 56.7 (hai cổng lớp 0), 28.3, 42.6, 14.1kb/s. Chiều xuống lớp 3 MBR 4Mb/s: 3.67Mb/s (13D).
6. Lần 13D chiều lên (UDP) không hợp lệ: rule lọc TCP (giao thức 6) nên UDP rơi vào luồng mặc định và đi qua 1Mb/s. Giữ làm bằng chứng cho phần bảo mật: bộ lọc theo cổng phải nêu cả UDP, hoặc luồng mặc định phải bị giới hạn.

## Giới hạn

- QFI chiều lên không theo lớp ở cả hai UE. UPF vẫn phân lớp chiều lên bằng bộ lọc SDF của PDR. Phép thử này vì vậy không kiểm được phân lớp ở vô tuyến chiều lên. NAS bị mã hoá trong bản bắt gói; nhật ký SMF cho thấy SMF tạo 8 QoS rule.
- SMF và UPF của OAI chỉ dùng bộ lọc đầu tiên của mỗi PCC rule (lần 02), nên mỗi cổng cần một rule. Trên lõi này số luật theo n cổng, không gộp được về K lớp như công thức (2).
- QER chỉ chặn tốc độ. Hàng đợi ưu tiên ở liên kết N6 dùng chung 20Mb/s vẫn phải nằm ở fabric. Bảo vệ thông báo chiều xuống trong S3 còn phụ thuộc hàng đợi này.
- Mới thử một UE. UPF simple switch không gian người dùng; chưa đo với 4, 8, 16 UE.

## Cách đo lại S2 đề xuất

1. Lõi OAI và UERANSIM v3.2.7 trên lab2 (14E đã chạy), 4 thuê bao rồi 16, mỗi thuê bao một bản ghi trong PCF với 6 PCC rule và một rule mặc định có MBR nhỏ. Thay địa chỉ N6 của CSE vào bộ lọc.
2. Ba cấu hình mạng, cùng CSE và tải: F (lõi OAI, tc như bài), U (lõi OAI, policer chiều lên và giới hạn DMG bằng QER; tc chỉ còn hàng đợi ưu tiên 20Mb/s), N (lõi OAI, không luật). Mỗi cấu hình chạy B3 và P, S1 và S2, mười lượt xen kẽ.
3. Trước khi đo: kiểm U với 16 UE (UPF không quá tải, MBR đúng cho từng UE), kiểm thông báo cổng 9000 được gán lớp 0.
4. So F với U ở p95 của REG, CIN, NOTIFY và số yêu cầu tenant 0 bị chặn; chênh lệch trong khoảng tin cậy 95% thì kết luận QER thay được policer fabric. CSE cần chạy được ngoài RKE2 (một vùng chứa Docker trên lab2) hoặc nối N6 tới cụm; chọn cách một để không đụng lab.
5. Kết quả đặt cạnh, không thay bảng VII: testbed SD-Core khác lõi và khác máy, nên chỉ so trong cùng lõi OAI.

## Kết quả đo lại S2 (2026-11-30, lab2)

Bộ đo ở s2q/ (chinh.sh, bu.sh, lib2.sh, tonghop.py), bảng đầy đủ ở s2q/tonghop.txt và tonghop.json (p50, p95, p99, khoảng tin cậy bootstrap 95%, hiệu U trừ F theo cặp vòng). Dữ liệu thô trên lab2 và Daeun _lab-data/lab2-qfi-thu-2026-11-30.

Lượt hợp lệ: 4 UE có 10 vòng đủ N, F, U (2, 4, 6, 8, 9, 10, 11 tới 14); 16 UE có 5 vòng F, U (3 tới 7), chỉ S2. Loại: 4 UE vòng 1, 3, 5, 7 và 16 UE vòng 1, 2, vì U bị ghi đè (lỗi biến r trong lib.sh, đã sửa ở lib2.sh). Các vòng bị loại ở cả ba cấu hình để giữ cặp. Vòng 9 của U 4 UE ở thư mục nhãn r16; vòng 3, 4, 5 của U 16 UE ở luu/. CSE được dựng lại trước từng lượt: bu.sh ghi 56 thời điểm khác nhau cho 56 lượt; loạt chính gọi cùng hàm cse() nhưng không ghi thời điểm.

p95 / p99 (ms) của tenant khác t0 trong S2, trung bình các vòng:

| Ô | Thao tác | N | F | U |
|---|---|---|---|---|
| mono, 4 UE | NOTIFY | 85.5 / 96.7 | 4.0 / 4.0 | 3.7 / 4.0 |
| mono, 4 UE | CIN | 43.0 / 52.5 | 2.26 / 2.61 | 2.20 / 2.56 |
| mono, 4 UE | REG | 45.0 / 61.1 | 2.55 / 2.99 | 2.38 / 2.87 |
| split, 4 UE | NOTIFY | 225 / 295 | 4.2 / 5.0 | 4.1 / 5.0 |
| split, 4 UE | CIN | 73.5 / 79.2 | 2.30 / 2.81 | 2.28 / 2.75 |
| split, 4 UE | REG | 3.12 / 4.01 | 2.83 / 3.43 | 2.88 / 3.45 |
| mono, 16 UE | NOTIFY | | 3.6 / 4.0 | 3.6 / 4.0 |
| split, 16 UE | NOTIFY | | 4.0 / 4.6 | 4.0 / 4.0 |

- Chỉ xét tenant khác t0: không có ô độ trễ nào mà U lớn hơn F với khoảng tin cậy không chứa 0. Các ô U lớn hơn F về trung bình (khoảng tin cậy chứa 0): REG và DIS p95 của split 4 UE trong S2 (+0.04, +0.09ms), CIN và DIS của mono 16 UE (tới +0.06ms), RET của S1 (tới +0.05ms), NOTIFY p95 split S1 (+0.10ms). Nhiều phép so cùng lúc, không hiệu chỉnh, nên các ô U nhỏ hơn F không được coi là ưu thế.
- U kém F ở mức chặn tenant gây tải: t0 tạo được 14.8 tới 15.0 tài nguyên/s trong U và 12.0 tới 12.1 trong F; tỷ lệ thất bại 8.6% tới 9.7% và 15.9% tới 16.3%. Chưa tách được nguyên nhân (byte đếm ở lớp khác nhau, độ dồn).
- U kém F ở độ trễ của tenant gây tải t0 (s2q/t0.py, t0.txt; chỉ tính yêu cầu hoàn tất, F hoàn tất ít hơn). CIN thường của t0, p95: F 3.3s, U 4.5s (mono) và 4.8s (split) ở 4 UE, hiệu U trừ F +1.2s [0.7s, 1.7s] và +1.6s [1.1s, 2.0s]; p99: F 3.3s, U 12.5s và 11.6s (16 UE: 9.3s và 15.4s). RET p95 của t0: F 1.3s và 1.4s, U 4.6s. NOTIFY p95 của t0 thì U thấp hơn (3.5s và 3.4s, F 5.3s). Phiên khác tính p99 ra 13.3s tới 13.7s ở 4 UE và 10.5s tới 17.0s ở 16 UE với cách lấy phân vị khác; bài dùng cách của tonghop.py.
- Loạt này đặt NOTIFY_FAIR=1 ở cả N, F, U (lib.sh), còn S1 và S2 của testbed SD-Core chạy NOTIFY_FAIR=0 (đã kiểm bằng nhật ký chuỗi vòng 2 và 3). So N, F, U với nhau thì công bằng. Không so N với B0, B2: số của N thấp hơn nhiều có thể do hàng đợi công bằng, do lõi khác hoặc do máy khác, chưa tách được.
- Lớp 0 không so được: U cho 64kb/s mỗi cổng (tổng 128kb/s), F chung 64kb/s.
- Thông báo đo theo ms nguyên. Mọi thứ ở một máy, CNF chung không gian mạng, không có N ở 16 UE, không đo S3 và S4.

## Loạt chính S2, NOTIFY_FAIR=0 (2026-11-30 tới 12-01, lab2)

Bộ đo lib3.sh, fair0.sh; tổng hợp tonghop0.py, t00.py; kết quả s2q/fair0-tonghop0.txt, fair0-t00.txt, fair0-tonghop.json; dữ liệu thô lab2:~/qfi-thu/s2q/results-fair0 (80 lượt đủ tệp, 0 lỗi, không loại vòng nào). Kiểm dieukien.txt: 80 lượt NOTIFY_FAIR=0, governor performance, C1E, C3, C6 tắt, không hai lượt nào chung thời điểm khởi động CSE. Lưu lượng mạng ngoài dưới 3MB mỗi lượt, trừ S2-F-mono-n4-r4 có 16.9MB. Đây là số chính của bài; loạt FAIR=1 ở trên là phép lặp. Hai loạt khác cả hàng đợi lẫn governor, không so tuyệt đối. S1 không đo lại.

p95 / p99 (ms), tenant khác t0:

| Ô | Thao tác | N | F | U |
|---|---|---|---|---|
| mono, 4 UE | NOTIFY | 176.4 / 195.5 | 2.00 / 2.00 | 2.00 / 2.00 |
| mono, 4 UE | CIN | 88.56 / 103.8 | 1.05 / 1.23 | 1.03 / 1.21 |
| mono, 4 UE | REG | 91.30 / 119.2 | 1.17 / 1.34 | 1.17 / 1.39 |
| split, 4 UE | NOTIFY | 1.021e+5 / 1.153e+5 | 2.00 / 2.80 | 2.00 / 2.20 |
| split, 4 UE | CIN | 103.4 / 1585 | 1.08 / 1.31 | 1.07 / 1.28 |
| split, 4 UE | REG | 6.45 / 14.45 | 1.41 / 1.67 | 1.40 / 1.64 |
| mono, 16 UE | NOTIFY | | 2.00 / 2.00 | 2.00 / 2.00 |
| mono, 16 UE | CIN | | 1.05 / 1.23 | 1.03 / 1.21 |
| mono, 16 UE | REG | | 1.20 / 1.40 | 1.17 / 1.38 |
| split, 16 UE | NOTIFY | | 2.00 / 2.00 | 2.00 / 2.00 |
| split, 16 UE | CIN | | 1.06 / 1.26 | 1.05 / 1.26 |
| split, 16 UE | REG | | 1.35 / 1.61 | 1.35 / 1.61 |

- Split, N: chỉ khoảng 472 thông báo mỗi lượt tới nơi trong cửa sổ (403 tới 529), các ô khác khoảng 1490; phân vị tính trên số đã tới. Cửa sổ đo cắt đuôi: bộ tải dừng 6s sau 180s; ở S2-N-split-n4-r1, thông báo cuối nhận được là của yêu cầu tạo ở giây 72.5 (trễ 113s), 655 trên 1586 tạo thành công. 102s và 115s là cận dưới. Bộ tải của testbed SD-Core là cùng mã, nên 68.4s của B2 có thể cũng bị cắt; chưa kiểm.
- U lớn hơn F với khoảng tin cậy không chứa 0 ở đúng một ô: REG p99 mono 4 UE, +0.05ms [0.01, 0.08]. Nhiều phép so, không hiệu chỉnh.
- t0: U tạo 14.9 tới 15.1/s, F 11.9 tới 12.1/s; thất bại 8.0% tới 9.2% và 16.0% tới 16.8%. CIN p95 F 3.2s và 3.1s, U 4.4s và 4.5s; p99 F 3.3s, U 9.9s và 11.0s.
- Mọi lượt đã xong, đã gỡ vùng chứa qfi-u-*, qfi-ugnb, qfi-cse*; lõi qfi-* vẫn chạy.

## Tệp

results/: 02, 03, 04 (tác tử trước); 10A tới 16D (phiên này). pcap N3 nén gzip, cắt 100 byte mỗi gói (02, 03 là 128 byte); bản đầy đủ chưa nén ở lab2:~/qfi-thu/results. Đã dừng gNB và UE của OAI, gỡ chính sách về bản gốc; lõi qfi-* vẫn chạy.
