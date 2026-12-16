/**
 * Built-in official Vietnamese MOET exam matrix & specification presets.
 * Every preset totals exactly 10.0 points and passes `matrixError()`.
 */
import type { ExamMatrix, SpecRow } from './exam-matrix';

export type MatrixPresetId =
  | 'cv7991-45'
  | 'cv7991-60'
  | 'thpt2025-90'
  | 'thpt2025-en'
  | 'cv7991-en'
  | 'cv3175-lit'
  | 'tt27-primary';

export type MatrixPreset = {
  id: MatrixPresetId;
  label: string;
  badge: string;
  description: string;
  build: (subject?: string, grade?: string) => ExamMatrix;
};

function cleanSubject(s?: string, fallback = 'Toán') {
  return s?.trim() ? s.trim() : fallback;
}

function cleanGrade(g?: string, fallback = '9') {
  return g?.trim() ? g.trim() : fallback;
}

export const MATRIX_PRESETS: MatrixPreset[] = [
  {
    id: 'cv7991-45',
    label: 'CV 7991 · 45 phút',
    badge: '40-30-30',
    description: 'THCS/THPT 4 dạng câu: 12 TN (3đ) · 2 Đ/S (2đ) · 4 TLN (2đ) · 3 Tự luận (3đ)',
    build: (subject, grade) => {
      const rows: SpecRow[] = [
        // Phần I: Trắc nghiệm nhiều lựa chọn (12 câu x 0,25 = 3,0đ)
        { section: 1, first: 1, last: 4, points: 0.25, topic: 'Chủ đề 1', outcome: 'Nhận biết khái niệm, định nghĩa, tính chất cơ bản.', form: 'Trắc nghiệm', level: 'Nhận biết' },
        { section: 1, first: 5, last: 8, points: 0.25, topic: 'Chủ đề 2', outcome: 'Nhận diện công thức, quy tắc và đọc biểu thức đơn giản.', form: 'Trắc nghiệm', level: 'Nhận biết' },
        { section: 1, first: 9, last: 10, points: 0.25, topic: 'Chủ đề 1', outcome: 'Thông hiểu và giải thích mối liên hệ giữa các đại lượng.', form: 'Trắc nghiệm', level: 'Thông hiểu' },
        { section: 1, first: 11, last: 12, points: 0.25, topic: 'Chủ đề 2', outcome: 'Thông hiểu và biến đổi, tính toán một bước trung gian.', form: 'Trắc nghiệm', level: 'Thông hiểu' },
        // Phần II: Đúng/Sai (2 câu x 1,0 = 2,0đ)
        { section: 2, first: 1, last: 1, points: 1, topic: 'Chủ đề 1', outcome: 'Đánh giá đúng/sai 4 mệnh đề (a, b, c, d) gắn kiến thức chủ đề 1.', form: 'Đúng/sai', level: 'Nhận biết' },
        { section: 2, first: 2, last: 2, points: 1, topic: 'Chủ đề 2', outcome: 'Phân tích, đánh giá đúng/sai 4 mệnh đề từ tình huống/dữ liệu chủ đề 2.', form: 'Đúng/sai', level: 'Thông hiểu' },
        // Phần III: Trả lời ngắn (4 câu x 0,5 = 2,0đ)
        { section: 3, first: 1, last: 2, points: 0.5, topic: 'Chủ đề 1', outcome: 'Tính toán ngắn gọn và điền kết quả số/biểu thức (mức Nhận biết).', form: 'Trả lời ngắn', level: 'Nhận biết' },
        { section: 3, first: 3, last: 4, points: 0.5, topic: 'Chủ đề 2', outcome: 'Giải quyết bài toán ngắn gọn có lập luận 2 bước (mức Thông hiểu).', form: 'Trả lời ngắn', level: 'Thông hiểu' },
        // Phần IV: Tự luận (3 câu x 1,0 = 3,0đ) -> Vận dụng 3,0đ (30%)
        { section: 4, first: 1, last: 2, points: 1, topic: 'Chủ đề 1', outcome: 'Vận dụng kiến thức giải bài toán tổng hợp, trình bày đầy đủ các bước.', form: 'Tự luận', level: 'Vận dụng' },
        { section: 4, first: 3, last: 3, points: 1, topic: 'Chủ đề 2', outcome: 'Vận dụng kiến thức giải quyết bài toán thực tiễn hoặc chứng minh.', form: 'Tự luận', level: 'Vận dụng' },
      ];
      return {
        title: 'Ma trận đề kiểm tra giữa kỳ (CV 7991)',
        subject: cleanSubject(subject),
        grade: cleanGrade(grade, '9'),
        rows,
      };
    },
  },
  {
    id: 'cv7991-60',
    label: 'CV 7991 · Cuối kỳ (60–90\')',
    badge: '40-30-30',
    description: 'THCS/THPT 3 chủ đề: 12 TN (3đ) · 4 Đ/S (4đ) · 3 Tự luận (3đ)',
    build: (subject, grade) => {
      const rows: SpecRow[] = [
        // TN: 12 x 0.25 = 3.0đ (2.0 NB + 1.0 TH)
        { section: 1, first: 1, last: 4, points: 0.25, topic: 'Chủ đề 1', outcome: 'Nhận biết kiến thức trọng tâm chủ đề 1.', form: 'Trắc nghiệm', level: 'Nhận biết' },
        { section: 1, first: 5, last: 8, points: 0.25, topic: 'Chủ đề 2', outcome: 'Nhận biết kiến thức trọng tâm chủ đề 2.', form: 'Trắc nghiệm', level: 'Nhận biết' },
        { section: 1, first: 9, last: 12, points: 0.25, topic: 'Chủ đề 3', outcome: 'Thông hiểu khái niệm, tính chất và chọn phương án đúng.', form: 'Trắc nghiệm', level: 'Thông hiểu' },
        // Đ/S: 4 x 1.0 = 4.0đ (2.0 NB + 2.0 TH)
        { section: 2, first: 1, last: 2, points: 1, topic: 'Chủ đề 1', outcome: 'Xác định tính đúng/sai của các nhận định cơ bản.', form: 'Đúng/sai', level: 'Nhận biết' },
        { section: 2, first: 3, last: 4, points: 1, topic: 'Chủ đề 2', outcome: 'Suy luận, kiểm chứng tính đúng/sai dựa trên bảng/hình/dữ kiện.', form: 'Đúng/sai', level: 'Thông hiểu' },
        // Tự luận: 3 x 1.0 = 3.0đ (3.0 VD)
        { section: 3, first: 1, last: 1, points: 1, topic: 'Chủ đề 1', outcome: 'Vận dụng giải bài toán tổng hợp chủ đề 1.', form: 'Tự luận', level: 'Vận dụng' },
        { section: 3, first: 2, last: 2, points: 1, topic: 'Chủ đề 2', outcome: 'Vận dụng lập luận, chứng minh chủ đề 2.', form: 'Tự luận', level: 'Vận dụng' },
        { section: 3, first: 3, last: 3, points: 1, topic: 'Chủ đề 3', outcome: 'Vận dụng kiến thức liên môn/thực tiễn giải quyết vấn đề.', form: 'Tự luận', level: 'Vận dụng' },
      ];
      return {
        title: 'Ma trận đề kiểm tra cuối kỳ (CV 7991)',
        subject: cleanSubject(subject),
        grade: cleanGrade(grade, '10'),
        rows,
      };
    },
  },
  {
    id: 'thpt2025-90',
    label: 'THPT 2025 · 22 câu',
    badge: 'ĐGNL/TN',
    description: 'Cấu trúc tốt nghiệp THPT 2025: 12 TN (3đ) · 4 Đ/S (4đ) · 6 TLN (3đ)',
    build: (subject, grade) => {
      const rows: SpecRow[] = [
        { section: 1, first: 1, last: 8, points: 0.25, topic: 'Chương 1–2', outcome: 'Nhận biết trực tiếp từ định nghĩa, công thức, đồ thị/bảng biến thiên.', form: 'Trắc nghiệm', level: 'Nhận biết' },
        { section: 1, first: 9, last: 12, points: 0.25, topic: 'Chương 3–4', outcome: 'Thông hiểu và áp dụng quy tắc tính toán nhanh.', form: 'Trắc nghiệm', level: 'Thông hiểu' },
        { section: 2, first: 1, last: 2, points: 1, topic: 'Chương 1–2', outcome: 'Đọc hiểu ngữ cảnh, xét đúng/sai 4 ý mức Nhận biết – Thông hiểu.', form: 'Đúng/sai', level: 'Nhận biết' },
        { section: 2, first: 3, last: 4, points: 1, topic: 'Chương 3–4', outcome: 'Đánh giá đúng/sai 4 ý có suy luận và vận dụng.', form: 'Đúng/sai', level: 'Thông hiểu' },
        { section: 3, first: 1, last: 4, points: 0.5, topic: 'Chương 1–3', outcome: 'Vận dụng giải bài toán tính giá trị, ghi kết quả làm tròn.', form: 'Trả lời ngắn', level: 'Vận dụng' },
        { section: 3, first: 5, last: 6, points: 0.5, topic: 'Chương 4–Tổng hợp', outcome: 'Vận dụng mô hình hóa bài toán thực tế, tìm giá trị tối ưu.', form: 'Trả lời ngắn', level: 'Vận dụng' },
      ];
      return {
        title: 'Ma trận đề chuẩn tốt nghiệp THPT 2025',
        subject: cleanSubject(subject),
        grade: cleanGrade(grade, '12'),
        rows,
      };
    },
  },
  {
    id: 'tt27-primary',
    label: 'Thông tư 27 · Tiểu học',
    badge: 'Mức 1–2–3',
    description: 'Tiểu học 3 mức độ: Mức 1 (4đ) · Mức 2 (3đ) · Mức 3 (3đ)',
    build: (subject, grade) => {
      const rows: SpecRow[] = [
        { section: 1, first: 1, last: 4, points: 0.5, topic: 'Số học / Kiến thức cơ bản', outcome: 'Nhận biết, nhắc lại kiến thức và làm tính đơn giản.', form: 'Trắc nghiệm', level: 'Mức 1' },
        { section: 1, first: 5, last: 6, points: 0.5, topic: 'Hình học & Đo lường', outcome: 'Nhận dạng hình, đổi đơn vị đo quen thuộc.', form: 'Trắc nghiệm', level: 'Mức 1' },
        { section: 2, first: 1, last: 1, points: 1, topic: 'Số học / Kiến thức cơ bản', outcome: 'Đặt tính rồi tính (4 phép tính cơ bản).', form: 'Tự luận', level: 'Mức 1' },
        { section: 2, first: 2, last: 3, points: 1.5, topic: 'Kết nối & Sắp xếp', outcome: 'Kết nối, sắp xếp kiến thức để giải bài toán 1–2 bước tương tự mẫu.', form: 'Tự luận', level: 'Mức 2' },
        { section: 2, first: 4, last: 4, points: 2, topic: 'Giải quyết vấn đề thực tế', outcome: 'Vận dụng kiến thức, kĩ năng đã học giải bài toán có lời văn mới/thực tế.', form: 'Tự luận', level: 'Mức 3' },
        { section: 2, first: 5, last: 5, points: 1, topic: 'Hình học & Đo lường', outcome: 'Tính chu vi, diện tích hoặc giải quyết tình huống thực tiễn.', form: 'Tự luận', level: 'Mức 3' },
      ];
      return {
        title: 'Ma trận đề kiểm tra định kỳ (Thông tư 27)',
        subject: cleanSubject(subject, 'Toán'),
        grade: cleanGrade(grade, '5'),
        rows,
      };
    },
  },
  {
    id: 'thpt2025-en',
    label: 'Tiếng Anh THPT 2025 · 40 câu',
    badge: 'QĐ 764',
    description: '40 câu trắc nghiệm liên tục (0,25đ/câu · 50 phút): Quảng cáo, Tờ rơi, Sắp xếp, Điền câu, Đọc hiểu',
    build: (subject, grade) => {
      const rows: SpecRow[] = [
        { section: 1, first: 1, last: 6, points: 0.25, topic: 'Điền khuyết quảng cáo', outcome: 'Nhận biết từ loại, trật tự từ, rút gọn mệnh đề, giới từ, cụm từ cố định, dạng động từ.', form: 'Trắc nghiệm', level: 'Nhận biết' },
        { section: 1, first: 7, last: 12, points: 0.25, topic: 'Điền khuyết tờ rơi', outcome: 'Nhận biết từ vựng, cụm động từ, lượng từ, từ nối và ngữ pháp cơ bản trong ngữ cảnh.', form: 'Trắc nghiệm', level: 'Nhận biết' },
        { section: 1, first: 13, last: 16, points: 0.25, topic: 'Sắp xếp hội thoại / thư', outcome: 'Nhận biết mạch giao tiếp cơ bản để sắp xếp lời thoại ngắn và thư.', form: 'Trắc nghiệm', level: 'Nhận biết' },
        { section: 1, first: 17, last: 17, points: 0.25, topic: 'Sắp xếp đoạn văn', outcome: 'Thông hiểu liên kết ý để sắp xếp đúng thứ tự câu trong đoạn văn.', form: 'Trắc nghiệm', level: 'Thông hiểu' },
        { section: 1, first: 18, last: 22, points: 0.25, topic: 'Điền câu / mệnh đề vào đoạn văn', outcome: 'Thông hiểu cấu trúc câu, mệnh đề quan hệ, câu bị động và sự liên kết giữa các câu.', form: 'Trắc nghiệm', level: 'Thông hiểu' },
        { section: 1, first: 23, last: 28, points: 0.25, topic: 'Đọc hiểu đoạn văn 1', outcome: 'Thông hiểu thông tin chi tiết, từ đồng/trái nghĩa, tham chiếu và diễn giải câu.', form: 'Trắc nghiệm', level: 'Thông hiểu' },
        { section: 1, first: 29, last: 30, points: 0.25, topic: 'Đọc hiểu đoạn văn 1', outcome: 'Vận dụng tổng hợp thông tin theo đoạn và suy luận từ ngữ cảnh.', form: 'Trắc nghiệm', level: 'Vận dụng' },
        { section: 1, first: 31, last: 40, points: 0.25, topic: 'Đọc hiểu đoạn văn 2 (10 câu)', outcome: 'Vận dụng suy luận, chèn câu vào đoạn, tóm tắt đoạn và xác định ý chính toàn bài.', form: 'Trắc nghiệm', level: 'Vận dụng' },
      ];
      return {
        title: 'Ma trận đề Tiếng Anh chuẩn TN THPT 2025 (QĐ 764)',
        subject: 'Tiếng Anh',
        grade: '12',
        rows,
      };
    },
  },
  {
    id: 'cv7991-en',
    label: 'Tiếng Anh THCS · 5 phần',
    badge: '40-30-30',
    description: 'Listening (2đ) · Phonetics (1đ) · Lexico-Grammar (3đ) · Reading (2đ) · Writing (2đ)',
    build: (subject, grade) => {
      const rows: SpecRow[] = [
        { section: 1, first: 1, last: 4, points: 0.25, topic: 'PART A. Listening', outcome: 'Nghe nhận biết thông tin chính/chi tiết đơn giản.', form: 'Trắc nghiệm', level: 'Nhận biết' },
        { section: 1, first: 5, last: 8, points: 0.25, topic: 'PART A. Listening', outcome: 'Nghe hiểu chi tiết và suy luận ngắn từ hội thoại/độc thoại.', form: 'Trắc nghiệm', level: 'Thông hiểu' },
        { section: 2, first: 9, last: 12, points: 0.25, topic: 'PART B. Phonetics', outcome: 'Nhận biết cách phát âm phần gạch chân và vị trí trọng âm từ.', form: 'Trắc nghiệm', level: 'Nhận biết' },
        { section: 3, first: 13, last: 20, points: 0.25, topic: 'PART C. Lexico-Grammar', outcome: 'Nhận biết từ vựng, thì động từ, giới từ và cấu trúc ngữ pháp cơ bản.', form: 'Trắc nghiệm', level: 'Nhận biết' },
        { section: 3, first: 21, last: 24, points: 0.25, topic: 'PART C. Lexico-Grammar', outcome: 'Thông hiểu ngữ cảnh, chọn từ/cụm từ phù hợp hoặc giao tiếp ngắn.', form: 'Trắc nghiệm', level: 'Thông hiểu' },
        { section: 4, first: 25, last: 28, points: 0.25, topic: 'PART D. Reading', outcome: 'Đọc hiểu và điền từ phù hợp vào chỗ trống trong đoạn văn.', form: 'Trắc nghiệm', level: 'Thông hiểu' },
        { section: 4, first: 29, last: 32, points: 0.25, topic: 'PART D. Reading', outcome: 'Đọc hiểu văn bản, tìm ý chính, suy luận và trả lời câu hỏi.', form: 'Trắc nghiệm', level: 'Vận dụng' },
        { section: 5, first: 33, last: 36, points: 0.5, topic: 'PART E. Writing', outcome: 'Viết lại câu giữ nguyên nghĩa hoặc sắp xếp/viết câu hoàn chỉnh.', form: 'Tự luận', level: 'Vận dụng' },
      ];
      return {
        title: 'Ma trận đề kiểm tra Tiếng Anh 5 phần (CV 7991)',
        subject: 'Tiếng Anh',
        grade: '8',
        rows,
      };
    },
  },
  {
    id: 'cv3175-lit',
    label: 'Ngữ văn · Đọc hiểu & Viết',
    badge: 'CV 3175',
    description: 'Phần I. Đọc hiểu (4đ · 5 câu) · Phần II. Viết (6đ · NLXH 2đ + NLVH 4đ)',
    build: (subject, grade) => {
      const rows: SpecRow[] = [
        { section: 1, first: 1, last: 2, points: 0.5, topic: 'I. Đọc hiểu', outcome: 'Nhận biết thể loại, phương thức biểu đạt, ngôi kể, chi tiết hoặc biện pháp tu từ trong văn bản.', form: 'Tự luận', level: 'Nhận biết' },
        { section: 1, first: 3, last: 4, points: 1, topic: 'I. Đọc hiểu', outcome: 'Thông hiểu tác dụng biện pháp tu từ, ý nghĩa chi tiết và tư tưởng/thông điệp của văn bản.', form: 'Tự luận', level: 'Thông hiểu' },
        { section: 1, first: 5, last: 5, points: 1, topic: 'I. Đọc hiểu', outcome: 'Vận dụng rút ra bài học, bày tỏ quan điểm cá nhân hợp lý, thuyết phục.', form: 'Tự luận', level: 'Vận dụng' },
        { section: 2, first: 1, last: 1, points: 2, topic: 'II. Viết – Nghị luận xã hội', outcome: 'Viết đoạn/bài nghị luận xã hội (~200 chữ) trình bày quan điểm về vấn đề gợi ra từ ngữ liệu.', form: 'Tự luận', level: 'Vận dụng' },
        { section: 2, first: 2, last: 2, points: 4, topic: 'II. Viết – Nghị luận văn học', outcome: 'Viết bài văn nghị luận phân tích, đánh giá nội dung và đặc sắc nghệ thuật của tác phẩm/đoạn trích.', form: 'Tự luận', level: 'Vận dụng' },
      ];
      return {
        title: 'Ma trận đề kiểm tra Ngữ văn (CV 3175)',
        subject: 'Ngữ văn',
        grade: '12',
        rows,
      };
    },
  },
];

/** Computes percentage share of points by cognitive level for quick CV 7991 / TT 27 auditing. */
export function levelBreakdown(m: ExamMatrix): Array<{ level: string; points: number; count: number; pct: number }> {
  const totalPts = m.rows.reduce((s, r) => s + (r.last - r.first + 1) * r.points, 0);
  const map = new Map<string, { points: number; count: number }>();
  for (const r of m.rows) {
    const c = Math.max(0, r.last - r.first + 1);
    const cur = map.get(r.level) ?? { points: 0, count: 0 };
    cur.count += c;
    cur.points += c * r.points;
    map.set(r.level, cur);
  }
  return Array.from(map.entries()).map(([level, v]) => ({
    level,
    points: v.points,
    count: v.count,
    pct: totalPts > 0 ? Math.round((v.points / totalPts) * 1000) / 10 : 0,
  }));
}
