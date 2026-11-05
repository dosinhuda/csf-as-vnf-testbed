# Bộ triển khai testbed thật cho CSF-as-VNF

Tình trạng: chưa chạy thử. Các script dưới đây được viết cho một máy Ubuntu 22.04 riêng, chưa được kiểm chứng trên máy thật. Kết quả hiện có trong bài báo là kết quả mô phỏng (thư mục `../sim`, `../results`).

## Yêu cầu phần cứng

- Một máy Ubuntu 22.04, tối thiểu 8 lõi, 32GB RAM, 100GB đĩa. Có thể dùng hai máy: một máy cho lõi 5G và CSE, một máy cho UERANSIM.
- Quyền sudo, kết nối Internet để tải ảnh container.

## Các bước

1. Cài lõi 5G và RAN mô phỏng bằng Aether OnRamp.
   - Tải mã: `git clone --recursive https://github.com/opennetworkinglab/aether-onramp.git`
   - Sửa `hosts.ini` và `vars/main.yml` theo địa chỉ máy.
   - Chạy lần lượt: `make aether-pingall`, `make aether-k8s-install`, `make aether-5gc-install`, `make aether-amp-install` (ROC), `make aether-ueransim-install`, `make aether-ueransim-run`.
   - Tên target thay đổi theo phiên bản OnRamp; đối chiếu với README của kho mã trước khi chạy.
2. Tạo bốn slice và bốn DNN (iot0 đến iot3) trong ROC, mỗi slice một nhóm thiết bị và một UPF. Ghi lại VNI hoặc VLAN của từng slice vào `controller/tenants.json` (theo mẫu `tenants.example.json`).
3. Dựng fabric mềm: chạy ONOS (`docker run -d --name onos -p 8181:8181 -p 6653:6653 onosproject/onos`), bật ứng dụng `org.onosproject.openflow`, rồi chạy `sudo fabric/ovs-queues.sh br-fabric <cổng-uplink> 20000000 <ONOS-IP>`.
4. Triển khai CSE tách theo CSF.
   - `kubectl create configmap csf-ingress-code -n onem2m --from-file=ingress/csf-ingress.js`
   - `CSE_IMAGE=<ảnh CSE> k8s/render.sh | kubectl apply -f -`
   - Giai đoạn 1 dùng năm bản CSE đầy đủ chung một kho dữ liệu, Ingress chia lưu lượng theo CSF đích. Như vậy đã kiểm được phần mạng (phân loại theo cổng và DSCP, PFCP, hàng đợi fabric). Tách mã CSF thật là gói công việc WP1.
5. Sinh và nạp rule: `node controller/csf-qos-controller.js controller/tenants.json out/ --apply`. File `out/roc-applications.json` nhập vào ROC (mỗi lớp QoS một application, endpoint là cổng CNF, kèm MBR). Kiểm tra lại tên trường theo phiên bản ROC.
6. Chạy tải trên máy UE, mỗi tenant một tiến trình gắn vào giao diện `uesimtun` của UE thuộc slice đó:
   `node loadgen/onem2m-loadgen.js --cse http://<IP-Ingress>:30080/cse-in --tenant t0 --bind <IP-uesimtun> --scenario S2 --dur 40 --out t0.csv`
7. Lặp lại cho bốn cấu hình: B0 (một CSE, không rule), B1 (CSE riêng mỗi tenant, chỉ AMBR theo slice), B2 (CNF tách CSF, không rule lớp), P (đầy đủ). Gom CSV và tính p50, p95, p99 như `sim/summary.js`.

## Ghi chép khi cài trên máy peterdoLAB (2026-10-26)

