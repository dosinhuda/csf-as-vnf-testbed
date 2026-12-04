# R26 của bài 3: lỗi một CNF khi đang tải, quy tắc viết trước khi đo (2026-12-02)

- Lý do: phản biện 2, ý 6 hỏi lỗi DMR, SUBNOT, REGSEC khi đang tải. S7 cũ chỉ gây lỗi DMG (tách) và cả tiến trình (mono).
- Sáu cấu hình: B3 (cả CSE), P với lỗi REGSEC, SUBNOT, DMR, DMG, và Q với lỗi DMRSUB. Mã CSE là bản chuyển hai pha (csf-cse-sm2.js), giống mọi pod.
- Điều kiện máy như loạt C (performance, C1E, C3, C6 tắt), mọi pod ở node1, ấm CSE 60s, đo 180s, tải danh định 4 tenant như S7. Ở giây 60 tiến trình của CNF bị dừng bằng process.abort; Kubernetes khởi động lại container trong cùng pod, journal nằm trong emptyDir. 5 vòng, xoay thứ tự: 30 lượt.
- Đại lượng, tính từ lúc gây lỗi tới hết lượt: yêu cầu lỗi theo thao tác; khoảng trống dài nhất giữa hai lần tạo thành công; thời gian CNF trả lời lại; số lần khởi động lại của mọi pod; thông báo thiếu (CIN 201 không có NOTIFY); bản ghi đã trả 201 không có trong journal cuối; độ trễ lớn nhất. Cửa sổ 30s sau lỗi cũng tính để so với S7 cũ, nhưng số chính là tới hết lượt.
- Loại và chạy lại (tối đa 3 lần) chỉ khi: thiết lập tenant không đủ 201, hoặc lỗi kỹ thuật (CSE không trả 200, pod sai node, UE chưa gắn, bộ tải thoát lỗi, quá 900s, CNF không trả lời lại trong 60s). Yêu cầu lỗi, mất ghi, mất thông báo, độ trễ không được xét. Mọi lượt hỏng giữ lại với đuôi -hong-k và công khai.
- Không chạy chồng giờ apt của lab; lượt chồng thì loại và đo bù như loạt C.
