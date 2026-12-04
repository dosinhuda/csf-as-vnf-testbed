# Loạt R12 của bài 3 (CHO-R12): S1 với 32 và 64 tenant. Quy tắc viết trước khi đo (2026-12-03)

## Mục đích

Phản biện 1 (ý 2) đề nghị kiểm mô hình trên 16 tenant. Hình 6 dự báo ở tải danh định mỗi tenant, với policer mặc định và hạn mức của testbed: B3 giữ NOTIFY p95 6.6ms tới 128 tenant; P giữ trong 7.1ms tới 32 tenant; ở 64 tenant SUBNOT và DMR chạm hạn mức 0.3 lõi, 27.5% thông báo và 1.3% lần tạo trễ quá SLO. Loạt này đo các điểm đó trên testbed.

## Cấu hình

- S1, tải danh định mỗi tenant (CIN 3, RET 1.2, REG 0.5, DIS 0.1 mỗi giây), mỗi tenant một UE: ue-t0 tới ue-t3 và ue-x4 tới ue-x63 (IMSI 7504 tới 7563, đã có trong SD-Core, không sửa lõi). Luật fabric bật cho đủ số tenant của lượt (tc-fabric2.sh TENANTS=N).
- B3 và P ở 4, 16, 32, 64 tenant. Q (gộp DMR và SUBNOT, 0.6 lõi) chỉ ở 64 tenant, để kiểm câu "gộp sẽ dời giới hạn". 5 vòng, số tenant xoay theo vòng (45 lượt).
- Hạn mức như loạt C: cse-mono 1 lõi; REGSEC 200m, SUBNOT 300m, DMR 300m, DMG 100m, MISC 100m. Ấm 60s gấp bốn bằng bốn tenant riêng, đo 180s, rút thông báo tối đa 600s, điều kiện máy (performance, C1E, C3, C6 tắt) như loạt C.
- UE dựng một lần đầu chuỗi và gỡ khi trả máy. Lượt 4 và 16 tenant dùng cùng UE với lượt 64, các UE thừa đứng yên.

## So với mô hình

Mô hình hiệu chỉnh trên loạt hai, có độ trễ tuyệt đối khác loạt điều kiện cố định. Vì vậy so ba thứ, viết trước khi có số: (1) tỉ lệ p95 ở N tenant so với 4 tenant cùng cấu hình, đo với mô hình; (2) tỉ lệ thông báo và lần tạo trễ quá SLO ở 64 tenant, đo với mô hình; (3) số lần bị bóp CPU (nr_throttled) của SUBNOT và DMR. Mô hình không chỉnh theo kết quả loạt này.

## Khác với loạt C (phải nêu ở bài)

- Bộ tải của mọi tenant, gNB, UPF và CSE chung một máy (như R2.7, R27 chưa làm). Ở 64 tenant có 64 tiến trình bộ tải.
- Số mục fabric tăng theo số tenant (11T + 6), lọc u32 duyệt tuần tự.

## Tiêu chí loại lượt

Như loạt C, áp cho N tenant: loại và chạy lại ngay (tối đa 3 lần) khi một tenant có AE, CNT hoặc SUB không trả 201, hoặc lượt dừng vì lỗi kỹ thuật (CSE không trả 200, pod không ở node1, UE chưa gắn, bộ tải thoát lỗi, quá 2400s). Độ trễ, tỉ lệ lỗi, CPU không được xét. Không dựng đủ 64 UE thì cả chuỗi không chạy. Lượt chồng thời gian với apt-daily hoặc apt-daily-upgrade bị loại và đo bù; lượt gốc giữ và công khai. Ba lượt liền không đo được thì dừng và trả máy.

## Thử bằng quyền thường

thu.sh gọi thẳng NodePort, không UE, không tc, lượt ngắn Q và P với 64 tenant, B3 với 16. Số đo không dùng. Chạy sau khi R13 trả máy.
