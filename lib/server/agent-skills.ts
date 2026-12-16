/**
 * Modular Agent Skills Registry (Progressive Disclosure).
 *
 * Instead of stuffing every rule into one giant system prompt, each AI pathway
 * loads only the focused skill instructions it needs for the current task.
 */

import {
  WEBSITE_GUIDE_SKILL_DESCRIPTION,
  WEBSITE_GUIDE_SKILL_INSTRUCTIONS,
  WEBSITE_GUIDE_SKILL_TITLE,
} from './website-guide-skill';

export type AgentSkillId =
  | 'exam_authoring'
  | 'figure_builder'
  | 'image_generation'
  | 'curated_bank'
  | 'exam_qa_linter'
  | 'answer_key_extractor'
  | 'grading_verifier'
  | 'website_guide';

export type AgentSkill = {
  id: AgentSkillId;
  title: string;
  description: string;
  instructions: string;
};

export const FIGURE_LABEL_GUIDE = "Tên đỉnh và số đo có vai trò riêng. Đăng ký đỉnh bằng pt('A',0,0,'below left'). Ghi số đo cạnh bằng segmentLabel('A','B','3,5 m','below') sau khi đăng ký cả hai đỉnh. Ghi góc, biểu thức hoặc chữ ở tọa độ bằng labelAt(x,y,'45°','above'). label('A','left') dành cho tên đỉnh. seg chỉ nhận các điểm. Chọn kind=script khi cần đặt số đo trực tiếp lên hình.";

export const VISUAL_SKILL_INSTRUCTIONS = `HÌNH VẼ & ẢNH MINH HỌA (dùng thẻ :::figure ... :::):
Chọn đúng 1 trong 2 phương thức theo bản chất hình ảnh:

1. TẠO ẢNH QUA IMAGE API (\`ai_image\`):
   - Áp dụng cho: hình ảnh đời thực, hữu cơ hoặc minh họa giàu chi tiết mà SVG/sơ đồ không thể hiện tự nhiên được (con người, nhân vật trong ngữ cảnh giao tiếp, động thực vật, phong cảnh, bối cảnh lịch sử/văn học/đời sống, thí nghiệm trực quan).
   - Cú pháp:
:::figure
{"kind":"ai_image","prompt":"<mô tả chi tiết bằng tiếng Anh>","caption":"Hình 1"}
:::
   - Phong cách mặc định: nét mực đen trắng rõ nét trên nền trắng, không tô màu, không đổ bóng đậm (chuẩn in đề thi); chỉ đổi sang màu sắc hoặc phong cách khác khi người dùng yêu cầu rõ.
   - Tuyệt đối KHÔNG dùng SVG hình khối/người que hay Mermaid hộp chữ để thay thế cho hình minh họa con người hoặc bối cảnh đời thực.

2. DỰNG HÌNH HỌC THUẬT & SVG THỦ CÔNG:
   - Hình học phẳng 2D chuẩn xác (tuyệt đối không tự đoán tọa độ SVG):
     * \`triangle-right\` (ab, ac, altitude), \`triangle-sides\` (a, b, c), \`circle-tangents\` (r, d), \`semicircle-tangents\` (r, angle 25..155, showIJ), \`parabola\` (a, b, c).
   - Toán 2D/3D phức tạp & đồ thị hàm số: \`{"kind":"script","code":"...","caption":"Hình 1"}\` (sandbox \`@mathigon/euclid\`: \`pt, seg, dashed, circle, rightAngle, label, project3D, axes, plot, Point, Line, Circle, Triangle, intersections\`).
     * Cú pháp của renderer: \`pt('A', 0, 0, 'below left')\`, \`seg('A', 'B')\`, \`dashed('A', 'H')\`, \`circle('A', 2)\`, \`label('A', 'below left')\`, \`rightAngle('A', 'B', 'C')\` (đối số đầu là đỉnh góc vuông). Đăng ký mọi điểm trước khi vẽ; không dùng \`pt(x,y)\` hoặc truyền đối tượng kiểu nét vào các hàm này.
     * ${FIGURE_LABEL_GUIDE}
   - Hóa học: \`{"kind":"chemistry","smiles":"...","caption":"Hình 1"}\`.
   - Biểu đồ thống kê / Địa lý: \`{"kind":"chart","vegaLite":{...},"caption":"Biểu đồ 1"}\`.
   - Sơ đồ quy trình / phân nhánh: \`{"kind":"mermaid","code":"graph TD\\nA[\\"Nhãn\\"] --> B[\\"Nhãn\\"]","caption":"Sơ đồ 1"}\`.
   - SVG thủ công (\`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 380 260" width="380" height="260">...</svg>\` kèm \`<caption>...</caption>\`): chỉ dùng cho sơ đồ kỹ thuật đơn giản như mạch điện, bảng biến thiên, trục số (dùng màu cụ thể \`#111827\`, \`fill="none"\`, không dùng \`var(--...)\`).`;

