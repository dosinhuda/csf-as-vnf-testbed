// SPDX-License-Identifier: AGPL-3.0-or-later
// Nội dung bộ slide bài báo 3 bản 4.0 trên mẫu Trường ĐH Nguyễn Tất Thành (nttu-deck.js).
// Hộp: [x, y, rộng, cao] theo inch trên trang 13.333 x 7.5 in; vùng thân bài từ y = 1.0 đến 6.9.
'use strict';
const path = require('path');
const F = f => path.join(__dirname, '..', 'results', 'fig-v4', f);
const L = (t, lvl = 0) => ({ t, lvl });

module.exports = {
  footer: 'CSF-as-VNF: tách CSE oneM2M theo nhóm CSF trên SD-Core',
  cover: {
    layoutText: [['BÁO CÁO TẠI HỘI ĐỒNG ĐÁNH GIÁ', 'BÁO CÁO KẾT QUẢ NGHIÊN CỨU'], ['LUẬN ÁN TIẾN SĨ CÔNG NGHỆ THÔNG TIN', ''], ['NGƯỜI HƯỚNG DẪN KHOA HỌC', '']],
    slideText: [['HỌ TÊN HỌC VIÊN', 'TS. ĐỖ SÍNH'],
      ['TÊN ĐỀ TÀI LUẬN ÁN TIẾN SĨ CÔNG NGHỆ THÔNG TIN', 'CSF-AS-VNF: ẢO HOÁ CÁC CHỨC NĂNG DỊCH VỤ CHUNG ONEM2M VÀ QUẢN LÝ QOS THEO BẢNG LUỒNG TRÊN SD-CORE'],
      ['TP. HỒ CHÍ MÌNH, NGÀY .. THÁNG .. NĂM 20..', 'TP. HỒ CHÍ MINH, 28/10/2026']],
    drop: ['HỌC HÀM, HỌC VỊ HỌ TÊN NGƯỜI HƯỚNG DẪN'],
  },
  closing: {
    layoutText: [['BÁO CÁO LUẬN ÁN TIẾN SĨ CÔNG NGHỆ THÔNG TIN', 'BÁO CÁO KẾT QUẢ NGHIÊN CỨU']],
    slideText: [['TP. HỒ CHÍ MINH, NGÀY .. THÁNG .. NĂM..', 'TP. HỒ CHÍ MINH, 28/10/2026']],
  },
  slides: [
    { title: 'Bối cảnh và vấn đề', blocks: [{ box: [0.3, 1.05, 12.6, 5.8], text: [
      L('CSE của oneM2M đã chạy trên hạ tầng biên ảo hoá, nhưng vẫn được triển khai thành một khối'),
      L('Mạng 5G chỉ thấy một luồng CSE, không tách được đăng ký và thông báo khỏi dữ liệu lớn và cập nhật phần mềm', 1),
      L('Nhiều tenant dùng chung một dịch vụ; oneM2M chưa có ánh xạ từ tenant sang slice 5G'),
      L('TS-0001 cho phép một CSE chỉ chứa một phần các CSF, nhưng ghi rõ "how these interactions take place are not specified"'),
      L('Câu hỏi nghiên cứu'),
      L('Tách CSE theo nhóm CSF thì mạng nhận ra lớp của luồng bằng cách nào?', 1),
      L('Các CSF đã tách trao đổi trạng thái với nhau qua giao diện nào, tốn bao nhiêu?', 1),
      L('Luật PFCP và luật fabric sinh ra sao để số luật vừa với bảng của UPF và switch?', 1),
    ] }] },
    { title: 'Đóng góp của bài báo', blocks: [{ box: [0.3, 1.05, 12.6, 5.8], text: [
      L('Kiến trúc tách CSE thành các CNF theo nhóm CSF, giữ nguyên điểm tham chiếu Mca và Mcc'),
      L('Ánh xạ tenant qua các lớp: service subscriber, slice và DNN, UPF, VNI trên N6, các CNF phục vụ tenant', 1),
      L('Algorithm 1 gộp luật theo lớp QoS: số luật giảm n/K lần, 4.25 lần với 17 CSF và 4 lớp'),
      L('Giao diện giữa các CSF gồm 6 primitive, đã cài đặt trong CSE tách và đề xuất cho oneM2M'),
      L('Đánh giá trên testbed SD-Core với 4 tenant, 5 kịch bản, 5 lần chạy mỗi cấu hình'),
      L('Mô hình mô phỏng sự kiện rời rạc được hiệu chỉnh bằng số đo của testbed'),
    ] }] },
    { title: 'Kiến trúc CSF-as-VNF', blocks: [{ box: [0.4, 1.0, 12.5, 5.95], image: F('fig1-architecture.png') }] },
    { title: 'Nhóm CSF và lớp QoS', blocks: [
      { box: [0.6, 1.2, 12.1, 3.4], colW: [1.3, 3.2, 1.0, 3.6], sz: 1600, rowH: 0.55, table: [
        ['CNF', 'CSF', 'Lớp', 'Luật chính'],
        ['REGSEC', 'Registration, Security', '0', 'QER ưu tiên cao, hàng đợi ưu tiên'],
        ['SUBNOT', 'Subscription and Notification', '0', 'Meter theo tenant, hàng đợi ưu tiên'],
        ['DMR', 'Data Management and Repository', '2', 'QER GBR/MBR theo SLA của tenant'],
        ['DMG', 'Device Management', '3', 'Giới hạn tốc độ, lớp nền'],
        ['MISC', 'Discovery, CMDH và các CSF khác', '1', 'Theo chính sách'],
      ] },
      { box: [0.6, 4.95, 12.1, 1.8], text: [
        L('Mạng nhận ra lớp qua cổng riêng của mỗi CNF; thông báo nhận ra qua cổng đích tới AE và được xếp vào lớp 0'),
        L('Lớp quan trọng có hạn mức riêng; lớp nền có thể dùng chung giữa các tenant'),
      ] },
    ] },
    { title: 'Algorithm 1 và số luật', blocks: [
      { box: [0.3, 1.05, 6.6, 5.8], sz0: 2000, sz1: 1700, text: [
        L('Cấu hình theo từng CSF: 2Tn PDR, Tn QER, Tn mục fabric'),
        L('Gộp theo lớp: 2TK PDR, TK QER, TK mục fabric'),
        L('Hệ số giảm n/K, không phụ thuộc số tenant T', 1),
        L('T = 128: 4352 PDR so với 1024 PDR'),
        L('Đo trên testbed (S5): cài 1414 mục tc cho 128 tenant'),
        L('Từng lệnh một: 3.68s, khoảng 2.6ms mỗi mục', 1),
        L('Một lô tc -batch: 35ms', 1),
        L('UPF của SD-Core 5.0 cấp TEID riêng cho mỗi PDR đường lên, nên QER theo lớp phải đặt ở fabric'),
      ] },
      { box: [7.1, 1.3, 5.9, 4.6], image: F('fig6-s5-rules.png') },
    ] },
    { title: 'Giao diện giữa các CSF (đề xuất)', blocks: [
      { box: [0.4, 1.1, 12.5, 4.3], colW: [1.1, 2.6, 4.4, 2.9], sz: 1300, rowH: 0.56, table: [
        ['Primitive', 'Từ, tới', 'Nội dung', 'Dùng cho'],
        ['Access', 'CSF bất kỳ, Security', 'originator, thao tác, đích; trả về quyết định và thời hạn', 'Kiểm tra quyền, lưu đệm 30s'],
        ['Policy', 'Security, mọi CSF', 'AE và thay đổi', 'Xoá đệm khi AE huỷ đăng ký'],
        ['Event', 'CSF giữ tài nguyên, SUBNOT', 'định danh, cha, loại, thao tác, biểu diễn, mã sự kiện, thời điểm', 'Gửi thông báo'],
        ['Query', 'Discovery, CSF giữ tài nguyên', 'gốc, bộ lọc (loại, giới hạn); trả về danh sách', 'Discovery'],
        ['Get', 'CSF bất kỳ, CSF giữ tài nguyên', 'định danh tài nguyên; trả về biểu diễn', 'Kiểm tra đích của subscription'],
        ['Entity', 'CSF bất kỳ, Registration', 'định danh AE; trả về AE-ID và điểm truy cập', 'Tìm đích của thông báo'],
      ] },
      { box: [0.4, 5.45, 12.5, 1.4], sz0: 1800, text: [
        L('Mọi thông điệp mang tenant, để đo và cô lập theo tenant như lưu lượng Mca'),
        L('Sự kiện gửi sau khi đã trả lời AE; mã sự kiện cho phép loại bản trùng khi gửi ít nhất một lần'),
      ] },
    ] },
    { title: 'Mô phỏng: kết quả chính', blocks: [
      { box: [0.3, 1.0, 6.3, 4.5], image: F('fig2-s2-flood.png') },
      { box: [6.75, 1.0, 6.3, 4.5], image: F('fig3-s3-update.png') },
      { box: [0.4, 5.6, 12.5, 1.3], sz0: 1800, text: [
        L('S2 (một tenant gửi dồn): P giữ REG p99 của tenant khác ở 25.0ms; B0 và B2 khoảng 410ms'),
        L('S3 (cập nhật phần mềm): P giữ NOTIFY p95 ở 15.8ms cho mọi tenant; đổi lại thời gian tải tăng từ 17.5s lên 38.6s'),
      ] },
    ] },
    { title: 'Testbed giai đoạn 2: CSE tách thành 5 CNF', blocks: [{ box: [0.3, 1.05, 12.6, 5.8], sz0: 2000, sz1: 1800, text: [
      L('Máy chủ Xeon E5-2680 v4, Kubernetes RKE2 v1.36.4, SD-Core 5.0.0, gNB UERANSIM v3.2.7, 4 UE (mỗi tenant một UE)'),
      L('CSE viết bằng Node.js, cùng một mã chạy theo hai cách'),
      L('mono: một tiến trình, lời gọi giữa các CSF là gọi hàm', 1),
      L('split: 5 CNF, lời gọi đi qua giao diện CSF (HTTP, JSON)', 1),
      L('Ngân sách CPU 1 lõi: REGSEC 0.2, SUBNOT 0.3, DMR 0.3, DMG 0.1, MISC 0.1 lõi'),
      L('Fabric trên giao diện N6: đường chung 20Mb/s, 3 lớp ưu tiên, DMG giới hạn 4Mb/s mỗi tenant, 16 policer đường lên'),
      L('Cấu hình: B0 (mono, không QoS), B2 (split, không QoS), P (split, có luật fabric)'),
      L('5 lần chạy 60s cho mỗi cấu hình và kịch bản, xen kẽ cấu hình, CSE mới cho mỗi lần chạy'),
    ] }] },
    { title: 'Chi phí của việc tách CSE', blocks: [
      { box: [0.6, 1.15, 12.1, 3.0], colW: [3.2, 1.5, 4.4], sz: 1600, rowH: 0.5, align: 'ctr', table: [
        ['Thao tác', 'mono (ms)', 'split (ms)'],
        ['REG', '0.34', '0.67 (REGSEC)'],
        ['CIN có thông báo', '0.72', '1.24 (DMR) + 1.40 (SUBNOT)'],
        ['RET', '0.21', '0.32 (DMR)'],
        ['DIS', '0.23', '2.27 (MISC) + 0.56 (DMR)'],
      ] },
      { box: [0.6, 4.4, 12.1, 2.45], sz0: 1900, sz1: 1700, text: [
        L('Thời gian CPU mỗi thao tác, một máy khách vòng kín trên máy chủ'),
        L('CIN có thông báo tốn gấp 3.7 lần khi tách; DIS tốn gấp 12 lần', 1),
        L('Phần chênh chủ yếu là sự kiện gửi từ DMR sang SUBNOT qua HTTP', 1),
        L('Độ trễ: tách CSE làm NOTIFY p50 tăng từ 3.0ms lên 4.0ms ở tải CIN gấp 4; CIN không đổi (2.0ms)'),
      ] },
    ] },
    { title: 'S2 và S3 trên testbed', blocks: [
      { box: [0.25, 1.0, 6.9, 4.6], image: F('fig8-testbed2-s2s3.png') },
      { box: [7.35, 1.05, 5.65, 5.8], sz0: 1800, sz1: 1600, text: [
        L('S2: tenant 0 thêm 16 luồng tạo CIN vòng kín'),
        L('B0: mọi thao tác của tenant khác lên khoảng 52ms', 1),
        L('B2: REG giữ 2.5ms, nhưng DMR và SUBNOT bão hoà, NOTIFY p95 lên 10.5s', 1),
        L('P: policer giữ tenant 0 ở 9.5 CIN/s, tenant khác như tải danh định', 1),
        L('S3: tenant 0 và 1 tải 20 ảnh 1MiB'),
        L('NOTIFY p95: 92ms (B0), 116ms (B2), 6.4ms (P)', 1),
        L('Thời gian tải: 22.1s, 20.8s, 72.8s', 1),
      ] },
      { box: [0.4, 5.75, 6.7, 1.1], sz0: 1500, text: [{ t: 'Độ trễ của các tenant khác, trung bình 5 lần chạy, thanh sai số là khoảng tin cậy 95%', nobullet: true, sz: 1400 }] },
    ] },
    { title: 'S4: tải CIN tăng 25 lần và tăng CPU tại chỗ', blocks: [
      { box: [0.25, 1.0, 6.9, 4.7], image: F('fig9-testbed2-s4.png') },
      { box: [7.35, 1.05, 5.65, 5.8], sz0: 1800, sz1: 1600, text: [
        L('B0 (mono, 1 lõi) hấp thụ trọn đợt tải: không CIN nào vi phạm'),
        L('B2, P: bộ điều khiển đọc p95 của từng CNF mỗi giây, tăng giới hạn CPU lên 1 lõi'),
        L('API trả về sau 95ms, hạn mức mới có hiệu lực sau 326ms (302ms đến 372ms)', 1),
        L('Vẫn vi phạm SLO: 26.6% (B2), 30.5% (P) số CIN và khoảng 45% thông báo'),
        L('Nghẽn nằm ở hàng sự kiện chờ rời DMR, chỉ số p95 của DMR không thấy', 1),
      ] },
    ] },
    { title: 'Hiệu chỉnh mô hình bằng số đo', blocks: [
      { box: [0.3, 1.0, 5.6, 5.85], image: F('fig10-calibration.png') },
      { box: [6.2, 1.05, 6.8, 5.8], sz0: 1800, sz1: 1600, text: [
        L('Tham số lấy từ testbed'),
        L('Trễ một chiều UE tới CSE 1.09ms; thời gian CPU mỗi thao tác của mono và split', 1),
        L('Hạn mức CPU theo chu kỳ 100ms như CFS của Linux; S2 dùng 16 luồng vòng kín', 1),
        L('Kết quả: 77 phép so sánh p50, p95 và thời gian tải'),
        L('Sai số tuyệt đối trung vị 14.5% (p50), 18.1% (p95); 52/77 giá trị lệch dưới 25%', 1),
        L('Còn lệch: S2-B0 chỉ bằng khoảng một nửa; p95 của S3-B0, S3-B2 cao gấp 3 do cách mô hình tải phần mềm', 1),
        L('Mô hình giữ đúng thứ tự giữa các cấu hình ở mọi kịch bản'),
      ] },
    ] },
    { title: 'Thảo luận và đề xuất cho oneM2M', blocks: [{ box: [0.3, 1.05, 12.6, 5.8], sz0: 2000, sz1: 1800, text: [
      L('Lớp của luồng phải do mạng quyết định; chỉ tách CSE thì chỉ bảo vệ được CSF có hạn mức CPU riêng'),
      L('Tách CSE tốn CPU gấp 3.7 lần mỗi CIN có thông báo'),
      L('Hướng giảm: mã hoá nhị phân, gộp sự kiện, bộ nhớ chung giữa các CNF trên cùng nút', 1),
      L('Bộ điều khiển cần theo dõi hàng sự kiện đi ra, không chỉ độ trễ của từng CNF'),
      L('Đề xuất cho oneM2M: định nghĩa 6 primitive như thao tác trừu tượng, binding dùng lại TS-0004'),
      L('Cần quy định thêm: CSF nào được gọi primitive nào, gửi sự kiện ít nhất một lần có mã, thứ tự sự kiện theo tài nguyên', 1),
      L('Giới hạn: một máy chủ, một gNB giả lập, 4 tenant, lần chạy 60s; CSE chỉ hỗ trợ các loại tài nguyên mà tải cần'),
    ] }] },
    { title: 'Kết luận và hướng tiếp theo', blocks: [{ box: [0.3, 1.05, 12.6, 5.8], sz0: 2000, sz1: 1800, text: [
      L('Tách mã CSF thành 5 CNF trao đổi qua 6 primitive, đề xuất làm giao diện giữa các CSF'),
      L('Với luật fabric, NOTIFY p95 của tenant khác giữ 6.6ms khi một tenant gửi dồn'),
      L('Chỉ tách CSE: 10.5s; CSE nguyên khối: 212ms', 1),
      L('Khi cập nhật phần mềm hàng loạt: 6.4ms thay vì 92ms; thời gian tải dài gấp 3.3 lần'),
      L('Chi phí: CPU gấp 3.7 lần mỗi CIN có thông báo; phản ứng với đợt tải kém hơn CSE nguyên khối'),
      L('Mô hình hiệu chỉnh dự báo p50 với sai số trung vị 14.5%'),
      L('Tiếp theo: mã hoá giao diện rẻ hơn, bộ điều khiển theo dõi hàng sự kiện, thử trên nhiều máy chủ, gửi đề xuất tới oneM2M'),
    ] }] },
  ],
};