- Máy: Ubuntu 22.04.5, 28 lõi Xeon E5-2680 v4, 15GiB RAM, 210GB trống, IP 192.168.1.112 qua USB Wi-Fi. Cổng mạng dây `enp7s0` chưa cắm dây.
- Aether OnRamp tại commit `a3928d2` (2026-10-24): Kubernetes RKE2 v1.36.4, Helm v3.20.0, SD-Core chart 5.0.0. Ansible 2.10.8 cài từ apt.
- Bản OnRamp này không còn ROC. Phần AMP chỉ còn giám sát. Cấu hình slice và QoS đi qua webconsole của SD-Core, nên `controller/csf-qos-controller.js` cần thêm bộ xuất theo API của webconsole thay cho `roc-applications.json`.
- Vì Wi-Fi không dùng được cho macvlan, mạng access và core của UPF đặt trên card ảo `aether0` (10.250.0.1/24, tạo bằng NetworkManager). AMF và gNB của UERANSIM dùng địa chỉ 10.250.0.1. Lưu lượng UE ra Internet qua Wi-Fi nhờ NAT của OnRamp.
- `hosts.ini`: `node1 ansible_host=127.0.0.1 ansible_user=<user>`, bật `ueransim_nodes`, tắt `gnbsim_nodes`. `vars/main.yml` lấy từ `main-ueransim.yml`; bản gốc lưu ở `vars/main.yml.orig`.
- Đã xong: gói nền, Ansible, `make aether-pingall`, `make aether-k8s-install` (không lỗi).
- `make aether-5gc-install` cần thêm hai thứ trên Ubuntu Desktop: gói `ethtool`, và Ansible mới hơn bản apt (2.10.8 thiếu `kubernetes.core`). Đã cài `ansible` 10.x qua pipx (ansible-core 2.17.14) và `ansible-galaxy collection install -r requirements.yml`; PATH thêm `~/.local/bin`. Sau đó SD-Core chạy đủ 16 pod; mạng `access` 192.168.252.1 và `core` 192.168.250.1 nằm trên `aether0`.
- UERANSIM: chạy UE trong container dùng mạng host thì không có dữ liệu, vì địa chỉ UE (192.168.100.x) trở thành địa chỉ cục bộ của máy và kernel bỏ gói UE quay về từ UPF. Cách xử lý: giữ gNB trong container `ueransim` (mạng host), dừng `nr-ue` trong đó, chạy mỗi tenant một container UE riêng (`ue-t0` đến `ue-t3`, mạng docker `uenet` 10.252.0.0/24, IMSI 001010100007500 đến 7503, cấu hình ở `/opt/csf-testbed/ue/`). Trong mỗi UE thêm `ip route replace 192.168.250.0/24 dev uesimtun0`.
- Kiểm tra: UE t0 ping 8.8.8.8 qua 5G, 0% mất gói, RTT khoảng 30ms.
- CSE giai đoạn 1: `k8s/stage1.yaml` (ACME 2026.05.3, giới hạn 8 lõi) và `k8s/stage1-cnfs.sh` (năm CNF chuyển tiếp `csf-forward.js`, NodePort 30081 đến 30085, DSCP 46/46/18/8/26). UE gửi thẳng tới cổng của nhóm CSF tại 192.168.250.1, nên UPF phân loại được theo cổng.
- Kiểm tra đầu cuối: UE t0 tạo AE qua REGSEC (HTTP 201, 56,8ms) và đọc lại qua DMR (HTTP 200, 53,6ms).
- Giới hạn giai đoạn 1: toàn bộ xử lý CSF vẫn ở một ACME, CNF chỉ chuyển tiếp; thông báo do ACME gửi nên chưa phân lớp được theo cổng phía ứng dụng; fabric ONOS/OVS chưa đặt vào đường dữ liệu.
- Cấu hình QoS sẽ nạp qua API webui của SD-Core: `http://<webui>:5000/config/v1/network-slice/default`, trường `application-filtering-rules` (rule-name, priority, action, endpoint, bitrate-unit, traffic-class).

## Eclipse OM2M 1.5.0 trên máy peterdoLAB (2026-10-26)