export function getVisualSkillPrompt(): string {
  return VISUAL_SKILL_INSTRUCTIONS;
}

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
2. Chia phần bằng heading \`###\`. Với các môn Toán/KHTN/KHXH theo dạng trắc nghiệm–tự luận, đánh số lại từ \`**Câu 1.**\` ở đầu mỗi phần mới:
   - \`### PHẦN I. CÂU TRẮC NGHIỆM NHIỀU PHƯƠNG ÁN LỰA CHỌN (… điểm)\`
   - \`### PHẦN II. CÂU TRẮC NGHIỆM ĐÚNG SAI (… điểm)\` (mỗi câu có 4 ý a), b), c), d) tăng dần độ khó, phải có cả Đúng lẫn Sai)
   - \`### PHẦN III. CÂU TRẮC NGHIỆM TRẢ LỜI NGẮN (… điểm)\`
   - \`### PHẦN IV. TỰ LUẬN (… điểm)\`
   *Lưu ý đặc thù môn:* Không ép Ngoại ngữ hay Ngữ văn vào khung 4 phần trên.
   - **Ngoại ngữ (Tiếng Anh):** THPT 2025 (QĐ 764) gồm 40 câu trắc nghiệm đánh số liên tục \`**Question 1.**\`–\`**Question 40.**\` (50 phút: điền khuyết quảng cáo/tờ rơi, sắp xếp hội thoại/đoạn văn, điền câu, đọc hiểu). THCS/Tiểu học chia \`### PART A. LISTENING\`, \`PART B. PHONETICS\`, \`PART C. LEXICO-GRAMMAR\`, \`PART D. READING\`, \`PART E. WRITING\`. Dùng \`<u>...</u>\` cho phần gạch chân phát âm/tìm lỗi sai; thoát \`\\$\` khi viết số tiền.
   - **Ngữ văn (CV 3175):** Chia 2 phần \`### I. ĐỌC HIỂU (4,0 điểm)\` (ngữ liệu trong \`:::context\`) và \`### II. VIẾT (6,0 điểm)\` (nghị luận xã hội + nghị luận văn học).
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
   - ${FIGURE_LABEL_GUIDE}
3. Hóa học: \`{"kind":"chemistry","smiles":"CC(=O)O","caption":"Hình 1"}\`.
4. Địa lý / Thống kê: \`{"kind":"chart","vegaLite":{"data":{"values":[...]},"mark":"bar","encoding":{...}},"caption":"Biểu đồ 1"}\`.
5. Sinh học / Lịch sử / Quy trình / Lưới thức ăn / Sơ đồ lai: \`{"kind":"mermaid","code":"graph TD\\nA[Cỏ] --> B[Châu chấu]","caption":"Hình 1"}\`.
   - Lưu ý Mermaid: đặt nhãn có ký tự đặc biệt/dấu ngoặc trong dấu ngoặc kép \`A["Nhãn (chi tiết)"]\`.
6. Hình tự do đơn giản (mạch điện, thí nghiệm): \`{"kind":"svg","svg":"<svg xmlns=\\"http://www.w3.org/2000/svg\\" viewBox=\\"0 0 380 260\\" width=\\"380\\" height=\\"260\\">...</svg>","caption":"Hình 1"}\` (không dùng CSS \`var(--...)\`, dùng màu cụ thể như \`#111827\`, \`#f8fafc\`, \`fill="none"\`).
7. LUÔN kiểm tra hình bằng tool \`verify_figure\` trước khi chốt. Lưu ý: nếu hình là con người, động vật, cảnh vật, bối cảnh Ngữ văn/Tiếng Anh/Lịch sử phức tạp không vẽ chuẩn bằng SVG được, chuyển sang skill \`image_generation\`.`,
  },

  image_generation: {
    id: 'image_generation',
    title: 'Tạo ảnh minh họa AI (Image API)',
    description: 'Tạo ảnh minh họa phức tạp (con người, cảnh vật, sinh vật, thí nghiệm trực quan) qua Image API với mặc định nét đen trắng in đề.',
    instructions: `QUY CHUẨN TẠO ẢNH MINH HỌA AI (IMAGE GENERATION API):
1. KHI NÀO DÙNG:
   - Dùng cho hình ảnh phức tạp mà SVG không vẽ tự nhiên được: con người, hoạt động học sinh, động vật, thực vật chi tiết, bối cảnh Ngữ văn/Tiếng Anh/Lịch sử, dụng cụ thí nghiệm trực quan.
   - KHÔNG dùng cho hình học phẳng có tọa độ/góc chính xác, đồ thị hàm số, bảng biến thiên hay sơ đồ khối (những loại này dùng \`figure_builder\`).
2. PHONG CÁCH MẶC ĐỊNH (BẮT BUỘC):
   - Mặc định LUÔN là **tranh nét đen trắng, chỉ vẽ đường viền mực đen trên nền trắng tinh, không tô màu, không đổ bóng đậm** để giáo viên in ra giấy A4 sắc nét và tiết kiệm mực.
   - Khi truyền \`style\`: để trống hoặc \`"line_art"\` để hệ thống tự áp dụng chuẩn nét viền đen trắng.
3. KHI NGƯỜI DÙNG YÊU CẦU STYLE KHÁC:
   - Nếu giáo viên yêu cầu rõ (vd: *"tô màu"*, *"ảnh thực tế"*, *"màu nước"*, *"hoạt hình 3D"*...), hãy giữ đúng mô tả style đó trong \`prompt\` và truyền \`style\` tương ứng để model vẽ đúng ý người dùng.
4. CHÈN VÀO ĐỀ THI:
   - Khi gọi tool \`generate_image\` thành công, lấy \`url\` trả về và chèn vào đề bằng Markdown \`![Chú thích hình](url)\` hoặc thẻ \`<figure><img src="url" alt="..." /><figcaption>...</figcaption></figure>\`.`,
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

  website_guide: {
    id: 'website_guide',
    title: WEBSITE_GUIDE_SKILL_TITLE,
    description: WEBSITE_GUIDE_SKILL_DESCRIPTION,
    instructions: WEBSITE_GUIDE_SKILL_INSTRUCTIONS,
  },
};

export function listAgentSkills(): Array<{ id: AgentSkillId; title: string; description: string }> {
  return Object.values(SKILLS).map(({ id, title, description }) => ({ id, title, description }));
}

export function getAgentSkill(id: string): AgentSkill | null {
  return (SKILLS as Record<string, AgentSkill | undefined>)[id] ?? null;
}
