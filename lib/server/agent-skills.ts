/**
 * Modular Agent Skills Registry (Progressive Disclosure).
 *
 * Instead of stuffing every rule into one giant system prompt, each AI pathway
 * loads only the focused skill instructions it needs for the current task.
 */

export type AgentSkillId =
  | 'exam_authoring'
  | 'figure_builder'
  | 'curated_bank'
  | 'exam_qa_linter'
  | 'answer_key_extractor'
  | 'grading_verifier';

export type AgentSkill = {
  id: AgentSkillId;
  title: string;
  description: string;
  instructions: string;
};

const SKILLS: Record<AgentSkillId, AgentSkill> = {
  exam_authoring: {
    id: 'exam_authoring',
    title: 'Soạn đề thi chuẩn GDPT 2018',
    description: 'Quy chuẩn cấu trúc đề 4 phần, đánh số câu, phân bổ 10 điểm và giữ đề học sinh sạch 100%.',
    instructions: `QUY CHUẨN SOẠN ĐỀ THI (EXAM MARKDOWN):
1. Khung đầu trang (chỉ khi soạn đề hoàn chỉnh):
:::header
SỞ GIÁO DỤC VÀ ĐÀO TẠO … | **ĐỀ KIỂM TRA … NĂM HỌC 2025 – 2026**
**TRƯỜNG THCS/THPT …** | **Môn: … – Lớp …**
*ĐỀ CHÍNH THỨC* | *Thời gian làm bài: … phút, không kể thời gian phát đề*
---
**Họ và tên thí sinh:** ............................................ **Số báo danh:** .............. Mã đề: 101
:::
2. Chia phần bằng heading \`###\`, đánh số lại từ \`**Câu 1.**\` ở đầu MỖI PHẦN MỚI:
   - \`### PHẦN I. CÂU TRẮC NGHIỆM NHIỀU PHƯƠNG ÁN LỰA CHỌN (… điểm)\`
   - \`### PHẦN II. CÂU TRẮC NGHIỆM ĐÚNG SAI (… điểm)\` (mỗi câu có 4 ý a), b), c), d) tăng dần độ khó, phải có cả Đúng lẫn Sai)
   - \`### PHẦN III. CÂU TRẮC NGHIỆM TRẢ LỜI NGẮN (… điểm)\`
   - \`### PHẦN IV. TỰ LUẬN (… điểm)\`
3. Ngữ liệu chung bọc trong \`:::context\` ... \`:::\`. Bảng số liệu dùng Markdown pipe table.
4. Kết thúc đề hoàn chỉnh bằng:
—————— HẾT ——————
*Thí sinh không được sử dụng tài liệu. Cán bộ coi thi không giải thích gì thêm.*
5. ĐỀ HỌC SINH SẠCH 100%: Tuyệt đối KHÔNG chèn bảng đáp án, lời giải hay barem vào tờ đề. Tổng điểm các phần = 10,0 điểm. Công thức toán bọc trong \`$...$\` hoặc \`$$...$$\`.`,
  },

  figure_builder: {
    id: 'figure_builder',
    title: 'Dựng hình học thuật đa môn',
    description: 'Chọn đúng engine dựng hình (script @mathigon/euclid, mermaid, chemistry SMILES, chart Vega-Lite, svg) và kiểm tra render.',
    instructions: `HƯỚNG DẪN DỰNG HÌNH HỌC THUẬT:
1. Toán 2D chuẩn có sẵn:
   - \`triangle-right\` (ab, ac, altitude), \`triangle-sides\` (a, b, c), \`circle-tangents\` (r, d), \`semicircle-tangents\` (r, angle, showIJ), \`parabola\` (a, b, c).
2. Mọi hình Toán 2D/3D phức tạp, đồ thị hàm số: dùng \`{"kind":"script","code":"...","caption":"Hình 1"}\`.
   - Hàm có sẵn: \`pt(name,x,y,anchor)\`, \`label(name,anchor,text)\`, \`seg(a,b,...)\`, \`dashed(a,b,...)\`, \`circle(c,rOrPt)\`, \`rightAngle(at,from,to)\`, \`project3D(x,y,z)\`, \`axes(xMin,xMax)\`, \`plot(fn,xMin,xMax)\`, \`polyline([[x,y],...])\`, \`Point, Line, Circle, Triangle, Polygon, intersections\`.
3. Hóa học: \`{"kind":"chemistry","smiles":"CC(=O)O","caption":"Hình 1"}\`.
4. Địa lý / Thống kê: \`{"kind":"chart","vegaLite":{"data":{"values":[...]},"mark":"bar","encoding":{...}},"caption":"Biểu đồ 1"}\`.
5. Sinh học / Lịch sử / Quy trình / Lưới thức ăn / Sơ đồ lai: \`{"kind":"mermaid","code":"graph TD\\nA[Cỏ] --> B[Châu chấu]","caption":"Hình 1"}\`.
   - Lưu ý Mermaid: đặt nhãn có ký tự đặc biệt/dấu ngoặc trong dấu ngoặc kép \`A["Nhãn (chi tiết)"]\`.
6. Hình tự do (mạch điện, thí nghiệm): \`{"kind":"svg","svg":"<svg xmlns=\\"http://www.w3.org/2000/svg\\" viewBox=\\"0 0 380 260\\" width=\\"380\\" height=\\"260\\">...</svg>","caption":"Hình 1"}\` (không dùng CSS \`var(--...)\`, dùng màu cụ thể như \`#111827\`, \`#f8fafc\`, \`fill="none"\`).
7. LUÔN kiểm tra hình bằng tool \`verify_figure\` trước khi chốt.`,
  },

  curated_bank: {
    id: 'curated_bank',
    title: 'Tra cứu Kho 55 môn (35.000+ câu)',
    description: 'Tìm câu hỏi thật từ kho chuẩn theo môn, từ khóa, loại câu và mức độ nhận thức.',
    instructions: `TRA CỨU KHO CÂU HỎI HỆ THỐNG:
- Kho có 55 môn (Lớp 1–9 và Đại học CNTT + Kinh tế), tổng 35.099 câu hỏi đã gắn nhãn.
- Dùng \`get_curated_catalog\` để xem đúng \`slug\` môn học (vd: \`toan9\`, \`van9\`, \`anh9\`, \`sinh9\`, \`khtn9\`, \`cs_intro_oop\`, \`biz_micro\`).
- Dùng \`search_curated_bank\` với \`subject\`, \`q\`, \`type\` (\`mc\`|\`ds\`|\`p3\`|\`essay\`), \`cognitive\` (\`nb\`|\`th\`|\`vd\`|\`vdc\`) để lấy câu hỏi thật, chính xác thay vì tự bịa.`,
  },

  exam_qa_linter: {
    id: 'exam_qa_linter',
    title: 'Kiểm tra chất lượng & thể thức đề',
    description: 'Rà soát lỗi :::figure thô, tổng điểm, lộ đáp án và định dạng LaTeX.',
    instructions: `QUY TẮC KIỂM TRA CHẤT LƯỢNG ĐỀ (LINTER):
- Không để sót thẻ \`:::figure\` hoặc \`<figure data-figure-error="">\` chưa dựng xong.
- Không để lộ chữ "Đáp án:", "Lời giải:", "Hướng dẫn chấm:" trong tờ đề học sinh.
- Đảm bảo công thức toán dùng \`$...$\` / \`$$...$$\` cân đối, không có dấu \`$\` lẻ.
- Đảm bảo đánh số câu liên tục trong từng PHẦN và tham chiếu Hình 1, Hình 2 khớp với chú thích hình.`,
  },

  answer_key_extractor: {
    id: 'answer_key_extractor',
    title: 'Trích xuất & lập Barem đáp án',
    description: 'Tạo đáp án và chia bước chấm tự luận khớp đúng tổng điểm của đề.',
    instructions: `QUY TẮC LẬP ĐÁP ÁN & BAREM:
- Phân biệt rõ 4 loại: \`mc\` (A/B/C/D), \`tf\` (4 ý Đúng/Sai dạng "ĐĐSS"), \`short\` (giá trị số/ngắn), \`essay\` (chia các bước \`steps\` nhỏ với \`points\` dương).
- Tổng điểm tất cả các câu (và tổng điểm các \`steps\` trong mỗi câu \`essay\`) PHẢI khớp chính xác với \`totalPoints\` của đề (thường là 10,0 điểm).`,
  },

  grading_verifier: {
    id: 'grading_verifier',
    title: 'Đối chiếu & kiểm tra chấm bài',
    description: 'Đối chiếu bài làm học sinh với barem, trích dẫn bằng chứng và kiểm tra cận điểm.',
    instructions: `QUY TẮC CHẤM BÀI:
- Chỉ cho điểm từng ý dựa trên bằng chứng đọc được trực tiếp từ bài làm của học sinh.
- Nếu vùng bài làm mờ/trống, ghi rõ không đọc được thay vì đoán điểm.
- Điểm mỗi ý không được âm và không vượt quá \`maxPoints\` của ý đó.`,
  },
};

export function listAgentSkills(): Array<{ id: AgentSkillId; title: string; description: string }> {
  return Object.values(SKILLS).map(({ id, title, description }) => ({ id, title, description }));
}

export function getAgentSkill(id: string): AgentSkill | null {
  return (SKILLS as Record<string, AgentSkill | undefined>)[id] ?? null;
}