- Phiên bản: 1.5.0, phát hành 2025-11-28 (tag mới nhất trên gitlab.eclipse.org/eclipse/om2m/om2m; OM2M không có kho chính thức trên GitHub). Mã nguồn ở `~/om2m-src` (commit `b300d34`).
- Build: `mvn -B clean install -DskipTests` với OpenJDK 1.8.0_504 (`JAVA_HOME=/usr/lib/jvm/java-8-openjdk-amd64`) và Maven 3.6.3. Gói Maven kéo theo Java 11 làm Java mặc định của máy; OM2M chạy bằng Java 8 qua biến `JAVA_HOME` của dịch vụ.
- Cài đặt: IN-CSE ở `/opt/om2m/1.5.0/in-cse`, dịch vụ systemd `om2m-in-cse` (tự khởi động, tự chạy lại khi lỗi), chạy bằng tài khoản `<user>`.
- Cổng: HTTP 8080 (`http://192.168.1.112:8080/~/in-cse`, giao diện web `/webpage`), CoAP 5683. Không trùng với ACME (NodePort 30081 đến 30085).
- Cấu hình đổi so với mặc định (`configuration/config.ini`, bản gốc `config.ini.orig`): `cseBaseAddress=192.168.1.112`, `dbReset=false` (giữ dữ liệu qua các lần khởi động). CSE: tên `in-name`, ID `in-cse`, cơ sở dữ liệu H2 ở `database/`.
- Tài khoản quản trị vẫn là mặc định của OM2M; cần đổi trước khi mở máy ra ngoài mạng nội bộ.
- Kiểm tra từ máy Mac: đọc CSEBase (200), tạo AE, CNT, CIN (201), xoá AE (200), giao diện web (302).
- Lỗi đã biết của 1.5.0: tài nguyên `la` trả 404 khi gọi theo đường dẫn phân cấp (`/~/in-cse/in-name/<AE>/<CNT>/la`), chạy đúng khi gọi theo ID tài nguyên (`/~/in-cse/<ri của CNT>/la`). Nguyên nhân trong `Router.java` dòng 241 đến 244.
- Lệnh quản lý: `sudo systemctl status|restart|stop om2m-in-cse`, nhật ký: `journalctl -u om2m-in-cse`.
- MN-CSE (thêm ngày 2026-10-26): `/opt/om2m/1.5.0/mn-cse`, dịch vụ systemd `om2m-mn-cse` (chạy sau IN-CSE). HTTP 8282 (`http://192.168.1.112:8282/~/mn-cse`, giao diện web `/webpage`), CoAP 5684; CSE tên `mn-name`, ID `mn-cse`. Đổi so với mặc định: `cseBaseAddress` và `remoteCseAddress` thành 192.168.1.112. MN-CSE tự đăng ký lên IN-CSE (`/~/in-cse/in-name/mn-name` trả 200). Lưu ý: `run-exp.sh` ở chế độ OM2M xoá cơ sở dữ liệu của IN-CSE, nên sau mỗi lần chạy thí nghiệm cần khởi động lại `om2m-mn-cse` để MN đăng ký lại.
- Dùng OM2M làm CSE của testbed: `CSE_KIND=om2m k8s/stage1-cnfs.sh | kubectl apply -f -` (CNF trỏ tới 10.250.0.1:8080, đổi đường dẫn, originator `admin:admin`), `kubectl -n onem2m scale deploy acme --replicas=0`, rồi `CSE_KIND=om2m ./run-exp.sh ...`. OM2M được giới hạn 8 lõi bằng `/etc/systemd/system/om2m-in-cse.service.d/cpu.conf` (CPUQuota=800%). Mỗi lần chạy, `run-exp.sh` dừng OM2M, xoá `database/` và khởi động lại.
- Trạng thái hiện tại (2026-10-26): CNF đang trỏ tới OM2M, ACME ở 0 bản sao. Quay lại ACME: `kubectl -n onem2m scale deploy acme --replicas=1` và `k8s/stage1-cnfs.sh | kubectl apply -f -`.
- OM2M 1.5.0 không an toàn đa luồng khi tạo CIN đồng thời (`Util.java` dòng 65 dùng chung `SimpleDateFormat` tĩnh): từ 4 luồng trở lên có lỗi 500, khi bị dồn tải thì treo.
- Sửa lỗi chuyển tiếp IN sang MN (2026-10-27): yêu cầu có FilterCriteria rỗng (giao diện web luôn gửi kèm `lvl=1`) làm `FilterGroup.getResourceType()` gọi `new BigInteger(null)`, IN trả 500 và không gửi gì sang MN. Bản vá `om2m/filtergroup-null-ty.diff` trả null khi không có điều kiện ty (mọi nơi gọi đều kiểm tra null). Cách áp: sửa `~/om2m-src`, biên dịch riêng `FilterGroup.java` bằng javac của Java 8 rồi thay lớp này trong `plugins/org.eclipse.om2m.commons_1.1.0.20261026-0710.jar` của cả IN và MN, khởi động lại hai dịch vụ. Jar gốc lưu ở `~/om2m-patch-20261027-025804/`. Nếu build lại OM2M từ `~/om2m-src` thì bản vá đã có sẵn trong mã nguồn.
- Bộ nhận thông báo (2026-10-27): `om2m/notify-listener.py` chạy thành dịch vụ systemd `om2m-notify` (`om2m/om2m-notify.service`, cổng 1400, khởi động cùng máy, tự chạy lại khi lỗi). Mỗi thông báo ghi một dòng JSON vào `~/om2m-notify/notify.log`. AE `ae-mn-monitor` trên MN có poa `http://192.168.1.112:1400/notify`; subscription `sub-mn-monitor` dưới container `data` của `ae-in-demo` trên IN gửi thông báo tới AE này qua MN. Xem trực tiếp: `ssh lab tail -f ~/om2m-notify/notify.log`.

## Ánh xạ giữa mô phỏng và testbed thật

| Thành phần mô phỏng | Thành phần thật |
|---|---|
| `Shaper` theo (tenant, lớp) | QER trong UPF của SD-Core, cấu hình qua ROC |
| `Link` chế độ `prio` | Hàng đợi HTB trên OVS, luồng ONOS khớp VNI và DSCP |
| `Meter` theo (tenant, lớp) | Meter của ONOS (cần phần cứng hoặc OVS hỗ trợ meter) |
| `Pool` theo CNF | Pod Kubernetes với giới hạn CPU |
| Trễ `hop` giữa CNF | Gọi HTTP giữa các pod |
| `rules.convergence` | Đo thật: từ lúc gửi cấu hình ROC tới lúc rule có hiệu lực trên UPF và OVS |

## Rủi ro đã biết

- SMF của SD-Core tới UPF qua một cổng duy nhất; xem cách xử lý trong tài liệu của Barros et al. được dẫn trong bài.
- Độ mịn QoS của UPF dựa trên P4 có giới hạn; với UPF container, QER được áp bằng phần mềm.
- Bộ sinh tải dùng `setTimeout`, khó đạt chính xác tốc độ trên 1000 yêu cầu mỗi giây trên một tiến trình; khi cần, chạy nhiều tiến trình.
