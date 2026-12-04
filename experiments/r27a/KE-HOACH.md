# Loạt R27A của bài 3 (CHO-R27A): gNB và UE trên máy riêng. Kế hoạch, chưa đo (2026-12-03)

## Mục đích

Phản biện hỏi việc CNF, UPF, gNB, UE và bộ tải chung một máy (thư trả lời, ý về điều kiện đo). Loạt này đưa gNB, UE và bộ tải sang lab2, giữ CSE, SD-Core và fabric ở lab, rồi đo lại S1 và S2 để xem kết luận có giữ không.

## Hiện trạng (khảo sát chỉ đọc, 2026-12-03)

- lab4 chưa có. Máy riêng dùng được là lab2 (28 luồng, 31GB), cùng mạng LAN 192.168.1.0/24 với lab.
- AMF của SD-Core có externalIP 10.250.0.1 (cổng 38412/SCTP), nằm trên giao diện aether0 của lab. UPF có giao diện access 192.168.252.3 và core 192.168.250.3. lab đã bật chuyển tiếp gói (ip_forward 1).
- Từ lab2, hai địa chỉ 10.250.0.1 và 192.168.252.3 hiện đi ra cổng mặc định 192.168.1.1, tức là chưa tới được. Cần hai tuyến trên lab2: 10.250.0.0/24 và 192.168.252.0/24 qua 192.168.1.36. Đây là cách Aether OnRamp hướng dẫn cho gNB ngoài máy lõi. Không phải sửa SD-Core.
- lab2 có sẵn ảnh qfi-ueransim:v3.2.7 (đã dùng với lõi OAI) và node:20. lab đang dùng aetherproject/ueransim:rel-1.0.0. Cần chép ảnh này sang lab2 để giữ cùng bản gNB.
- lab2 đang chạy các container lõi OAI (qfi-*) của loạt U, tải khoảng 1.2. lab2 cũng là node2 của RKE2: pod CSE phải ghim ở node1 như mọi loạt trước.

## Thiết kế đề xuất

- Cấu hình B3 và P, kịch bản S1 và S2, 4 tenant, 5 vòng xoay thứ tự (20 lượt), điều kiện máy và khởi động ấm như loạt C. Thêm 5 vòng B3 và P ở S1, S2 với gNB trên lab ngay trong cùng chuỗi để so trong một loạt (20 lượt nữa). Tổng 40 lượt, khoảng 4 giờ.
- Policer và hàng đợi fabric vẫn đặt trên giao diện core của lab (N6), không đổi.
- Hai tiến trình root: một trên lab (tc, như các loạt trước), một trên lab2 (tuyến, gNB, UE, nsenter vào UE để chạy bộ tải). Người dùng gõ sudo ở hai máy.
- Điều kiện máy (performance, tắt C1E, C3, C6) đặt ở cả hai máy, trả lại khi xong. Gỡ tuyến và container trên lab2 khi xong.

## Điều cần người dùng quyết

1. Dùng lab2 làm máy riêng.
2. Có dừng các container lõi OAI (qfi-*) trên lab2 trong lúc đo không. Dừng thì máy sạch hơn, xong thì bật lại.
3. Phạm vi: 40 lượt như trên, hay chỉ 20 lượt (bỏ phần đối chứng cùng loạt và so với Bảng VIII).

Chỉ bắt đầu sau khi R12 trả máy.
