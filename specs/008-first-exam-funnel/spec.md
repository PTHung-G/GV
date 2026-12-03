# Feature Specification: Tạo đề đầu tiên

**Feature Branch**: `feat/first-exam-funnel`

**Created**: 2026-12-03

**Status**: Implemented and verified locally

**Input**: Hướng dẫn sau đăng ký và đo từ mở trình soạn đến tải đề.

## User Scenarios & Testing

### User Story 1 - Bắt đầu soạn đề (P1)
Giáo viên đăng ký từ trang chính thấy nút **Tạo đề đầu tiên** và yêu cầu mẫu có thể chỉnh trước khi gửi.

**Why this priority**: Giảm số bước đến thao tác chính.

**Independent Test**: Đăng ký từ trang chủ và mở đề đầu tiên.

1. Đăng ký thành công thì thấy lời mời; có thể bỏ qua.
2. Bấm nút mở đề mới có mẫu trong ô chat; không tự gửi hoặc trừ credit.
3. Đăng ký giữa thao tác khác vẫn tiếp tục thao tác đó.

### User Story 2 - Đo mức sử dụng (P2)
Quản trị viên xem số đăng ký và số đạt từng mốc, kể cả người tự soạn và tải đề không dùng AI.

**Why this priority**: Phân biệt chưa bắt đầu, chưa có bản nháp, và đã xuất đề.

**Independent Test**: Hoàn tất luồng với tài khoản thử và xem số liệu bằng quyền quản trị.

1. Một tài khoản chỉ tính một lần mỗi mốc.
2. Lượt không tạo nội dung, xuất lỗi hoặc chỉ mở hộp tải không tính là đã hoàn tất mốc tương ứng.
3. Người không phải quản trị không xem được số liệu.

### Edge Cases
- Tải đề thủ công không đòi hỏi đi qua các bước AI.
- Bản nháp tự áp dụng được tính ở hai mốc; tải đáp án riêng không tính.
- Thiếu mốc không chứng minh người dùng đang chờ hay đã bỏ đi.

## Requirements

### Functional Requirements
- **FR-001**: Hiện CTA và mẫu nhập có thể sửa sau đăng ký từ luồng chính, không gửi tự động.
- **FR-002**: Ghi lần đầu mở trình soạn, gửi yêu cầu, có bản nháp, áp dụng, và khởi tạo tải đề thành công.
- **FR-003**: Chỉ lưu tài khoản, mốc và thời gian; không lưu prompt, nội dung đề, IP hoặc email trong dữ liệu đo.
- **FR-004**: Báo cáo chỉ dùng nhóm đăng ký từ ngày bắt đầu đo.
- **FR-005**: Lỗi ghi thống kê không làm gián đoạn soạn đề.

### Key Entities
- **Nhóm đăng ký**: Giáo viên đăng ký trong cửa sổ báo cáo sau khi bắt đầu đo.
- **Mốc đầu tiên**: Một thời điểm theo tài khoản và loại mốc.

## Success Criteria
- **SC-001**: Một lần bấm CTA dẫn đến trình soạn có mẫu; 0 lượt AI tự gửi.
- **SC-002**: Luồng hoàn chỉnh đạt đủ 5 mốc, mỗi mốc tăng đúng 1 dù lặp thao tác.
- **SC-003**: Xuất lỗi và truy cập trái quyền không tạo số liệu sai.

## Assumptions
- Mặc định báo cáo 30 ngày và không hồi tố.
- “Tải” nghĩa là ứng dụng khởi tạo tải tệp thành công, không xác nhận đã lưu vào thiết bị.
