# Phase 01 — đối chiếu hợp đồng và quyết định cần duyệt

Ứng viên OpenAPI 1.0.0-draft.3. So với draft.2, thay đổi chỉ mô tả thêm địa chỉ probe hiện có và kiểm thử lỗi 503. Server đầu tiên của probe giữ nguyên để công cụ sinh client vẫn chọn URL của draft cũ. Client chạy với Backend foundation phải chọn server gốc cho riêng thao tác health. Quyết định URL dài hạn thuộc Platform và Delivery.

## Ma trận tương thích

| Bên sử dụng | Đã đối chiếu | Giới hạn và người xử lý |
| --- | --- | --- |
| Backend #22 | GET /health công khai trên loopback, 200 với status=ok, lỗi 503 dùng code/message/traceId. GET /api/v1/devices yêu cầu user bearer. Sắp theo device ID, trang 25, trả items/hasMore. | /api/v1/health trả 404. Backend giới hạn page 1–100000, q 200 đơn vị UTF-16 và từ chối khóa lặp. Schema chung chỉ đặt page ≥1. Platform và WPF duyệt giới hạn trước khi chuẩn hóa. |
| WPF #28 | Device DTO giữ online, sampledAt có offset, CPU/RAM nullable, incidentId nullable, allowedActions là mảng. UI gọi devices tương đối dưới base v1. | online chỉ phản ánh heartbeat. Độ mới chỉ được gán cho fixture; dữ liệu HTTP thiếu phân loại hiển thị chưa xác định. Đăng nhập và detail thật còn thiếu phía Backend. |
| Endpoint #20 | Bốn schema Heartbeat, Telemetry, MetricSet, AgentAck trùng bản trích đã ghim trong #20. Bốn payload trong agent-cases.json qua Ajv trên schema của ứng viên. | Chỉ kiểm được fixture. Clock, session, độ mới và việc nhận dữ liệu qua mạng cần Endpoint/QA duyệt. Probe ứng dụng của Endpoint và probe sẵn sàng DB của Backend có mục đích riêng. |
| Research #19 | Hỗ trợ kiểm định offline với mã tường minh, bằng chứng theo ca, abstain, số liệu báo cáo có kiểu. Schema benchmark v0.2 có 4 trạng thái và 22 mã. | Đề xuất H-03 cũ liệt kê 16 mã. Evidence của replay và observation của benchmark có cấu trúc riêng; cần Platform/Research/QA duyệt ánh xạ, phạm vi, expiry và provenance. |

## Sổ quyết định

Mã D bên dưới dùng theo README của #16. Số D trong tài liệu Product và bảng của Platform #4 có nghĩa riêng. A01–A22 là các tiêu chí Product liên kết Q01–Q22.

| Trạng thái và phạm vi | Phương án trình duyệt | Chủ trì | Chặn |
| --- | --- | --- | --- |
| Đã chốt Q04/05/07/08/11/13/14/15/20/21 | Operator xem thiết bị cùng tổ chức; việc nhạy cảm cần tách người đề xuất/phê duyệt; thao tác trong allowlist demo và duyệt thủ công; hồi phục cần probe độc lập. Replay đọc event/snapshot/ref đã che dữ liệu. Metrics 30 ngày, audit 90 ngày. Telegram gửi cảnh báo; duyệt trên WPF. | Governance giữ baseline | Áp dụng ngay cho review |
| Health, D01/D02; Backend/WPF/Delivery | Dùng root probe với #22. Giữ nhãn Việt và DTO hiện tại. Duyệt mã canonical, migration có phiên bản, giới hạn query, tuần ICT và quy tắc chọn incident khi replay theo PC. | Platform, WPF, Product, Delivery | Chặn đóng băng API; cho phép review foundation |
| D03/D04; Endpoint/Backend/WPF | Tách thời gian nhận heartbeat và thời điểm lấy mẫu. Xác định clock/skew, reconnect, TTL của freshness riêng; duyệt cấp phát, thu hồi và xoay credential. 90 giây chỉ là mặc định dev của Backend. | Endpoint, Platform, QA/Security | Chặn transport và kết luận dữ liệu live |
| D05/D06; Backend/WPF | Giữ ACL đọc hiện tại; Auditor-only nhận 403 trên list. Chốt risk tier, SoD, TTL và cách đếm tối đa 3 lần gửi. Không mở rộng quyền qua allowedActions. | Governance, Product, QA | Chặn workflow ghi và RBAC cuối |
| D07; Replay/DB/Learning | Preview hết hạn phải null, cả khi lồng trong replay. Thời hạn payload/reference, xóa bản sao, danh tính Learning, kho candidate và quyền publish cần bằng chứng riêng. | Governance, Security, QA | #18 chặn phát hành |
| D08/D09; Research/Platform/WPF | Duyệt enum H-03, scope trước khi xuất dữ liệu, bằng chứng riêng cho mâu thuẫn, số liệu có nguồn/đơn vị và lý do abstain. | Research, Platform, Product, QA; Governance cho model/budget | #23 chặn chấp nhận benchmark/model; H-03 chặn tích hợp |
| RFC #15; ADR/PMO/ERD/sơ đồ | Cập nhật H-01 và sơ đồ 08 theo Q07/Q13 đã chốt. ERD 06 nên tô riêng các bảng đã migrate và bảng đề xuất. Sơ đồ 04/07 tách probe DB, heartbeat và dữ liệu mẫu. Sơ đồ 10/11/12 phân biệt quyền SELECT cấp cột, bộ lọc tổ chức tại API và biên Learning đang chờ duyệt. | Governance giữ ADR; Platform/Endpoint/QA rà sơ đồ | Chặn ký duyệt tài liệu mâu thuẫn; review mã độc lập |

## Thứ tự review và tái lập

1. Platform/WPF/Endpoint duyệt #16 theo ứng viên; QA chạy npm ci, lint và test theo README. Phần fixture chạy độc lập với Backend.
2. Đối chiếu #22 với #16; QA chạy lockfile build, unit và integration trên PostgreSQL 17.12 riêng biệt. Thử hai tổ chức, quyền SQL, 401/403, trang rỗng, null/zero và DB ngừng hoạt động. Chỉ maintainer quyết định merge.
3. #19 chạy song song ở chế độ offline. QA kiểm SHA-256 ở checkout sạch, tự chạy validate, selftest, stub/score và thẩm định mù gold. Cổng chấp nhận model và cổng release giữ riêng.

Nguồn: [Q01–Q22](https://docs.google.com/spreadsheets/d/1HzNBs2aavfHWfGsLv0BjbxMiJDCUq3Gig-i-2RrYOPA/edit), [PMO](https://docs.google.com/spreadsheets/d/157YPuwY-6aXOyxs3eupfeOFTt3RQ1TF5quU39IPtJgI/edit), [Research](https://docs.google.com/spreadsheets/d/1GAXBpvOj5agjfMfVe_oVMQ5imB3fNv4vVI_dy4ZTirA/edit), [Product acceptance](https://docs.google.com/document/d/1PtmoJK-hGMFl0bDbmO4qJ0fcKFXDm8DGmxQkUFUFVTs/edit), [Product addendum](https://docs.google.com/document/d/1SXuY39rN7FZb81q1_mSMczkKDJhqcWsi7nIYgmL48mU/edit), [RFC #15](https://github.com/chauhoangthuc/Mini-AIOps-System/issues/15), [QA #18](https://github.com/chauhoangthuc/Mini-AIOps-System/issues/18), [QA #23](https://github.com/chauhoangthuc/Mini-AIOps-System/issues/23).
