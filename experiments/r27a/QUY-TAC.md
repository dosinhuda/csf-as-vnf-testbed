# Loạt R27A của bài 3 (CHO-R27A): gNB, UE và bộ tải trên máy riêng. Quy tắc viết trước khi đo (2026-12-03)

## Mục đích

Phản biện 2 hỏi về việc CNF, UPF, gNB, UE và bộ tải chung một máy. Loạt này đặt gNB, bốn UE và bộ tải trên lab2, giữ CSE, SD-Core và fabric trên lab, và đo cùng chuỗi một nhóm đối chứng có gNB trên lab như loạt C.

## Cấu hình

- B3 và P, S1 và S2, NOI lab hoặc lab2, 5 vòng, thứ tự xoay theo vòng (40 lượt). Hạn mức, khởi động ấm 60s, đo 180s, rút thông báo tối đa 600s, policer và hàng đợi fabric trên giao diện core của lab: như loạt C.
- lab2: gNB UERANSIM (ảnh aetherproject/ueransim:rel-1.0.0, cùng bản với lab), nci 0x20, nối AMF 10.250.0.1 qua tuyến tới 192.168.1.36. Bốn UE IMSI 7564 tới 7567, mạng docker uenet27. Bộ tải chạy trong container node:20 dùng chung không gian mạng của UE. Lõi OAI trên lab2 (qfi-*) dừng trong lúc đo, bật lại khi xong. Điều kiện máy (performance, tắt C1E, C3, C6) đặt trên cả hai máy.
- Đường đi của NOI lab2: UE, gNB trên lab2, N3 qua LAN 1Gb/s tới UPF trên lab, N6 tới CSE trên lab.

## Phân tích (viết trước khi có số)

1. Theo cặp trong cùng vòng: hiệu lab2 trừ lab của p95 và p99 (REG, CIN, RET, DIS, NOTIFY) cho tenant khác, B3 và P, S1 và S2, kèm khoảng tin cậy bootstrap 95% (10000 lần, hạt giống 27).
2. Kết luận cách ly: ở S2, tenant khác của B3 và P ở NOI lab2 có giữ NOTIFY trong SLO và vi phạm dưới 1% không, như ở NOI lab.
3. Tỉ số P trên B3 của CIN p95 ở S1, theo nơi đặt.
4. CPU của CSE theo cgroup từ c0 tới c1, theo nơi đặt.
Không chỉnh mô hình hay số cũ theo loạt này.

## Tiêu chí loại lượt

Như loạt C: loại và chạy lại ngay (tối đa 3 lần) khi một tenant có AE, CNT hoặc SUB không trả 201, hoặc lượt dừng vì lỗi kỹ thuật (CSE không trả 200, pod không ở node1, UE chưa gắn, bộ tải thoát lỗi, quá 2400s). Độ trễ, tỉ lệ lỗi, CPU không được xét. Lượt chồng thời gian với apt-daily hoặc apt-daily-upgrade trên lab hoặc lab2 bị loại và đo bù; lượt gốc giữ và công khai. Ba lượt liền không đo được thì dừng và trả cả hai máy.

## Phải nêu ở bài

Đường N3 qua LAN thật (thêm độ trễ mạng), lab2 cũng là node2 của RKE2 (pod CSE ghim node1), bộ tải nằm trong container.
