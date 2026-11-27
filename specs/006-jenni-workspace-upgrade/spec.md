# Đặc tả Nâng cấp Giao diện & Trải nghiệm AI Tại chỗ chuẩn Jenni AI (`006-jenni-workspace-upgrade`)

## 1. Mục tiêu
Nâng cấp toàn diện giao diện và luồng tương tác của nền tảng **Hỗ trợ giáo viên** theo chuẩn thẩm mỹ tối giản, độ tập trung cao và tương tác AI liền mạch của **Jenni AI**, đồng thời bảo toàn tuyệt đối cấu trúc đề thi chuẩn GDPT 2018 / THPT 2025, bộ gõ tiếng Việt IME và khả năng xuất bản A4.

## 2. Yêu cầu cốt lõi
1. **Hệ thống 3 giao diện (`Light` · `Paper` · `Dark`)**:
   - Chuẩn hoá màu sắc hoàn toàn qua biến CSS ngữ nghĩa (thang trung tính sắc nét + điểm nhấn Sapphire Cobalt), lưu tuỳ chọn trong `localStorage` (`sdt.theme`), đồng bộ biểu tượng logo Sáng/Tối và tự động trả về nền trắng chữ đen khi in A4 (`@media print`).
2. **Chế độ Soạn thảo kép (`Trang A4` ⇄ `Tập trung`) & Thẻ Khởi tạo Trên Trang Trắng**:
   - Cho phép chuyển đổi tức thì giữa trang A4 có thước kẻ/ngắt trang và chế độ Tập trung (Clean Canvas) thoáng mắt.
   - Khi mở đề mới trống, hiển thị thẻ `Khởi tạo đề thi nhanh` kèm thước đo chất lượng yêu cầu (Prompt Quality Meter), gợi ý thẻ THPT 2025 và nút đọc đề từ ảnh/kho câu hỏi.
3. **Vi tương tác AI Tại chỗ (Overlay Layer không phá vỡ `#doc-surface`)**:
   - **Ghost-text Autocomplete**: Gợi ý nối tiếp câu hỏi/đáp án/lời giải dạng chữ mờ kèm nhãn `AI gợi ý` và thanh pill `Chấp nhận (Tab / →)` / `Đổi gợi ý` / `Esc`.
   - **Menu nổi khi bôi đen & `Ctrl+J` (`Sửa với AI`)**: Thanh thao tác nhanh + hộp lệnh sửa chuyên sâu (đổi số liệu, tăng/giảm độ khó, chuyển dạng câu THPT 2025, viết lời giải chi tiết) có xem trước KaTeX trước khi `Thay thế` / `Chèn xuống dưới`.
   - **Gutter Handle (`+ | ✦`) bên lề trái**: Cho phép chèn khối câu hỏi mẫu hoặc gọi `Sửa với AI` cho từng khối.
   - **Popover `@` Kho nhanh** và **Thanh `Hỏi AI` nổi dưới đáy + Lệnh tắt `/`**.
4. **Hộp thoại Công thức Toán 3 Tab (`MathPopover` v2) & Ngăn AI Kéo giãn**:
   - `Trực quan & LaTeX` (MathLive + phím mẫu nhanh) · `Mô tả bằng lời -> LaTeX` · `Ảnh chụp -> LaTeX`.
   - Ngăn `Trợ lý AI` hỗ trợ kéo giãn độ rộng (`340px–560px`), chip ngữ cảnh trực quan và lệnh `/`.
