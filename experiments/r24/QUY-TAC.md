# R24 của bài 3: lỗi monolith một pod và monolith dự phòng nóng, quy tắc viết trước khi đo (2026-12-02)

- Lý do: phản biện 2, ý 4 đề nghị so S7 với một monolith có bản sao. R26 đã có lỗi từng CNF của CSE tách.
- Hai cấu hình: B3 (một pod cse-mono, như R26) và B3s (hai pod cse-a, cse-b trên node1; pod dự phòng chép journal của pod chủ mỗi 100 ms, lên làm chủ sau 3 lần liền không lấy được; readiness trên cổng Mca nên Service chỉ đưa tải tới pod chủ). Mã csf-cse-r24.js (bản chuyển hai pha cộng chế độ dự phòng), manifest cse-ha.sh.
- Điều kiện như R26: performance, C1E, C3, C6 tắt, mọi pod ở node1, ấm 60s, đo 180s, tải danh định 4 tenant, fabric B3. Ở giây 60 tiến trình của pod chủ bị process.abort. 5 vòng, xoay thứ tự: 10 lượt.
- Đại lượng, từ lúc gây lỗi tới hết lượt: yêu cầu lỗi theo thao tác; khoảng trống dài nhất giữa hai lần tạo thành công; thời gian Mca trả lời lại qua Service dmr; số lần khởi động lại; thông báo thiếu; bản ghi đã trả 201 không có trong journal của pod đang làm chủ lúc cuối; độ trễ lớn nhất.
- Sao chép không đồng bộ: ghi trong khoảng 100 ms cuối trước lỗi có thể mất. Điều này được nêu ở bài dù kết quả ra sao.
- Loại và chạy lại (tối đa 3 lần) chỉ khi: thiết lập tenant không đủ 201, hoặc lỗi kỹ thuật (CSE không trả 200, pod sai node, UE chưa gắn, bộ tải thoát lỗi, quá 900s, không thấy pod chủ, Mca không trả lời lại trong 60s). Yêu cầu lỗi, mất ghi, mất thông báo, độ trễ không được xét. Lượt hỏng giữ lại với đuôi -hong-k và công khai.
- Không chạy chồng giờ apt của lab; lượt chồng thì loại và đo bù.
