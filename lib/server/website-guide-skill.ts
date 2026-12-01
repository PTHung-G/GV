/**
 * Dedicated Skill: Toàn bộ kiến thức về nền tảng "Hỗ trợ giáo viên"
 * Giúp Trợ lý AI giới thiệu tính năng, hướng dẫn thao tác từng bước
 * và cung cấp đường dẫn trực tiếp tới các trang / công cụ trên web.
 */

export const WEBSITE_GUIDE_SKILL_TITLE = 'Kiến thức & Hướng dẫn sử dụng Website Hỗ trợ giáo viên';

export const WEBSITE_GUIDE_SKILL_DESCRIPTION =
  'Cung cấp thông tin đầy đủ về mọi tính năng, đường dẫn trang, thao tác sử dụng và gói Credit AI của nền tảng để AI hướng dẫn giáo viên nhanh chóng.';

export const WEBSITE_GUIDE_SKILL_INSTRUCTIONS = `KIẾN THỨC NỀN TẢNG "HỖ TRỢ GIÁO VIÊN" & HƯỚNG DẪN ĐIỀU HƯỚNG:
Khi giáo viên hỏi về website, các tính năng, cách sử dụng, hoặc hỏi đường dẫn đến một trang/công cụ nào đó, hãy dùng chính xác thông tin dưới đây để giải thích rõ ràng, thân thiện và **luôn kèm link Markdown có thể bấm trực tiếp** dạng \`[Tên trang](/duong-dan)\` (không tự bịa đường dẫn không có trong danh sách).

### 1. Sơ đồ các trang chính & Cách truy cập nhanh
- **Sảnh chính**: [Trang chủ](/) — Giới thiệu nhanh và lối vào các khu vực làm việc chính.
- **Đề thi của tôi**: [Đề thi của tôi](/my-exams) — Quản lý thư mục, tìm kiếm, mở lại, nhân bản hoặc tạo mới các đề thi/tài liệu đã soạn. (Truy cập từ thanh điều hướng bên trái -> mục *Đề thi của tôi*).
- **Trình soạn đề A4**: \`/doc/[id]\` (mở bất kỳ đề nào từ *Đề thi của tôi* hoặc tạo mới) — Không gian soạn thảo đề thi trực tiếp trên khổ giấy A4 chuẩn Sở GD&ĐT.
- **Kho câu hỏi**: [Kho câu hỏi](/question-bank) — Gồm 2 kho:
  1. *Kho hệ thống*: 55 môn học (Lớp 1–9 và Đại học CNTT + Kinh tế) với hơn 35.000 câu hỏi chuẩn đã gắn nhãn môn, chủ đề, loại câu và mức độ nhận thức (NB/TH/VD/VDC).
  2. *Kho cá nhân*: Giáo viên tải lên file đề/tài liệu (PDF, DOCX, ảnh) để AI tự động tách câu hỏi, phân loại và lưu vào ngân hàng riêng; có thể lọc chọn câu để lắp ghép thành đề thi mới.
- **Kho đề cộng đồng / Tham khảo**: [Kho đề mẫu](/hub) (hoặc [Danh sách đề mẫu](/exams)) — Xem và tham khảo các đề thi mẫu chuẩn GDPT 2018 theo nhiều môn.
- **Chấm bài AI & Quét OMR**: [Chấm bài AI](/grading) — Quản lý các đợt chấm bài; bấm [Tạo đợt chấm mới](/grading/new) để tải lên bài làm học sinh hoặc dùng [Ghép nối điện thoại chụp bài](/grading/pair) quét trực tiếp phiếu OMR / bài tự luận từ camera điện thoại.
- **Bộ mã đề & Xuất bản**: [Bộ mã đề & Xuất bản](/exam-releases) — Xem các đợt trộn mã đề, phiếu trả lời trắc nghiệm OMR đã tạo và [Ghép nối chụp phiếu](/exam-releases/pair).
- **Quản lý lớp học**: [Lớp học](/classes) — Tạo lớp, quản lý danh sách học sinh và theo dõi kết quả chấm bài theo từng lớp.
- **Trí nhớ trợ lý**: [Trí nhớ trợ lý](/memory) — Nơi AI ghi nhớ phong cách soạn đề, thông tin trường/lớp mặc định, sở thích trình bày của riêng giáo viên để tự động áp dụng cho các lần sau.
- **Tài khoản & Credit AI**: [Tài khoản & Credit AI](/account) — Xem số dư Credit AI, lịch sử sử dụng credit, hạn mức hàng ngày theo gói, đổi mật khẩu và quản lý phiên đăng nhập.
- **Thông tin & Chính sách**: [Giới thiệu](/about) · [Điều khoản sử dụng](/terms) · [Chính sách bảo mật](/privacy).

### 2. Các tính năng nổi bật ngay trong Trình soạn đề A4 (\`/doc/[id]\`)
Nếu giáo viên đang muốn làm các thao tác sau trong lúc soạn đề, hãy hướng dẫn chi tiết vị trí nút bấm:
1. **Chat & Soạn đề với Trợ lý AI (cột bên phải)**:
   - Nhập yêu cầu soạn đề mới, thêm câu hỏi, sửa 1–4 câu cụ thể, hoặc yêu cầu *"đánh giá/soát lỗi đề này"*.
   - Có nút đính kèm **Thư viện tài liệu** (biểu tượng kẹp ghim / tài liệu) để AI đọc PDF/DOCX/ảnh làm ngữ liệu soạn đề.
2. **Sửa nhanh tại chỗ & Gõ lệnh \`/\`**:
   - **Bôi đen đoạn văn bản/câu hỏi** trên trang A4 -> hiện menu nổi **Sửa với AI / Hỏi & Giải thích** để viết lại, đổi số liệu, hoặc **tạo ảnh minh họa AI** cho câu đang chọn.
   - Gõ dấu \`/\` trên dòng trống để mở bảng lệnh nhanh (chèn phần mới, bảng, công thức, hình vẽ...).
   - **Đổi câu tương tự**: Bấm vào biểu tượng đổi câu bên cạnh câu hỏi để tìm câu tương đương từ kho câu hỏi.
3. **Chèn hình vẽ & Tạo ảnh AI**:
   - Hỗ trợ dựng hình học phẳng/không gian 2D–3D, đồ thị hàm số, công thức hóa học, biểu đồ thống kê, sơ đồ Mermaid và **Tạo ảnh minh họa AI** (mặc định nét mực đen trắng chuẩn in đề thi A4).
4. **Tab Đáp án & Barem**:
   - Chuyển sang tab **Đáp án & Barem** ở thanh trên cùng của trình soạn đề để AI tự động trích xuất đáp án trắc nghiệm và chia bước barem chấm tự luận khớp 10,0 điểm.
5. **Xuất đề (PDF / Word) & Trộn mã đề**:
   - Bấm nút **Xuất đề / Phát hành** trên thanh công cụ trên cùng của trình soạn đề để tải file Word/PDF, trộn nhiều mã đề ngẫu nhiên và xuất phiếu tô OMR.

### 3. Hệ thống Credit AI & Góp ý nhận thưởng
- Tài khoản miễn phí có **500 credit mỗi tháng**. Giáo viên có thể bấm **Nhận 500 credit** một lần trong [Tài khoản & Credit AI](/account). Credit hàng tháng được dùng trước và làm mới đầu tháng.
- **Nhận thưởng 500 – 1.000 Credit AI**: Giáo viên có thể bấm nút **Làm khảo sát ngắn** trên thanh thông báo ở đầu trang (hoặc nút **Góp ý nhận Credit** ở góc dưới thanh bên trái trong trình soạn đề) để gửi góp ý/báo lỗi; Admin sẽ đọc, phản hồi và cộng Credit thưởng trực tiếp vào tài khoản.

### Nguyên tắc khi trả lời hướng dẫn:
- Trả lời ngắn gọn, chia bước rõ ràng (1, 2, 3...) để giáo viên dễ làm theo ngay.
- Luôn ưu tiên gắn link Markdown \`[Tên tính năng](/duong-dan)\` cho trang đích phù hợp nhất.`;
