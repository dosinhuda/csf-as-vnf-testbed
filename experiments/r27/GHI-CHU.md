# R2.7: đo lại với điều kiện chuẩn (bài 3, bước 1)

Trạng thái ngày 2026-11-30: đã chuẩn bị, chưa đo. Chờ người dùng chạy một lệnh sudo trên lab.

## Kiểm trước khi đo

- Governor performance, C1E, C3, C6 tắt, C1 bật (đọc lại bằng dk.sh).
- Cấu hình gNB của UERANSIM nằm trong /tmp/ueransim, mất khi khởi động lại. Đã dựng lại từ aether-onramp/deps/ueransim/config/custom-gnb.yaml với địa chỉ 10.250.0.1, chạy nr-gnb trong vùng chứa ueransim sẵn có; ue-t0 tới ue-t3 đã gắn (192.168.100.2 tới .5), gọi CSE trả 200. Không đụng SD-Core.
- ConfigMap csf-cse-code trên cụm không phải mã của bài 3: bài 1 đã sửa ngày 2026-11-09 (chia tenant theo mảnh, thiếu phần Mcc). Loạt này dùng ConfigMap riêng csf-cse-code-r27 từ bản csf-cse.js của bài 3 trong wiki. Deployment cse-mono hiện tại được sao lưu và dựng lại khi xong.
- Nền: hai UPF (aether-5gc và aether-upf-edge2) đều thăm dò liên tục, mỗi cái khoảng một lõi; mongodb khoảng 0.2 lõi. Pod rke2-canal lỗi nằm ở node3 (192.168.1.81), coredns Pending không gắn máy nào.

## Vì sao cần sudo

run-exp3.sh đặt tc trên giao diện core của máy và nsenter vào UE. Không dùng vùng chứa đặc quyền để tránh sudo. Bộ chạy giữ nguyên run-exp3.sh, chỉ sửa bằng mk.js (thư mục kết quả riêng, ConfigMap riêng, khởi động ấm, ghi điều kiện, mkdir không đè).

## Cách khởi động ấm

Sau khi dựng CSE, 60s tải LOADX 4 (tenant w0 tới w3, policer nới 30 lần) như nhau cho mọi cấu hình, nghỉ 5s, đặt lại tc của lượt và xoá số đếm. Tiến trình sinh tải của lượt đo vẫn khởi động lạnh, cửa sổ đo bắt đầu từ 15s.

## Lượt thử (2026-11-30, 21:04 tới 21:14)

THU-S1-B3-a và THU-S1-P-a: HTTP 200, 4 UE gắn, đủ năm thao tác, không lỗi; tc-police 64, 32, 48, 16kb/s, không gói nào bị bỏ; governor performance, C1E, C3, C6 không được vào thêm lần nào; tần số trung bình khoảng 2.9 tới 3.0GHz; mã CSE khớp sha256 của bài 3. p95 CIN 1.5 tới 1.6ms ở cả hai cấu hình, so với khoảng 2.8 tới 3.1ms ở lượt đầu của loạt cũ. Hai lượt thử không tính vào kết quả. CHAY được tạo sau khi đối chiếu.

## Kết quả (44 lượt, 2026-11-30 21:14 tới 2026-12-01 00:45)

Tính bằng tonghop.js, bảng đầy đủ ở tonghop.txt. CIN p95 (ms) B3: S1 1.55, L2 1.37, L4u 1.13, L8u 0.94; P: 1.62, 1.40, 1.15, 0.95. Loạt cũ B3: 2.91, 2.50, 2.25, 2.07. Hai phép tính độc lập (phiên cha và tonghop.js) cho cùng số. Không lượt nào lỗi; governor và C-state giữ nguyên ở cả 44 lượt.

- Độ trễ vẫn giảm khi tải tăng: L8u trừ S1 theo cặp, B3 là −0.61ms [−0.63, −0.60], P là −0.67ms [−0.69, −0.65]. Governor và trạng thái nghỉ sâu không phải nguyên nhân duy nhất.
- Không khởi động ấm (B3, vòng 2 và 4) cho cùng p95, nên CSE lạnh không phải nguyên nhân ở hai mức này.
- Số tuyệt đối khoảng một nửa loạt cũ. Không quy cho governor vì máy đã khởi động lại, gNB dựng lại, cách bốn tuần.
- Lỗi thiết kế của loạt: /reset không đặt lại CPU của tiến trình, nên CPU trong metrics.jsonl gồm cả phần khởi động ấm (B3 S1: có ấm 6.7s, không ấm 3.48s hai lượt; L8u: có ấm 18.0s, không ấm 14.3 và 15.3s). Không kiểm được tỉ lệ 1.89 lần (P so với B3) từ loạt này.

## Việc để ngỏ, chờ người dùng quyết

1. Tách nguyên nhân còn lại (chưa chạy, cần sudo để chạy chuoi.sh sửa): 5 vòng B3 ở S1 và L8u với ba biến thể: (a) bộ sinh tải khởi động ấm 60s trước cửa sổ đo, (b) như hiện tại, (c) schedutil thay performance bằng: `sudo sh ~/dieu-kien-do.sh tra`, đo, rồi `sudo sh ~/dieu-kien-do.sh dat`. Khoảng 30 lượt, 2,5 giờ. Biến thể a cần sửa onem2m-loadgen.js (chạy trong bản sao).
2. CPU: chụp metrics.jsonl ngay sau khởi động ấm rồi lấy hiệu. Cần sửa run-r27.sh và đo S1 B3, P, 5 vòng: khoảng 40 phút.
3. Các bảng khác của bài: đề xuất giữ số cũ, ghi rõ điều kiện và nói số tuyệt đối chỉ so trong cùng loạt. Nếu muốn đo lại: Bảng VI và Bảng VII (S1 tới S3, bốn cấu hình B0, B2, B3, P, 10 vòng): khoảng 8 giờ. Mọi bảng của vòng 3 (S4, S6, SM, hạn mức, S8, N8 và N16): khoảng 30 tới 40 giờ. Nên đo lại ít nhất S1, S2, S3 nếu phản biện đòi.
4. Chặng N3 thật (gNB và UE ở lab2): chưa thử.
