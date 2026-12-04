# SM đo lại của bài 3: quy tắc viết trước khi đo (2026-12-02)

- Lý do: SM cũ mất bản ghi đã trả 201 và mất thông báo. Hai mã: v1 chép một lần (mã đã đo), v2 chuyển hai pha. Cả hai chạy khi pod ở node2 có tuyến tới UE, để tách lỗi tuyến khỏi lỗi của mã.
- Bốn cấu hình B3, P-dmr, P-misc, Q-dmrsub, hai mã, 5 vòng, xoay thứ tự: 40 lượt. Điều kiện máy lab như loạt C (performance, C1E, C3, C6 tắt), ấm CSE 60s, đo 120s, chuyển sang node2 ở giây 60.
- Đại lượng, tính tới hết lượt: yêu cầu lỗi sau lúc chuyển, số 201 không có trong journal cuối của pod mới, rn trùng, thông báo thiếu, độ trễ lớn nhất, thời gian giữ yêu cầu (hold_ms), thời gian sẵn sàng.
- Loại và chạy lại (tối đa 3 lần) chỉ khi: thiết lập tenant không đủ 201, hoặc lỗi kỹ thuật (CSE không trả 200, pod sai node lúc đầu hay lúc cuối, UE chưa gắn, bộ tải thoát lỗi, quá 900s, rollout quá hạn). Yêu cầu lỗi, mất ghi, mất thông báo, độ trễ không được xét. Handoff thất bại làm rollout quá hạn là kết quả của mã, được nêu ở bài. Mọi lượt hỏng giữ lại với đuôi -hong-k và công khai.
- Hai loạt SM (cũ, mới) để riêng. Bài nêu cả hai dù kết quả ra sao.
- Không chạy chồng giờ apt của lab; lượt chồng thì loại và đo bù như loạt C.
