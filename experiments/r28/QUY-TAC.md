# R28 của bài 3: ba phép đo bảo mật; quy tắc viết trước khi đo (2026-12-03)

- Lý do: phản biện 1 ý 1 và phản biện 2 ý 8. Mục IV-H của bản nháp 6.4 nêu ba đe doạ nhưng chưa có số đo (chỗ chờ CHO-DO-R28A, B, C và CHO-R28-N6-TOI-CONG-NOI-BO).
- Mã CSE csf-cse-r28.js: bản csf-cse-sm2.js của R21 thêm ba biến môi trường, mặc định giữ nguyên hành vi cũ.
  - ACCESS_TTL: thời hạn đệm quyết định Access (giây, mặc định 30).
  - POLICY_DROP=1: REGSEC không gửi Policy khi AE huỷ đăng ký, giả lập thông điệp bị mất.
  - CSF_TLS=1: đường đóng khung chạy TLS hai chiều. Mỗi CNF có chứng chỉ riêng (CN là vai trò, khoá EC P-256, CA riêng của loạt), bên nhận bắt buộc chứng chỉ của bên gọi và từ chối kết nối không có chứng chỉ. Chưa kiểm vai trò nào được gọi nguyên hàm nào.
- Điều kiện máy như R21: performance, C1E, C3, C6 tắt, ấm 60s, đo 180s, 4 tenant, fabric bật (policer lớp 0 64kb/s mỗi tenant).
- Mọi lượt dùng bản gộp Q (REGSEC, DMRSUB, DMG, MISC ở node1) với giao diện CSF đóng khung, vì bài đề xuất bản này.

## Phần 1: S1, 20 lượt

- N: đối chứng, đệm 30s, không TLS.
- F (R28A): như N; từ giây 20 tới giây 180, ue-t3 mở 4 kết nối TCP tới cổng REGSEC (NodePort 30081) và gửi liên tục yêu cầu POST thân 1MiB rác. t3 vẫn chạy tải danh định của nó.
- T (R28C): như N, đường đóng khung chạy TLS hai chiều.
- K (R28B, chi phí): như N, đệm 5s.
- 5 vòng, mỗi vòng đủ bốn ô, xoay thứ tự.
- Đại lượng: CIN, RET, REG, DIS, NOTIFY p50, p95, p99 của t0 tới t2 (ở F, tách riêng t3); CPU của mỗi CNF trong cửa sổ đo (cpu_ms sau trừ trước); số lời gọi access tới REGSEC; ở F: byte qua và byte bị bỏ ở policer lớp 0 của t3 (tcstat), số byte lu.js đẩy vào socket.

## Phần 2: cửa sổ sau thu hồi, 80 lần

- Không tải nền, tc tắt, thu-hoi.js chạy trên máy lab gọi thẳng NodePort (không qua UE, vì phép đo không phụ thuộc đường vô tuyến).
- Mỗi lần: đăng ký AE, tạo container, ghi CIN mỗi 20ms bằng chính AE; sau khoảng đều ngẫu nhiên trong [1, TTL + 1] giây, CAdmin huỷ đăng ký AE; ghi tiếp tới khi 5 lần liền lỗi hoặc quá TTL + 5 giây.
- Cửa sổ = thời điểm gửi của lần ghi thành công cuối trừ thời điểm nhận trả lời DELETE.
- Bốn điều kiện, mỗi điều kiện 20 lần: Policy giao hoặc mất, đệm 30s hoặc 5s.

## Dự đoán, ghi trước khi đo

- F: p95 và p99 của t0 tới t2 lệch so với N không quá khoảng dao động giữa các vòng của N; byte qua policer lớp 0 của t3 không quá 64kb/s cộng phần burst; thao tác REG của chính t3 chậm đi hoặc lỗi.
- T: CPU của REGSEC và DMRSUB tăng vài phần trăm; p95 của CIN tăng dưới 0,1ms vì kết nối giữ lâu, chỉ bắt tay một lần.
- K: số lời gọi access tăng khoảng 6 lần; CPU của REGSEC tăng ít; độ trễ không đổi rõ.
- Thu hồi: Policy giao thì cửa sổ bằng 0 ở mọi lần. Policy mất thì cửa sổ nằm trong [0, TTL], trung bình khoảng TTL/2.

## Loại và chạy lại

- Chạy lại (tối đa 3 lần) chỉ khi: thiết lập tenant không đủ 201, hoặc lỗi kỹ thuật (CSE không trả 200, pod sai node, UE chưa gắn, bộ tải thoát lỗi, quá 1200s, TLS không đúng điều kiện: ở T REGSEC phải thấy DMRSUB đã xác thực, ở N, F, K thì không). Kết quả đo không được xét. Lượt hỏng giữ lại với đuôi -hong-k.
- Không chạy chồng giờ apt của lab. Xong chuỗi: gỡ tc, trả điều kiện máy, xoá Secret TLS (nhãn r28=tls), trả dịch vụ oneM2M.

## Lượt thử bằng quyền thường (2026-12-03, trước khi đo, không tính)

- thu.sh: bản gộp Q, đóng khung, TLS hai chiều, đệm 5s, Policy mất rồi giao, 2 lần mỗi điều kiện; khôi phục cse-mono và xoá Secret xong.
- TLS có hiệu lực: REGSEC thấy DMRSUB, DMRSUB thấy REGSEC, đều qua chứng chỉ đã xác thực. Bên gọi không có chứng chỉ bị từ chối (thử trên Mac, lỗi certificate required).
- Policy mất: cửa sổ 997ms và 2491ms, đúng phần còn lại của thời hạn đệm. Policy giao: 81ms và 0ms. Lời gọi Policy đầu tiên tới mỗi CNF mất khoảng 100 tới 160ms vì phải mở kết nối (có bắt tay TLS).
- Sửa dự đoán sau lượt thử (ghi rõ là sau lượt thử): khi Policy giao, cửa sổ không bằng 0 mà bằng thời gian Policy tới DMRSUB, cỡ vài chục tới vài trăm mili giây. Phần 2 chạy không TLS.
