# Kế hoạch Kỹ thuật (`006-jenni-workspace-upgrade`)

## Kiến trúc Bảo toàn DOM & Test
- Mọi lớp phủ AI (`EmptyDocPromptCard`, `GhostAutocompleteOverlay`, `BlockGutterHandle`, `SelectionToolbar`, `InlineAiPopover`, `QuickBankPopover`, `FloatingAskBar`) đều render bên ngoài `#doc-surface` với class `no-print` để `reconcileStructure()` trong `lib/structured-exam.ts` không bị rớt metadata `data-sdt-block` và quá trình phân trang A4 không bị sai lệch.
- Khi thay thế một khối đơn qua `Sửa với AI`, thuộc tính `data-sdt-block` cũ được giữ lại để duy trì định danh câu hỏi cho Kho câu hỏi và Bộ mã đề.
- Hệ thống token tuân thủ `e2e/unit/design-tokens.spec.ts`: không dùng mã hex cứng ngoài `app/globals.css`, không dùng palette Tailwind vay mượn, không dùng sắc tím, chỉ giữ 3 bước bo góc (`sm`, `md`, `lg`) và `rounded-full`.

## API mới & Offline Deterministic Fallback
- `POST /api/editor/autocomplete`: gợi ý nối tiếp ngữ cảnh soạn đề.
- `POST /api/editor/inline-ai`: xử lý hai chế độ `{ kind: 'edit' }` (biến đổi câu hỏi HTML+KaTeX) và `{ kind: 'latex' }` (chuyển mô tả tiếng Việt hoặc ảnh chụp thành LaTeX).
- Mở rộng `lib/server/model.ts` (`offlineComplete`) để cả 2 API trên chạy ổn định ngay cả khi chưa cấu hình `AI_API_KEY`.
