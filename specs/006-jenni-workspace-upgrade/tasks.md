# Danh sách Tác vụ Triển khai (`006-jenni-workspace-upgrade`)

## Phân hệ 1 — Giao diện & 3 Chế độ màu
- [x] `T601` Tạo hồ sơ `specs/006-jenni-workspace-upgrade/*`
- [x] `T602` Cập nhật bảng biến CSS 3 theme (`light`, `paper`, `dark`) & print isolation trong `app/globals.css`
- [x] `T603` Tạo `lib/theme-context.tsx` (`ThemeProvider`, `ThemeSwitcher`) và tích hợp vào `app/layout.tsx`
- [x] `T604` Đồng bộ semantic tokens (`bg-surface`, `text-danger`,...) cho UI primitives, `AppShell`, `Sidebar`, `SiteHeader`, `FeatureHall`, `MyExams`, `ProductWindow`

## Phân hệ 2 — Backend AI Tại chỗ
- [x] `T605` Mở rộng `offlineComplete` trong `lib/server/model.ts` cho `editor-autocomplete`, `editor-inline-edit`, `latex-assistant`
- [x] `T606` Tạo endpoint `POST /api/editor/autocomplete`
- [x] `T607` Tạo endpoint `POST /api/editor/inline-ai` (chế độ `edit` và `latex`)

## Phân hệ 3 — Bộ Vi tương tác Editor
- [x] `T608` Tạo `components/editor/empty-doc-prompt-card.tsx` với Prompt Quality Meter
- [x] `T609` Tạo `components/editor/ghost-autocomplete.tsx` với `Tab`/`→`/`Esc` & nút `Đổi gợi ý`
- [x] `T610` Tạo `components/editor/inline-ai-menu.tsx` (Selection Toolbar + `Ctrl+J` Inline AI Popover + KaTeX Preview)
- [x] `T611` Tạo `components/editor/block-gutter-handle.tsx` (`+` chèn khối & `✦` AI khối)
- [x] `T612` Tạo `components/editor/quick-bank-popover.tsx` (`@` tra cứu kho nhanh & khung THPT 2025)
- [x] `T613` Tạo `components/editor/floating-ask-bar.tsx` (thanh hỏi AI nổi & menu `/` lệnh mẫu dùng chung)

## Phân hệ 4 — Nâng cấp MathPopover, Toolbar, Workspace, AiPanel & ExportDialog
- [x] `T614` Nâng cấp `components/editor/math-popover.tsx` thành 3 tab (`Trực quan & LaTeX` | `Mô tả` | `Ảnh chụp`)
- [x] `T615` Nâng cấp `components/editor/editor-toolbar.tsx` (công tắc `Gợi ý AI`, nút `@ Kho nhanh`, chuyển `Trang A4 / Tập trung`)
- [x] `T616` Tích hợp toàn bộ lớp phủ AI & `ThemeSwitcher` vào `components/editor/editor-workspace.tsx`
- [x] `T617` Nâng cấp `components/editor/ai-panel.tsx` (kéo giãn chiều rộng, context chips, `/` menu, `pendingPrompt`)
- [x] `T618` Tinh chỉnh thẩm mỹ `components/editor/export-dialog.tsx` và `components/editor/editor-outline.tsx`

## Phân hệ 5 — Kiểm thử Production
- [x] `T619` Viết và chạy thông suốt `e2e/jenni-workspace.spec.ts`
- [x] `T620` Kiểm chứng toàn diện `tsc --noEmit`, `design-tokens`, unit tests, toàn bộ E2E và `pnpm build` (cả `/` và `/soandethi`)
