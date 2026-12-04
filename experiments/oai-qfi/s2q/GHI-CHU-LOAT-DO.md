# Ghi chú loạt đo S2 với QER (đã xong 2026-11-30)

Bắt đầu 2026-11-30 trên lab2 (`~/qfi-thu/s2q/chinh.sh`, nhật ký `results/chinh.log`, dòng cuối là XONGCHINH khi xong), khoảng 9 giờ. 120 lần chạy 4 UE (N, F, U; mono, split; S1, S2; 10 vòng) và 20 lần 16 UE (S2, F, U, mono, split, 5 vòng). Bỏ kết quả lần nào có CSE chưa dựng lại. N: không luật; F: tc như bài; U: QER trong UPF và tc ba lớp ưu tiên.

Khác với tc của bài: ở U, cổng 30081 và 30082 (lớp 0) có QER riêng 64kb/s cho mỗi cổng, còn tc dùng chung một policer 64kb/s; qos_burst_ms 500 để lớp 2 có 3kB; các vùng chứa CNF dùng chung một không gian mạng (127.0.0.1), không qua mạng của Kubernetes.

Đã xong, kết quả ở GHI-CHEP.md và tonghop.txt.

Lỗi phát hiện ngày 2026-11-30: trong lib.sh, tcset gán biến toàn cục r, đè số vòng, nên U ở các vòng lẻ (4 UE) và mọi vòng 16 UE ghi vào nhãn r16 và đè nhau. Mất U 4 UE vòng 1, 3, 5, 7 và U 16 UE vòng 1, 2. Các lượt U còn giữ: thư mục nhãn r16 của 4 UE là vòng 9; bản chép theo giờ nằm ở luu/ (giu.sh). Lỗi chỉ làm sai tên và ghi đè, không đổi luật tc hay tải. Đo bù bằng bu.sh và lib2.sh: 4 UE vòng 11 tới 14 đủ N, F, U; 16 UE vòng 6, 7 F và U. Chỉ tổng hợp các vòng có đủ ba cấu hình (4 UE: 2, 4, 6, 8, 9, 10 và 11 tới 14; 16 UE: 3, 4, 5 và 6, 7).
