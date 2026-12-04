# Loạt R13 của bài 3 (CHO-R13): ACME làm CSE nguyên khối đối chứng. Quy tắc viết trước khi đo (2026-12-03)

## Mục đích

Phản biện 1 (ý 3) đề nghị so với một CSE có sẵn. Loạt này đặt ACME CSE sau đúng năm NodePort và đúng luật fabric của CSE trong bài, rồi đo S1 và S2 như Bảng VII. Câu hỏi: luật mạng có tách tenant như với CSE của bài không, và ACME tốn bao nhiêu CPU, độ trễ bao nhiêu ở cùng tải.

## Cấu hình

- A0: ACME, không luật fabric. A3: ACME, có luật fabric (như B3). B3, P: CSE của bài, như loạt C, đo cùng loạt để so trong một loạt.
- ACME: ảnh docker.io/ankraft/acme-onem2m-cse ghim theo digest sha256:7efba43c... (thẻ latest, cập nhật 2026-10-12), IN-CSE id-in, cse-in, dữ liệu trong bộ nhớ, nhật ký mức error, 1 lõi (như cse-mono), pod ở node1. Phiên bản đọc từ nhật ký khởi động, ghi ở acme-dau.log mỗi lượt.
- Năm Service regsec, subnot, dmr, dmg, misc giữ NodePort 30081 tới 30085; lượt ACME chỉ đổi selector và targetPort 8080. Bộ tải, tốc độ, phần ấm 60s gấp bốn, đo 180s, rút thông báo tối đa 600s, điều kiện máy (performance, C1E, C3, C6 tắt): như loạt C.
- S1, S2 x A0, A3, B3, P, 5 vòng, xoay thứ tự kịch bản và cấu hình theo vòng (40 lượt).

## Khác với loạt C (phải nêu ở bài)

- ACME chỉ có một cổng HTTP, nên năm cổng của bộ tải tới cùng một tiến trình; phân lớp vẫn theo cổng đích trên N6 như B3.
- ACME không có /metrics, nên CPU của ACME chỉ lấy theo cgroup của pod (số chính ở mọi cấu hình).
- ACME là Python, CSE của bài là Node.js. So sánh là giữa hai bản cài, không phải giữa hai thiết kế.

## Tiêu chí loại lượt

Như loạt C: loại và chạy lại ngay (tối đa 3 lần) khi một tenant có AE, CNT hoặc SUB không trả 201, hoặc lượt dừng vì lỗi kỹ thuật (CSE không trả 200, pod không ở node1, UE chưa gắn, bộ tải thoát lỗi, quá 2400s). Độ trễ, tỉ lệ lỗi, CPU, số lần ACME khởi động lại không được xét. Lượt hỏng giữ nguyên, đuôi -hong-k. Lượt chồng thời gian với apt-daily hoặc apt-daily-upgrade (nhật ký systemd) bị loại và đo bù; lượt gốc vẫn giữ và công khai. Ba lượt liền không đo được thì dừng cả chuỗi và trả máy.

## Báo ở bài

Bảng như Bảng VII cho tenant khác (REG, CIN, NOTIFY p95, p99, tỉ lệ vi phạm), CPU theo cgroup ở S1, số thông báo chưa tới. Trung bình theo lượt, khoảng tin cậy bootstrap 95%. Kết quả nào cũng báo; không chọn lượt theo kết quả.

## Thử bằng quyền thường

thu.sh gọi thẳng NodePort, không UE, không tc, lượt ngắn. Số đo không dùng.
