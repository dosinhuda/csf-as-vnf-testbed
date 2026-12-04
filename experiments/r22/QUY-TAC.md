# R22 của bài 3: chia lại quota giữa DMR và SUBNOT, quy tắc viết trước khi đo (2026-12-02)

- Lý do: phản biện 2, ý 2 đề nghị đánh giá việc chia lại quota động giữa DMR và SUBNOT. Bảng quota cho thấy S4 cần thêm cho DMR, S6 cần thêm cho SUBNOT.
- Bộ điều khiển ctrl-r22.js: mỗi 0,5s đọc cgroup của hai pod (CPU dùng u, tỉ lệ chu kỳ bị bóp θ), nhu cầu d = u·(1+θ) làm trơn α = 0,5, quota q = 0,6·d/(d_dmr+d_subnot) kẹp [0,1; 0,5], bước 0,05; chỉ đổi khi có bên bị bóp ≥ 10% chu kỳ và cách lần đổi trước ≥ 1s; đổi bằng in-place resize. Ghi hàng đợi sự kiện của DMR để đối chiếu, không dùng để quyết định.
- Ba cấu hình: P (quota cố định 0,3 và 0,3), PC (P có bộ điều khiển), Q (gộp DMRSUB 0,6). Hai kịch bản: S4 (CIN nhân 25 từ giây 15 tới 45, policer đường lên nhân 30) và S6 (tenant 0 thêm 6 CIN/giây với 40 subscription từ giây 10, NOTIFY_FAIR=1). Mã CSE csf-cse-sm2.js. Bộ điều khiển cũ của S4 (tăng một CNF lên 1 lõi) không chạy ở loạt này.
- Điều kiện như R26: performance, C1E, C3, C6 tắt, mọi pod ở node1, ấm 60s, đo 180s, 4 tenant. 5 vòng, xoay thứ tự: 30 lượt.
- Đại lượng: S4, tỉ lệ vi phạm CIN và NOTIFY mọi tenant gửi trong giây 15 tới 60 và p95 CIN; S6, p95 CIN, RET, NOTIFY và tỉ lệ vi phạm NOTIFY của các tenant khác từ giây 15. Số lần đổi quota và quota theo thời gian.
- Loại và chạy lại (tối đa 3 lần) chỉ khi: thiết lập tenant không đủ 201, hoặc lỗi kỹ thuật (CSE không trả 200, pod sai node, UE chưa gắn, bộ tải hoặc bộ điều khiển thoát lỗi, quá 1200s). Kết quả đo không được xét. Lượt hỏng giữ lại với đuôi -hong-k và công khai.
- Không chạy chồng giờ apt của lab; lượt chồng thì loại và đo bù.
