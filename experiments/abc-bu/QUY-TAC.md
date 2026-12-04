# Loạt A, B, C của bài 3: quy tắc viết trước khi đo (2026-12-01)

## Điều kiện và thứ tự

- Máy lab: performance, C1E, C3, C6 tắt (riêng B biến thể c: schedutil và trạng thái nghỉ mặc định). Mỗi lượt dựng CSE mới, ấm CSE 60s với tải gấp bốn bằng tenant riêng, nghỉ 5s, đặt lại tc, đo 180s. Mọi pod CSE ở node1. Lab2 và lab3 không chạy phép đo; khi khôi phục, cse-mono trở về node2 như cấu hình sẵn có.
- A: S1, B3 và P, 5 vòng, đổi thứ tự theo vòng (10 lượt).
- B: B3 ở S1 và L8u, ba biến thể a (bộ tải ấm 60s trong cùng tiến trình), b (như R2.7), c (như b, schedutil), 5 vòng, đổi thứ tự (30 lượt).
- C: S1, S2, S3 với B0, B2, B3, P, 10 vòng như bảng gốc, xoay thứ tự kịch bản và cấu hình (120 lượt).

## Khác với loạt gốc (phải nêu ở bài)

- Bộ tải đợi rút hết thông báo sau khi ngừng gửi: tối đa 600s, dừng nếu 60s không có thông báo nào, ghi số thông báo chưa tới. Loạt gốc dừng sau 6s.
- CPU lấy hiệu giữa hai mốc, giây 15 và giây 180 kể từ lúc gọi bộ tải, theo cgroup của pod (số chính) và theo bộ đếm CPU của tiến trình. Không dùng /reset. Cửa sổ gọi bộ tải gồm khoảng một giây thiết lập, giống nhau ở mọi cấu hình. Tỉ lệ P so với B3 tính theo cặp trong vòng.
- Có phần ấm 60s và điều kiện máy cố định. Loạt gốc không có.

## Tiêu chí loại lượt

- Loại và chạy lại ngay (tối đa 3 lần) khi: một tenant có AE, CNT hoặc SUB không trả 201; hoặc lượt dừng vì lỗi kỹ thuật (CSE không trả 200, pod không ở node1, UE chưa gắn, bộ tải thoát lỗi, quá 2400s). Độ trễ, tỉ lệ lỗi và CPU không được xét.
- Lượt hỏng giữ nguyên, tên có đuôi -hong-k. Mọi lần đều ghi ở chuoi.log. Lấy lần đầu hợp lệ.
- Ba lượt liền không đo được thì cả chuỗi dừng và trả máy.

## Khi nào loạt C được đề nghị thay loạt cũ

Thay cả khối 12 ô hoặc không thay ô nào, và chỉ khi đủ mọi điều sau: (1) mỗi ô có 10 lượt hợp lệ; (2) điều kiện máy trước và sau mọi lượt đúng như trên, không có lượt C1E, C3, C6 được vào; (3) mã CSE đúng sha256; (4) mọi thông báo của lượt đã tới, trừ ô mà số chưa tới được ghi và nêu là cận dưới. Chiều và độ lớn của khác biệt không phải tiêu chí. Đủ điều kiện thì chỉ là đề nghị: hai loạt để riêng, báo so sánh, người dùng quyết. Không đủ thì C chỉ là số bổ sung.

Các bảng khác (VI, VIII trở đi) không nằm trong C. Nếu thay S1 tới S3 thì không so số tuyệt đối với chúng.

## Thử bằng quyền thường

thu.sh gọi thẳng NodePort, không UE, không tc. Số đo không dùng. Phần root thử trong vùng chứa thường không mạng, với docker, nsenter, tc giả: kiểm đối số, hạ quyền, trả máy khi hết, khi TERM và khi gọi lại.

## Bổ sung 2026-12-01 06:35, viết trước khi có lượt đo nào xong

Chuỗi bắt đầu lúc 06:31, trước giờ apt-daily-upgrade của lab (06:56). Lượt nào chồng thời gian với lúc apt-daily-upgrade hoặc apt-daily đang chạy (theo nhật ký systemd) bị loại và đo bù, không xét kết quả. Lượt gốc giữ nguyên và được công khai. Lượt không chồng thì giữ.

## Bổ sung 2026-12-01 09:30, khối B đang chạy, chưa xem số đo

- Khối B không ghi vào chuoi.log: hàm ab() đặt biến L cục bộ, trùng tên biến chứa đường dẫn nhật ký, nên lệnh ghi bị từ chối. Phép đo không bị ảnh hưởng. Lượt hỏng vẫn đổi tên -hong-k; nhật ký B lấy lại từ out/B-*.txt và thời gian tệp. Không sửa script khi đang chạy. Khối C không qua ab() nên ghi bình thường.
- Lượt chồng apt theo thời gian tệp: A/S1-P-r3 (06:55:58 tới 07:00:55, apt-daily-upgrade 06:56:51 tới 06:57:31) và B/L8u-c-r1 (bắt đầu 07:47:14, apt-daily 07:47:24 tới 07:47:25). Hai lượt này loại và đo bù. A/S1-B3-r3 xong lúc 06:55:58 và B/S1-c-r1 xong lúc 07:47:14 nên giữ. Rà lại khi hết chuỗi.
