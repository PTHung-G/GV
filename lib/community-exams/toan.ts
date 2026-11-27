import { buildCommunityExam, type RawCommunityExam } from './builders';

const TOAN_12_CUBIC_SVG =
  '<figure class="doc-figure" contenteditable="false"><svg viewBox="0 0 280 185" width="268" height="176" xmlns="http://www.w3.org/2000/svg">' +
  '<defs><marker id="t12-arr" viewBox="0 0 8 8" refX="6" refY="4" markerWidth="6" markerHeight="6" orient="auto"><path d="M 0 1 L 7 4 L 0 7 z" fill="#18181b"/></marker></defs>' +
  '<line x1="20" y1="125" x2="262" y2="125" stroke="#18181b" stroke-width="1.4" marker-end="url(#t12-arr)"/>' +
  '<line x1="120" y1="172" x2="120" y2="14" stroke="#18181b" stroke-width="1.4" marker-end="url(#t12-arr)"/>' +
  '<text x="255" y="140" font-size="11" font-style="italic" fill="#18181b">x</text>' +
  '<text x="128" y="22" font-size="11" font-style="italic" fill="#18181b">y</text>' +
  '<text x="107" y="139" font-size="11" fill="#18181b">O</text>' +
  '<text x="76" y="140" font-size="11" fill="#18181b">-1</text>' +
  '<text x="153" y="140" font-size="11" fill="#18181b">1</text>' +
  '<text x="126" y="96" font-size="11" fill="#18181b">2</text>' +
  '<text x="126" y="64" font-size="11" fill="#18181b">4</text>' +
  '<line x1="84" y1="61" x2="120" y2="61" stroke="#71717a" stroke-width="1" stroke-dasharray="3 3"/>' +
  '<line x1="84" y1="61" x2="84" y2="125" stroke="#71717a" stroke-width="1" stroke-dasharray="3 3"/>' +
  '<path d="M 41 168 C 56 108, 70 61, 84 61 C 102 61, 138 125, 156 125 C 170 125, 184 82, 198 20" fill="none" stroke="#2383e2" stroke-width="2.2"/>' +
  '<circle cx="84" cy="61" r="3" fill="#18181b"/>' +
  '<circle cx="120" cy="93" r="3" fill="#18181b"/>' +
  '<circle cx="156" cy="125" r="3" fill="#18181b"/>' +
  '</svg></figure>';

const TOAN_9_SEMICIRCLE_SVG =
  '<figure class="doc-figure" contenteditable="false"><svg viewBox="0 0 240 135" width="228" height="128" xmlns="http://www.w3.org/2000/svg">' +
  '<path d="M 30 110 A 90 90 0 0 1 210 110 Z" fill="none" stroke="#18181b" stroke-width="1.6"/>' +
  '<line x1="30" y1="110" x2="66" y2="38" stroke="#2383e2" stroke-width="1.6"/>' +
  '<line x1="210" y1="110" x2="66" y2="38" stroke="#2383e2" stroke-width="1.6"/>' +
  '<line x1="66" y1="38" x2="66" y2="110" stroke="#71717a" stroke-width="1.2" stroke-dasharray="3 3"/>' +
  '<polyline points="66,102 74,102 74,110" fill="none" stroke="#18181b" stroke-width="1"/>' +
  '<circle cx="120" cy="110" r="2.2" fill="#18181b"/>' +
  '<circle cx="66" cy="38" r="2.4" fill="#2383e2"/>' +
  '<text x="19" y="122" font-size="11" fill="#18181b">B</text>' +
  '<text x="62" y="124" font-size="11" fill="#18181b">H</text>' +
  '<text x="116" y="124" font-size="11" fill="#18181b">O</text>' +
  '<text x="213" y="122" font-size="11" fill="#18181b">C</text>' +
  '<text x="61" y="30" font-size="11" fill="#18181b">A</text>' +
  '</svg></figure>';

export const TOAN_EXAMS: RawCommunityExam[] = [
  // =========================================================================
  // 1. TOÁN 12 — CHUẨN TN THPT 2025 (QĐ 764/BGDĐT) — 22 CÂU (10,0 ĐIỂM)
  // =========================================================================
  buildCommunityExam({
    slug: 'de-thi-thu-tn-thpt-2025-mon-toan-12-4-phan-chuan-gdpt-2018-a1111111-1111-4111-8111-111111111101',
    title: 'Đề luyện tập Toán 12 — Theo cấu trúc TN THPT 2025 (22 câu)',
    subject: 'toan',
    grade: 12,
    author: 'Thầy Minh Quân',
    copies: 148,
    durationMinutes: 90,
    examStandard: 'Chuẩn TN THPT 2025 (QĐ 764/BGDĐT)',
    departmentLine: 'BỘ ĐỀ ÔN TẬP THAM KHẢO',
    schoolLine: 'BIÊN SOẠN: THẦY MINH QUÂN',
    examHeading: 'ĐỀ LUYỆN TẬP THEO CẤU TRÚC TN THPT 2025',
    subjectGradeLine: 'Môn: Toán – Lớp 12',
    code: '0101',
    numbering: 'restart',
    mcTitle: 'PHẦN I. Câu trắc nghiệm nhiều phương án lựa chọn (3,0 điểm)',
    mcNote: 'Thí sinh trả lời từ câu 1 đến câu 12. Mỗi câu hỏi thí sinh chỉ chọn một phương án (0,25 điểm/câu).',
    mcPointsEach: '0,25',
    mc: [
      {
        stem: 'Cho hàm số $y = x^3 - 3x + 2$ có đồ thị như hình vẽ bên dưới. Giá trị cực tiểu của hàm số đã cho bằng',
        figureHtml: TOAN_12_CUBIC_SVG,
        options: ['$4$.', '$0$.', '$1$.', '$-1$.'],
        answer: 'B',
        explanation: 'Hàm số đạt cực tiểu tại $x = 1$ với giá trị cực tiểu $y_{\\text{CT}} = 0$.',
      },
      {
        stem: 'Tiệm cận đứng và tiệm cận ngang của đồ thị hàm số $y = \\dfrac{2x - 1}{x + 3}$ lần lượt là',
        options: [
          '$x = -3$ và $y = 2$.',
          '$x = 3$ và $y = 2$.',
          '$x = 2$ và $y = -3$.',
          '$x = -3$ và $y = -1$.',
        ],
        answer: 'A',
        explanation: 'Mẫu triệt tiêu tại $x = -3$ (tử khác $0$) và $\\lim_{x\\to\\pm\\infty} y = 2$.',
      },
      {
        stem: 'Đồ thị hàm số $y = \\dfrac{x^2 + 2x - 1}{x - 1}$ có đường tiệm cận xiên là',
        options: ['$y = x + 1$.', '$y = x - 1$.', '$y = x + 3$.', '$y = x + 2$.'],
        answer: 'C',
        explanation: 'Ta có $y = x + 3 + \\dfrac{2}{x - 1}$ nên tiệm cận xiên là $y = x + 3$.',
      },
      {
        stem: 'Hàm số $y = -x^3 + 3x^2 - 4$ đồng biến trên khoảng nào dưới đây?',
        options: ['$(-\\infty; 0)$.', '$(2; +\\infty)$.', '$(-2; 0)$.', '$(0; 2)$.'],
        answer: 'D',
        explanation: '$y\' = -3x^2 + 6x \\gt 0 \\Leftrightarrow 0 \\lt x \\lt 2$.',
      },
      {
        stem: 'Họ tất cả các nguyên hàm của hàm số $f(x) = 3x^2 - \\sin x + e^x$ là',
        options: [
          '$x^3 - \\cos x + e^x + C$.',
          '$x^3 + \\cos x + e^x + C$.',
          '$6x - \\cos x + e^x + C$.',
          '$3x^3 + \\cos x + e^x + C$.',
        ],
        answer: 'B',
        explanation: '$\\int (3x^2 - \\sin x + e^x)\\,dx = x^3 + \\cos x + e^x + C$.',
      },
      {
        stem: 'Biết $\\int_{1}^{4} f(x)\\,dx = 6$ và $\\int_{1}^{4} g(x)\\,dx = -2$. Giá trị của tích phân $I = \\int_{1}^{4} \\big[2f(x) - 3g(x)\\big]\\,dx$ bằng',
        options: ['$6$.', '$10$.', '$18$.', '$14$.'],
        answer: 'C',
        explanation: '$I = 2 \\cdot 6 - 3 \\cdot (-2) = 12 + 6 = 18$.',
      },
      {
        stem: 'Cho hình phẳng $(H)$ giới hạn bởi đồ thị hàm số $y = \\sqrt{x}$, trục hoành và hai đường thẳng $x = 1$, $x = 4$. Thể tích khối tròn xoay tạo thành khi quay $(H)$ quanh trục $Ox$ bằng',
        options: ['$\\dfrac{15\\pi}{2}$.', '$\\dfrac{15}{2}$.', '$\\dfrac{14\\pi}{3}$.', '$8\\pi$.'],
        answer: 'A',
        explanation: '$V = \\pi \\int_{1}^{4} x\\,dx = \\pi \\left.\\dfrac{x^2}{2}\\right|_{1}^{4} = \\dfrac{15\\pi}{2}$.',
      },
      {
        stem: 'Một mẫu số liệu ghép nhóm về chiều cao (cm) của $40$ học sinh lớp 12A gồm các nhóm $[150; 155)$, $[155; 160)$, $[160; 165)$, $[165; 170)$, $[170; 175)$ với tần số tương ứng là $4$, $8$, $14$, $10$, $4$. Khoảng biến thiên của mẫu số liệu ghép nhóm này bằng',
        options: ['$20\\text{ cm}$.', '$14\\text{ cm}$.', '$15\\text{ cm}$.', '$25\\text{ cm}$.'],
        answer: 'D',
        explanation: 'Khoảng biến thiên $R = 175 - 150 = 25\\text{ cm}$.',
      },
      {
        stem: 'Trong không gian $Oxyz$, cho hai vectơ $\\vec{u} = (2; -1; 3)$ và $\\vec{v} = (1; 4; -2)$. Tích vô hướng $\\vec{u} \\cdot \\vec{v}$ bằng',
        options: ['$-8$.', '$4$.', '$-4$.', '$12$.'],
        answer: 'A',
        explanation: '$\\vec{u} \\cdot \\vec{v} = 2 \\cdot 1 + (-1) \\cdot 4 + 3 \\cdot (-2) = -8$.',
      },
      {
        stem: 'Trong không gian $Oxyz$, mặt phẳng $(P)$ đi qua điểm $M(1; -2; 3)$ và có vectơ pháp tuyến $\\vec{n} = (2; 1; -1)$ có phương trình là',
        options: [
          '$2x + y - z - 3 = 0$.',
          '$2x + y - z + 3 = 0$.',
          '$x - 2y + 3z - 3 = 0$.',
          '$2x - y - z + 3 = 0$.',
        ],
        answer: 'B',
        explanation: '$2(x - 1) + (y + 2) - (z - 3) = 0 \\Leftrightarrow 2x + y - z + 3 = 0$.',
      },
      {
        stem: 'Cho hai biến cố $A$ và $B$ có $P(A) = 0{,}6$, $P(B) = 0{,}5$ và $P(A \\cap B) = 0{,}3$. Xác suất có điều kiện $P(A \\mid B)$ bằng',
        options: ['$0{,}5$.', '$0{,}3$.', '$0{,}6$.', '$0{,}8$.'],
        answer: 'C',
        explanation: '$P(A \\mid B) = \\dfrac{P(A \\cap B)}{P(B)} = \\dfrac{0{,}3}{0{,}5} = 0{,}6$.',
      },
      {
        stem: 'Trong không gian $Oxyz$, đường thẳng $d: \\dfrac{x - 2}{3} = \\dfrac{y + 1}{-2} = \\dfrac{z - 4}{1}$ đi qua điểm nào dưới đây?',
        options: ['$M(-2; 1; -4)$.', '$N(3; -2; 1)$.', '$P(2; 1; 4)$.', '$Q(2; -1; 4)$.'],
        answer: 'D',
        explanation: 'Thay tọa độ $Q(2; -1; 4)$ vào phương trình chính tắc được ba tỉ số đều bằng $0$.',
      },
    ],
    tfTitle: 'PHẦN II. Câu trắc nghiệm đúng sai (4,0 điểm)',
    tfNote: 'Thí sinh trả lời từ câu 1 đến câu 4. Trong mỗi ý a), b), c), d) ở mỗi câu, thí sinh chọn đúng hoặc sai (1,0 điểm/câu theo thang điểm QĐ 764/BGDĐT).',
    tfPointsEach: '1,0',
    tf: [
      {
        stem: 'Cho hàm số $f(x) = \\ln(x^2 + 1) - x$ xác định trên $\\mathbb{R}$.',
        statements: [
          '$f(0) = 0$.',
          'Đạo hàm của hàm số là $f\'(x) = \\dfrac{2x}{x^2 + 1} - 1$ với mọi $x \\in \\mathbb{R}$.',
          'Phương trình $f\'(x) = 0$ có đúng hai nghiệm thực phân biệt.',
          'Giá trị lớn nhất của hàm số $f(x)$ trên đoạn $[0; 2]$ bằng $0$.',
        ],
        answer: 'ĐĐSĐ',
        explanation: '$f\'(x) = \\dfrac{-(x - 1)^2}{x^2 + 1} \\le 0$ chỉ bằng $0$ tại $x = 1$ (nghiệm duy nhất), nên $f$ nghịch biến trên $\\mathbb{R}$ và $\\max_{[0;2]} f(x) = f(0) = 0$.',
      },
      {
        stem: 'Một ô tô đang chạy với vận tốc $20\\text{ m/s}$ thì người lái đạp phanh; kể từ thời điểm đó, ô tô chuyển động chậm dần đều với vận tốc $v(t) = 20 - 4t\\text{ (m/s)}$, trong đó $t$ (giây) là thời gian tính từ lúc đạp phanh đến khi xe dừng hẳn.',
        statements: [
          'Vận tốc của ô tô tại thời điểm $t = 2\\text{ s}$ là $12\\text{ m/s}$.',
          'Ô tô dừng hẳn sau $4$ giây kể từ lúc đạp phanh.',
          'Quãng đường ô tô đi được từ lúc đạp phanh đến khi dừng hẳn là $50\\text{ m}$.',
          'Trong $2$ giây cuối cùng trước khi dừng hẳn, ô tô đi được quãng đường lớn hơn $10\\text{ m}$.',
        ],
        answer: 'ĐSĐS',
        explanation: '$v(2) = 12$; xe dừng khi $20 - 4t = 0 \\Leftrightarrow t = 5\\text{ s}$; $S = \\int_0^5 (20 - 4t)\\,dt = 50\\text{ m}$; trong $2$ giây cuối $S_{3\\to 5} = \\int_3^5 (20 - 4t)\\,dt = 8\\text{ m} \\lt 10\\text{ m}$.',
      },
      {
        stem: 'Trong không gian $Oxyz$, cho mặt cầu $(S): (x - 1)^2 + (y + 2)^2 + (z - 2)^2 = 25$ và mặt phẳng $(P): 2x - 2y + z + 7 = 0$.',
        statements: [
          'Tâm của mặt cầu $(S)$ là điểm $I(-1; 2; -2)$.',
          'Bán kính của mặt cầu $(S)$ bằng $R = 5$.',
          'Khoảng cách từ tâm $I$ của mặt cầu $(S)$ đến mặt phẳng $(P)$ bằng $5$.',
          'Mặt phẳng $(P)$ cắt mặt cầu $(S)$ theo một đường tròn có bán kính $r = 3$.',
        ],
        answer: 'SĐĐS',
        explanation: 'Tâm $I(1; -2; 2)$, bán kính $R = 5$; $d(I, (P)) = \\dfrac{|2 + 4 + 2 + 7|}{\\sqrt{4 + 4 + 1}} = \\dfrac{15}{3} = 5 = R$ nên $(P)$ tiếp xúc với $(S)$.',
      },
      {
        stem: 'Một xưởng lắp ráp có hai dây chuyền I và II cùng sản xuất một loại linh kiện. Dây chuyền I sản xuất $60\\%$ tổng sản phẩm với tỉ lệ phế phẩm là $2\\%$; dây chuyền II sản xuất $40\\%$ tổng sản phẩm với tỉ lệ phế phẩm là $5\\%$. Chọn ngẫu nhiên một linh kiện của xưởng. Gọi $A$ là biến cố "linh kiện do dây chuyền I sản xuất", $B$ là biến cố "linh kiện là phế phẩm".',
        statements: [
          '$P(A) = 0{,}6$ và $P(\\overline{A}) = 0{,}4$.',
          'Xác suất có điều kiện $P(B \\mid \\overline{A}) = 0{,}05$.',
          'Xác suất để linh kiện được chọn là phế phẩm bằng $0{,}032$.',
          'Biết linh kiện được chọn là phế phẩm, xác suất để linh kiện đó do dây chuyền I sản xuất là $0{,}625$.',
        ],
        answer: 'ĐĐĐS',
        explanation: '$P(B) = 0{,}6 \\cdot 0{,}02 + 0{,}4 \\cdot 0{,}05 = 0{,}032$; theo Bayes $P(A \\mid B) = \\dfrac{0{,}012}{0{,}032} = 0{,}375$.',
      },
    ],
    shortTitle: 'PHẦN III. Câu trắc nghiệm trả lời ngắn (3,0 điểm)',
    shortNote: 'Thí sinh trả lời từ câu 1 đến câu 6 (0,5 điểm/câu).',
    shortPointsEach: '0,5',
    short: [
      {
        stem: 'Một doanh nghiệp dự định sản xuất $x$ sản phẩm mỗi ngày ($x \\in \\mathbb{N}^*$) với hàm doanh thu $R(x) = 120x - x^2$ và hàm chi phí $C(x) = 20x + 400$ (đơn vị: triệu đồng). Hỏi doanh nghiệp cần sản xuất bao nhiêu sản phẩm mỗi ngày để lợi nhuận đạt giá trị lớn nhất?',
        answer: '50',
        explanation: 'Lợi nhuận $L(x) = -x^2 + 100x - 400$, đạt cực đại tại $x = 50$.',
      },
      {
        stem: 'Tính diện tích hình phẳng giới hạn bởi đồ thị hai hàm số $y = x^2 - 2x$ và $y = x$.',
        answer: '4,5',
        explanation: 'Hoành độ giao điểm $x = 0, x = 3$; $S = \\int_0^3 (3x - x^2)\\,dx = \\dfrac{9}{2} = 4{,}5$.',
      },
      {
        stem: 'Khảo sát thời gian tự học mỗi ngày (đơn vị: giờ) của $20$ học sinh, ta thu được mẫu số liệu ghép nhóm gồm các lớp $[0; 1)$, $[1; 2)$, $[2; 3)$, $[3; 4)$ với tần số tương ứng là $2$, $6$, $8$, $4$. Tính số trung bình của mẫu số liệu ghép nhóm trên.',
        answer: '2,2',
        explanation: '$\\bar{x} = \\dfrac{2 \\cdot 0{,}5 + 6 \\cdot 1{,}5 + 8 \\cdot 2{,}5 + 4 \\cdot 3{,}5}{20} = \\dfrac{44}{20} = 2{,}2$.',
      },
      {
        stem: 'Cho hình chóp $S.ABCD$ có đáy $ABCD$ là hình chữ nhật với $AB = 14$, $AD = 21$, cạnh bên $SA$ vuông góc với mặt phẳng đáy và $SA = 7$. Tính khoảng cách từ điểm $A$ đến mặt phẳng $(SBD)$.',
        answer: '6',
        explanation: '$\\dfrac{1}{d^2} = \\dfrac{1}{AB^2} + \\dfrac{1}{AD^2} + \\dfrac{1}{SA^2} = \\dfrac{1}{196} + \\dfrac{1}{441} + \\dfrac{1}{49} = \\dfrac{1}{36} \\Rightarrow d = 6$.',
      },
      {
        stem: 'Trong không gian $Oxyz$ (đơn vị trên mỗi trục là mét), một thiết bị bay không người lái bay theo đường thẳng đi qua hai điểm $A(1; 2; 3)$ và $B(4; 6; 15)$. Khi thiết bị bay đến điểm $M$ thuộc mặt phẳng $(P): 2x + y - z + 3 = 0$, hãy tính cao độ $z_M$ của điểm $M$.',
        answer: '27',
        explanation: 'Đường thẳng $AB$: $x = 1 + 3t, y = 2 + 4t, z = 3 + 12t$; thay vào $(P)$ được $-2t + 4 = 0 \\Rightarrow t = 2 \\Rightarrow z_M = 27$.',
      },
      {
        stem: 'Một hộp chứa $5$ viên bi đỏ và $3$ viên bi xanh có cùng kích thước và khối lượng. Lấy ngẫu nhiên đồng thời $2$ viên bi từ hộp. Biết rằng trong $2$ viên bi lấy ra có ít nhất $1$ viên bi đỏ, tính xác suất để cả $2$ viên bi lấy ra đều có màu đỏ.',
        answer: '0,4',
        explanation: 'Số cách lấy có ít nhất $1$ bi đỏ là $C_8^2 - C_3^2 = 25$; số cách lấy $2$ bi đỏ là $C_5^2 = 10$; xác suất $\\dfrac{10}{25} = 0{,}4$.',
      },
    ],
  }),

  // =========================================================================
  // 2. TOÁN 11 — GIỮA KÌ I (CÔNG VĂN 7991/BGDĐT) — 21 CÂU (10,0 ĐIỂM)
  // =========================================================================
  buildCommunityExam({
    slug: 'de-kiem-tra-giua-ky-i-toan-11-ham-so-luong-giac-va-day-so-a1111111-1111-4111-8111-111111111113',
    title: 'Đề ôn tập giữa kì I môn Toán 11 (Hàm số lượng giác & Dãy số)',
    subject: 'toan',
    grade: 11,
    author: 'Thầy Hoàng Nam',
    copies: 88,
    durationMinutes: 90,
    examStandard: 'Chuẩn Công văn 7991/BGDĐT',
    departmentLine: 'BỘ ĐỀ ÔN TẬP THAM KHẢO',
    schoolLine: 'BIÊN SOẠN: THẦY HOÀNG NAM',
    examHeading: 'ĐỀ ÔN TẬP THAM KHẢO GIỮA HỌC KÌ I',
    subjectGradeLine: 'Môn: Toán – Lớp 11',
    code: '1101',
    numbering: 'restart',
    mcTitle: 'PHẦN I. Câu trắc nghiệm nhiều phương án lựa chọn (3,0 điểm)',
    mcNote: 'Thí sinh trả lời từ câu 1 đến câu 12. Mỗi câu hỏi thí sinh chỉ chọn một phương án (0,25 điểm/câu).',
    mcPointsEach: '0,25',
    mc: [
      {
        stem: 'Góc có số đo $120^\\circ$ đổi sang đơn vị radian là',
        options: ['$\\dfrac{\\pi}{3}$.', '$\\dfrac{3\\pi}{4}$.', '$\\dfrac{2\\pi}{3}$.', '$\\dfrac{5\\pi}{6}$.'],
        answer: 'C',
        explanation: '$120^\\circ = \\dfrac{120\\pi}{180} = \\dfrac{2\\pi}{3}$.',
      },
      {
        stem: 'Cho $\\sin \\alpha = \\dfrac{3}{5}$ với $\\dfrac{\\pi}{2} \\lt \\alpha \\lt \\pi$. Giá trị của $\\cos \\alpha$ bằng',
        options: ['$-\\dfrac{4}{5}$.', '$\\dfrac{4}{5}$.', '$-\\dfrac{3}{4}$.', '$\\dfrac{2}{5}$.'],
        answer: 'A',
        explanation: 'Vì $\\alpha$ thuộc góc phần tư thứ II nên $\\cos \\alpha = -\\sqrt{1 - \\dfrac{9}{25}} = -\\dfrac{4}{5}$.',
      },
      {
        stem: 'Với mọi góc lượng giác $\\alpha$, công thức nào dưới đây là đúng?',
        options: [
          '$\\sin 2\\alpha = \\sin \\alpha \\cos \\alpha$.',
          '$\\cos 2\\alpha = 1 - 2\\cos^2 \\alpha$.',
          '$\\cos 2\\alpha = \\cos^2 \\alpha + \\sin^2 \\alpha$.',
          '$\\cos 2\\alpha = 2\\cos^2 \\alpha - 1$.',
        ],
        answer: 'D',
        explanation: 'Theo công thức nhân đôi: $\\cos 2\\alpha = 2\\cos^2 \\alpha - 1$.',
      },
      {
        stem: 'Tập xác định của hàm số $y = \\tan x$ là',
        options: [
          '$\\mathbb{R} \\setminus \\{k\\pi \\mid k \\in \\mathbb{Z}\\}$.',
          '$\\mathbb{R} \\setminus \\left\\{\\dfrac{\\pi}{2} + k\\pi \\mid k \\in \\mathbb{Z}\\right\\}$.',
          '$\\mathbb{R} \\setminus \\left\\{\\dfrac{\\pi}{2} + k2\\pi \\mid k \\in \\mathbb{Z}\\right\\}$.',
          '$\\mathbb{R}$.',
        ],
        answer: 'B',
        explanation: '$\\tan x$ xác định khi $\\cos x \\ne 0 \\Leftrightarrow x \\ne \\dfrac{\\pi}{2} + k\\pi\\ (k \\in \\mathbb{Z})$.',
      },
      {
        stem: 'Nghiệm của phương trình $\\cos x = \\dfrac{1}{2}$ là',
        options: [
          '$x = \\pm \\dfrac{\\pi}{3} + k2\\pi\\ (k \\in \\mathbb{Z})$.',
          '$x = \\pm \\dfrac{\\pi}{6} + k2\\pi\\ (k \\in \\mathbb{Z})$.',
          '$x = \\pm \\dfrac{\\pi}{3} + k\\pi\\ (k \\in \\mathbb{Z})$.',
          '$x = \\dfrac{\\pi}{3} + k2\\pi\\ (k \\in \\mathbb{Z})$.',
        ],
        answer: 'A',
        explanation: '$\\cos x = \\cos\\dfrac{\\pi}{3} \\Leftrightarrow x = \\pm\\dfrac{\\pi}{3} + k2\\pi\\ (k \\in \\mathbb{Z})$.',
      },
      {
        stem: 'Cho dãy số $(u_n)$ với công thức số hạng tổng quát $u_n = \\dfrac{2n - 1}{n + 1}$. Số hạng thứ $5$ của dãy số là',
        options: ['$\\dfrac{7}{5}$.', '$\\dfrac{5}{3}$.', '$\\dfrac{3}{2}$.', '$\\dfrac{9}{5}$.'],
        answer: 'C',
        explanation: '$u_5 = \\dfrac{2 \\cdot 5 - 1}{5 + 1} = \\dfrac{9}{6} = \\dfrac{3}{2}$.',
      },
      {
        stem: 'Cho cấp số cộng $(u_n)$ có số hạng đầu $u_1 = -3$ và công sai $d = 4$. Giá trị của $u_{10}$ bằng',
        options: ['$37$.', '$33$.', '$29$.', '$36$.'],
        answer: 'B',
        explanation: '$u_{10} = u_1 + 9d = -3 + 36 = 33$.',
      },
      {
        stem: 'Cho cấp số cộng $(u_n)$ có $u_1 = 2$ và $d = 3$. Tổng $10$ số hạng đầu tiên $S_{10}$ của cấp số cộng bằng',
        options: ['$145$.', '$160$.', '$135$.', '$155$.'],
        answer: 'D',
        explanation: '$S_{10} = \\dfrac{10}{2}(2 \\cdot 2 + 9 \\cdot 3) = 5 \\cdot 31 = 155$.',
      },
      {
        stem: 'Cho cấp số nhân $(u_n)$ có $u_1 = 3$ và công bội $q = -2$. Số hạng $u_5$ bằng',
        options: ['$48$.', '$-48$.', '$-24$.', '$96$.'],
        answer: 'A',
        explanation: '$u_5 = u_1 q^4 = 3 \\cdot (-2)^4 = 48$.',
      },
      {
        stem: 'Cho cấp số nhân $(u_n)$ có $u_1 = 2$ và công bội $q = 3$. Tổng $4$ số hạng đầu của cấp số nhân là',
        options: ['$78$.', '$80$.', '$82$.', '$242$.'],
        answer: 'B',
        explanation: '$S_4 = 2 \\cdot \\dfrac{3^4 - 1}{3 - 1} = 80$.',
      },
      {
        stem: 'Trong không gian, cho hai đường thẳng phân biệt $a$ và $b$ cùng song song với đường thẳng $c$. Khẳng định nào sau đây đúng?',
        options: [
          '$a$ và $b$ cắt nhau.',
          '$a$ và $b$ chéo nhau.',
          '$a$ và $b$ song song với nhau.',
          '$a$ và $b$ vuông góc với nhau.',
        ],
        answer: 'C',
        explanation: 'Hai đường thẳng phân biệt cùng song song với đường thẳng thứ ba thì song song với nhau.',
      },
      {
        stem: 'Cho hình chóp $S.ABCD$ có đáy $ABCD$ là hình bình hành. Gọi $M, N$ lần lượt là trung điểm của $SA$ và $SB$. Đường thẳng $MN$ song song với mặt phẳng nào dưới đây?',
        options: ['$(SAB)$.', '$(SAD)$.', '$(SBC)$.', '$(ABCD)$.'],
        answer: 'D',
        explanation: '$MN$ là đường trung bình của $\\triangle SAB$ nên $MN \\parallel AB \\subset (ABCD)$ và $MN \\not\\subset (ABCD)$.',
      },
    ],
    tfTitle: 'PHẦN II. Câu trắc nghiệm đúng sai (2,0 điểm)',
    tfNote: 'Thí sinh trả lời từ câu 1 đến câu 2. Trong mỗi ý a), b), c), d) ở mỗi câu, thí sinh chọn đúng hoặc sai (1,0 điểm/câu).',
    tfPointsEach: '1,0',
    tf: [
      {
        stem: 'Cho phương trình lượng giác $\\sin\\left(2x - \\dfrac{\\pi}{6}\\right) = \\dfrac{1}{2}$.',
        statements: [
          'Giá trị $x = \\dfrac{\\pi}{6}$ là một nghiệm của phương trình.',
          'Phương trình có nghiệm là $x = \\dfrac{\\pi}{6} + k\\pi$ hoặc $x = \\dfrac{\\pi}{2} + k\\pi$ ($k \\in \\mathbb{Z}$).',
          'Trên đoạn $[0; \\pi]$, phương trình có đúng $3$ nghiệm.',
          'Tổng tất cả các nghiệm của phương trình trên đoạn $[0; \\pi]$ bằng $\\dfrac{2\\pi}{3}$.',
        ],
        answer: 'ĐĐSĐ',
        explanation: 'Trên $[0; \\pi]$ phương trình chỉ có $2$ nghiệm là $x = \\dfrac{\\pi}{6}$ và $x = \\dfrac{\\pi}{2}$, tổng của chúng là $\\dfrac{2\\pi}{3}$.',
      },
      {
        stem: 'Một rạp hát có $15$ hàng ghế, hàng đầu tiên có $18$ ghế và mỗi hàng phía sau nhiều hơn hàng liền trước $2$ ghế.',
        statements: [
          'Số ghế ở mỗi hàng lập thành một cấp số cộng có $u_1 = 18$ và công sai $d = 2$.',
          'Hàng ghế thứ $10$ của rạp hát có $38$ ghế.',
          'Hàng ghế cuối cùng (hàng thứ $15$) có $46$ ghế.',
          'Tổng số ghế của cả rạp hát là $480$ ghế.',
        ],
        answer: 'ĐSĐĐ',
        explanation: '$u_{10} = 18 + 9 \\cdot 2 = 36$; $u_{15} = 18 + 14 \\cdot 2 = 46$; $S_{15} = \\dfrac{15(18 + 46)}{2} = 480$.',
      },
    ],
    shortTitle: 'PHẦN III. Câu trắc nghiệm trả lời ngắn (2,0 điểm)',
    shortNote: 'Thí sinh trả lời từ câu 1 đến câu 4 (0,5 điểm/câu).',
    shortPointsEach: '0,5',
    short: [
      {
        stem: 'Tìm giá trị lớn nhất của hàm số $y = 3\\sin x - 4\\cos x + 7$.',
        answer: '12',
        explanation: '$|3\\sin x - 4\\cos x| \\le \\sqrt{3^2 + (-4)^2} = 5 \\Rightarrow y_{\\max} = 5 + 7 = 12$.',
      },
      {
        stem: 'Cho dãy số $(u_n)$ xác định bởi $u_1 = 2$ và $u_{n+1} = 2u_n + 1$ với mọi $n \\ge 1$. Tính $u_5$.',
        answer: '47',
        explanation: '$u_2 = 5$, $u_3 = 11$, $u_4 = 23$, $u_5 = 47$.',
      },
      {
        stem: 'Một cấp số nhân $(u_n)$ có các số hạng đều dương, biết $u_2 = 6$ và $u_5 = 48$. Tính tổng $6$ số hạng đầu của cấp số nhân đó.',
        answer: '189',
        explanation: '$q^3 = \\dfrac{48}{6} = 8 \\Rightarrow q = 2, u_1 = 3$; $S_6 = 3 \\cdot \\dfrac{2^6 - 1}{2 - 1} = 189$.',
      },
      {
        stem: 'Cho hình chóp $S.ABCD$ có đáy $ABCD$ là hình thang với $AB \\parallel CD$ và $AB = 12$. Gọi $M$ là trung điểm của cạnh $SA$. Mặt phẳng $(MCD)$ cắt cạnh $SB$ tại điểm $P$. Tính độ dài đoạn thẳng $MP$.',
        answer: '6',
        explanation: 'Giao tuyến $MP$ song song với $AB$ nên $P$ là trung điểm $SB$ và $MP = \\dfrac{AB}{2} = 6$.',
      },
    ],
    essayTitle: 'PHẦN IV. Tự luận (3,0 điểm)',
    essayNote: 'Thí sinh trình bày đầy đủ lời giải các câu từ 1 đến 3 (1,0 điểm/câu).',
    essay: [
      {
        stem: 'Giải phương trình lượng giác $2\\cos^2 x - 3\\cos x + 1 = 0$.',
        answer: '$x = k2\\pi$ hoặc $x = \\pm\\dfrac{\\pi}{3} + k2\\pi\\ (k \\in \\mathbb{Z})$',
        points: '1,0',
        steps: [
          {
            text: 'Giải phương trình bậc hai theo $\\cos x$ thu được $\\cos x = 1$ hoặc $\\cos x = \\dfrac{1}{2}$',
            points: '0,5',
          },
          {
            text: 'Kết luận họ nghiệm $x = k2\\pi$ và $x = \\pm\\dfrac{\\pi}{3} + k2\\pi\\ (k \\in \\mathbb{Z})$',
            points: '0,5',
          },
        ],
      },
      {
        stem: 'Tìm số hạng đầu $u_1$, công sai $d$ và tổng $20$ số hạng đầu $S_{20}$ của cấp số cộng $(u_n)$ biết $\\begin{cases} u_2 + u_5 = 25 \\\\ u_3 + u_7 = 34 \\end{cases}$.',
        answer: '$u_1 = 5, d = 3, S_{20} = 670$',
        points: '1,0',
        steps: [
          {
            text: 'Đưa hệ về $\\begin{cases} 2u_1 + 5d = 25 \\\\ 2u_1 + 8d = 34 \\end{cases}$ và giải được $u_1 = 5$, $d = 3$',
            points: '0,5',
          },
          {
            text: 'Tính tổng $S_{20} = \\dfrac{20}{2}(2 \\cdot 5 + 19 \\cdot 3) = 670$',
            points: '0,5',
          },
        ],
      },
      {
        stem: 'Cho hình chóp $S.ABCD$ có đáy $ABCD$ là hình bình hành tâm $O$. Gọi $M, N$ lần lượt là trung điểm của các cạnh $SA$ và $SD$. Chứng minh rằng $MN \\parallel (SBC)$ và $OM \\parallel (SCD)$.',
        answer: '$MN \\parallel BC \\subset (SBC)$ và $OM \\parallel SC \\subset (SCD)$',
        points: '1,0',
        steps: [
          {
            text: 'Chứng minh $MN \\parallel AD \\parallel BC$ suy ra $MN \\parallel (SBC)$',
            points: '0,5',
          },
          {
            text: 'Chứng minh $OM$ là đường trung bình $\\triangle SAC$ nên $OM \\parallel SC$, suy ra $OM \\parallel (SCD)$',
            points: '0,5',
          },
        ],
      },
    ],
  }),

  // =========================================================================
  // 3. TOÁN 10 — GIỮA KÌ I (CÔNG VĂN 7991/BGDĐT) — 21 CÂU (10,0 ĐIỂM)
  // =========================================================================
  buildCommunityExam({
    slug: 'de-kiem-tra-giua-ky-i-toan-10-menh-de-tap-hop-va-ham-so-bac-hai-a1111111-1111-4111-8111-111111111114',
    title: 'Đề ôn tập giữa kì I môn Toán 10 (Mệnh đề, Tập hợp & Hàm số bậc hai)',
    subject: 'toan',
    grade: 10,
    author: 'Cô Thu Hà',
    copies: 79,
    durationMinutes: 90,
    examStandard: 'Chuẩn Công văn 7991/BGDĐT',
    departmentLine: 'BỘ ĐỀ ÔN TẬP THAM KHẢO',
    schoolLine: 'BIÊN SOẠN: CÔ THU HÀ',
    examHeading: 'ĐỀ ÔN TẬP THAM KHẢO GIỮA HỌC KÌ I',
    subjectGradeLine: 'Môn: Toán – Lớp 10',
    code: '1001',
    numbering: 'restart',
    mcTitle: 'PHẦN I. Câu trắc nghiệm nhiều phương án lựa chọn (3,0 điểm)',
    mcNote: 'Thí sinh trả lời từ câu 1 đến câu 12. Mỗi câu hỏi thí sinh chỉ chọn một phương án (0,25 điểm/câu).',
    mcPointsEach: '0,25',
    mc: [
      {
        stem: 'Trong các câu sau, câu nào là một mệnh đề toán học đúng?',
        options: [
          '$15$ là số nguyên tố.',
          'Tổng ba góc trong một tam giác bằng $180^\\circ$.',
          '$x + 2 = 5$.',
          'Hôm nay trời đẹp quá!',
        ],
        answer: 'B',
        explanation: 'Tổng ba góc trong một tam giác luôn bằng $180^\\circ$ là mệnh đề toán học đúng.',
      },
      {
        stem: 'Mệnh đề phủ định của mệnh đề $P$: "$\\forall x \\in \\mathbb{R},\\ x^2 + 1 \\gt 0$" là',
        options: [
          '"$\\exists x \\in \\mathbb{R},\\ x^2 + 1 \\le 0$".',
          '"$\\exists x \\in \\mathbb{R},\\ x^2 + 1 \\lt 0$".',
          '"$\\forall x \\in \\mathbb{R},\\ x^2 + 1 \\le 0$".',
          '"$\\exists x \\in \\mathbb{R},\\ x^2 + 1 = 0$".',
        ],
        answer: 'A',
        explanation: 'Phủ định của $\\forall$ là $\\exists$ và phủ định của $\\gt$ là $\\le$.',
      },
      {
        stem: 'Cho hai tập hợp $A = \\{1; 2; 3; 5; 7\\}$ và $B = \\{2; 4; 5; 8\\}$. Tập hợp $A \\cap B$ là',
        options: ['$\\{1; 3; 7\\}$.', '$\\{4; 8\\}$.', '$\\{2; 5\\}$.', '$\\{1; 2; 3; 4; 5; 7; 8\\}$.'],
        answer: 'C',
        explanation: 'Các phần tử chung của $A$ và $B$ là $2$ và $5$.',
      },
      {
        stem: 'Cho hai tập hợp $A = [-2; 5)$ và $B = (1; 7]$. Tập hợp $A \\cup B$ bằng',
        options: ['$(1; 5)$.', '$[-2; 1]$.', '$[5; 7]$.', '$[-2; 7]$.'],
        answer: 'D',
        explanation: '$[-2; 5) \\cup (1; 7] = [-2; 7]$.',
      },
      {
        stem: 'Cặp số $(x; y)$ nào sau đây là một nghiệm của bất phương trình $2x - 3y \\le 4$?',
        options: ['$(4; 1)$.', '$(1; -1)$.', '$(2; 1)$.', '$(3; 0)$.'],
        answer: 'C',
        explanation: 'Thay $(2; 1)$ được $2 \\cdot 2 - 3 \\cdot 1 = 1 \\le 4$ (đúng).',
      },
      {
        stem: 'Điểm nào sau đây thuộc miền nghiệm của hệ bất phương trình $\\begin{cases} x + y \\le 5 \\\\ x - y \\ge 1 \\end{cases}$?',
        options: ['$M(3; 1)$.', '$N(1; 3)$.', '$P(4; 2)$.', '$Q(2; 2)$.'],
        answer: 'A',
        explanation: 'Với $M(3; 1)$ ta có $3 + 1 = 4 \\le 5$ và $3 - 1 = 2 \\ge 1$.',
      },
      {
        stem: 'Giá trị của biểu thức $T = \\sin 150^\\circ + \\cos 120^\\circ$ bằng',
        options: ['$1$.', '$0$.', '$\\sqrt{3}$.', '$-\\dfrac{1}{2}$.'],
        answer: 'B',
        explanation: '$\\sin 150^\\circ = \\dfrac{1}{2}$ và $\\cos 120^\\circ = -\\dfrac{1}{2}$ nên tổng bằng $0$.',
      },
      {
        stem: 'Cho tam giác $ABC$ có $AB = 5$, $AC = 8$ và $\\widehat{A} = 60^\\circ$. Độ dài cạnh $BC$ bằng',
        options: ['$6$.', '$\\sqrt{89}$.', '$8$.', '$7$.'],
        answer: 'D',
        explanation: '$BC^2 = 5^2 + 8^2 - 2 \\cdot 5 \\cdot 8 \\cdot \\cos 60^\\circ = 49 \\Rightarrow BC = 7$.',
      },
      {
        stem: 'Cho tam giác $ABC$ có $AB = 6$, $AC = 10$ và $\\widehat{A} = 30^\\circ$. Diện tích tam giác $ABC$ bằng',
        options: ['$15$.', '$30$.', '$15\\sqrt{3}$.', '$60$.'],
        answer: 'A',
        explanation: '$S = \\dfrac{1}{2} \\cdot 6 \\cdot 10 \\cdot \\sin 30^\\circ = 15$.',
      },
      {
        stem: 'Tập xác định của hàm số $y = \\dfrac{\\sqrt{x - 1}}{x - 3}$ là',
        options: [
          '$(1; +\\infty) \\setminus \\{3\\}$.',
          '$[1; +\\infty) \\setminus \\{3\\}$.',
          '$\\mathbb{R} \\setminus \\{3\\}$.',
          '$[1; 3)$.',
        ],
        answer: 'B',
        explanation: 'Điều kiện $x - 1 \\ge 0$ và $x - 3 \\ne 0 \\Leftrightarrow x \\in [1; +\\infty) \\setminus \\{3\\}$.',
      },
      {
        stem: 'Tọa độ đỉnh $I$ của parabol $(P): y = x^2 - 4x + 5$ là',
        options: ['$I(-2; 17)$.', '$I(4; 5)$.', '$I(2; 1)$.', '$I(2; -1)$.'],
        answer: 'C',
        explanation: '$x_I = \\dfrac{4}{2} = 2$, $y_I = 2^2 - 4 \\cdot 2 + 5 = 1$.',
      },
      {
        stem: 'Hàm số bậc hai $y = -2x^2 + 8x - 3$ đồng biến trên khoảng nào sau đây?',
        options: ['$(2; +\\infty)$.', '$(-2; +\\infty)$.', '$(-\\infty; -2)$.', '$(-\\infty; 2)$.'],
        answer: 'D',
        explanation: 'Vì $a = -2 \\lt 0$ và $x_I = 2$ nên hàm số đồng biến trên $(-\\infty; 2)$.',
      },
    ],
    tfTitle: 'PHẦN II. Câu trắc nghiệm đúng sai (2,0 điểm)',
    tfNote: 'Thí sinh trả lời từ câu 1 đến câu 2. Trong mỗi ý a), b), c), d) ở mỗi câu, thí sinh chọn đúng hoặc sai (1,0 điểm/câu).',
    tfPointsEach: '1,0',
    tf: [
      {
        stem: 'Cho hàm số bậc hai $y = f(x) = x^2 - 6x + 5$ có đồ thị là parabol $(P)$.',
        statements: [
          'Parabol $(P)$ có trục đối xứng là đường thẳng $x = 3$.',
          'Giá trị nhỏ nhất của hàm số trên $\\mathbb{R}$ bằng $-4$.',
          'Parabol $(P)$ cắt trục hoành tại hai điểm phân biệt có hoành độ là $-1$ và $-5$.',
          'Hàm số nghịch biến trên khoảng $(-\\infty; 3)$ và đồng biến trên khoảng $(3; +\\infty)$.',
        ],
        answer: 'ĐĐSĐ',
        explanation: 'Đỉnh $I(3; -4)$, hệ số $a = 1 \\gt 0$; phương trình $x^2 - 6x + 5 = 0$ có hai nghiệm $x = 1$ và $x = 5$.',
      },
      {
        stem: 'Cho tam giác $ABC$ có độ dài ba cạnh lần lượt là $a = BC = 13$, $b = AC = 14$, $c = AB = 15$.',
        statements: [
          'Nửa chu vi của tam giác $ABC$ là $p = 42$.',
          'Diện tích tam giác $ABC$ bằng $84$.',
          'Bán kính đường tròn nội tiếp tam giác $ABC$ bằng $r = 3$.',
          'Chiều cao $h_b$ kẻ từ đỉnh $B$ xuống cạnh $AC$ bằng $12$.',
        ],
        answer: 'SĐSĐ',
        explanation: '$p = 21$; $S = \\sqrt{21 \\cdot 8 \\cdot 7 \\cdot 6} = 84$; $r = \\dfrac{S}{p} = 4$; $h_b = \\dfrac{2S}{b} = \\dfrac{168}{14} = 12$.',
      },
    ],
    shortTitle: 'PHẦN III. Câu trắc nghiệm trả lời ngắn (2,0 điểm)',
    shortNote: 'Thí sinh trả lời từ câu 1 đến câu 4 (0,5 điểm/câu).',
    shortPointsEach: '0,5',
    short: [
      {
        stem: 'Lớp 10A có $45$ học sinh, trong đó có $25$ học sinh thích môn Toán, $20$ học sinh thích môn Vật lí và $8$ học sinh không thích cả hai môn này. Hỏi có bao nhiêu học sinh thích cả hai môn Toán và Vật lí?',
        answer: '8',
        explanation: 'Số học sinh thích ít nhất một môn là $45 - 8 = 37$; số em thích cả hai môn là $25 + 20 - 37 = 8$.',
      },
      {
        stem: 'Tìm giá trị lớn nhất của biểu thức $F(x; y) = 3x + 2y$ với $(x; y)$ thỏa mãn hệ bất phương trình $\\begin{cases} x \\ge 0 \\\\ y \\ge 0 \\\\ x + y \\le 6 \\\\ 2x + y \\le 10 \\end{cases}$.',
        answer: '16',
        explanation: 'Các đỉnh miền nghiệm là $(0; 0)$, $(0; 6)$, $(4; 2)$, $(5; 0)$; giá trị lớn nhất $F(4; 2) = 16$.',
      },
      {
        stem: 'Cho tam giác $ABC$ có cạnh $BC = 6\\sqrt{3}$ và góc $\\widehat{A} = 60^\\circ$. Tính bán kính $R$ của đường tròn ngoại tiếp tam giác $ABC$.',
        answer: '6',
        explanation: 'Theo định lí sin: $R = \\dfrac{BC}{2\\sin A} = \\dfrac{6\\sqrt{3}}{\\sqrt{3}} = 6$.',
      },
      {
        stem: 'Một cổng chào có dạng hình parabol với chiều rộng chân cổng là $8\\text{ m}$ và chiều cao đỉnh cổng là $4\\text{ m}$. Chọn hệ trục tọa độ $Oxy$ sao cho gốc $O$ ở chính giữa chân cổng, trục $Ox$ nằm trên mặt đất và trục $Oy$ đi qua đỉnh cổng (đơn vị: mét). Tại vị trí cách chân cổng bên phải $2\\text{ m}$ (tức $x = 2$), chiều cao của cổng bằng bao nhiêu mét?',
        answer: '3',
        explanation: 'Parabol $y = -\\dfrac{1}{4}x^2 + 4$; tại $x = 2$ ta có $y = -1 + 4 = 3\\text{ m}$.',
      },
    ],
    essayTitle: 'PHẦN IV. Tự luận (3,0 điểm)',
    essayNote: 'Thí sinh trình bày đầy đủ lời giải các câu từ 1 đến 3 (1,0 điểm/câu).',
    essay: [
      {
        stem: 'Cho hai tập hợp $A = (-3; 4]$ và $B = [1; 7)$. Hãy xác định các tập hợp $A \\cap B$, $A \\cup B$, $A \\setminus B$ và $C_{\\mathbb{R}} A$.',
        answer: '$A \\cap B = [1; 4]$; $A \\cup B = (-3; 7)$; $A \\setminus B = (-3; 1)$; $C_{\\mathbb{R}} A = (-\\infty; -3] \\cup (4; +\\infty)$',
        points: '1,0',
        steps: [
          { text: 'Xác định đúng $A \\cap B = [1; 4]$', points: '0,25' },
          { text: 'Xác định đúng $A \\cup B = (-3; 7)$', points: '0,25' },
          { text: 'Xác định đúng $A \\setminus B = (-3; 1)$', points: '0,25' },
          { text: 'Xác định đúng $C_{\\mathbb{R}} A = (-\\infty; -3] \\cup (4; +\\infty)$', points: '0,25' },
        ],
      },
      {
        stem: 'Xác định hàm số bậc hai $y = ax^2 + bx + c$ ($a \\ne 0$) biết đồ thị của nó là parabol $(P)$ có đỉnh $I(2; -1)$ và đi qua điểm $A(0; 3)$.',
        answer: '$y = x^2 - 4x + 3$',
        points: '1,0',
        steps: [
          {
            text: 'Viết dạng đỉnh $y = a(x - 2)^2 - 1$ (hoặc lập hệ từ tọa độ đỉnh và điểm $A$)',
            points: '0,5',
          },
          {
            text: 'Thay $A(0; 3)$ tìm được $a = 1$ và kết luận $y = x^2 - 4x + 3$',
            points: '0,5',
          },
        ],
      },
      {
        stem: 'Để đo khoảng cách giữa hai địa điểm $B$ và $C$ ở hai bên bờ hồ, người ta chọn một điểm $A$ trên bờ sao cho đo được $AB = 60\\text{ m}$, $AC = 100\\text{ m}$ và góc $\\widehat{BAC} = 120^\\circ$. Tính khoảng cách $BC$ và diện tích tam giác $ABC$.',
        answer: '$BC = 140\\text{ m}$, $S_{\\triangle ABC} = 1500\\sqrt{3}\\text{ m}^2$',
        points: '1,0',
        steps: [
          {
            text: 'Áp dụng định lí côsin: $BC^2 = 60^2 + 100^2 - 2 \\cdot 60 \\cdot 100 \\cdot \\cos 120^\\circ = 19600 \\Rightarrow BC = 140\\text{ m}$',
            points: '0,5',
          },
          {
            text: 'Tính diện tích $S = \\dfrac{1}{2} \\cdot 60 \\cdot 100 \\cdot \\sin 120^\\circ = 1500\\sqrt{3}\\text{ m}^2$',
            points: '0,5',
          },
        ],
      },
    ],
  }),

  // =========================================================================
  // 4. TOÁN 9 — ÔN TẬP TUYỂN SINH LỚP 10 (CV 7991/BGDĐT) — 21 CÂU (10,0 ĐIỂM)
  // =========================================================================
  buildCommunityExam({
    slug: 'de-on-tap-tuyen-sinh-lop-10-mon-toan-9-hinh-hoc-duong-tron-a1111111-1111-4111-8111-111111111102',
    title: 'Đề luyện tập vào lớp 10 môn Toán 9 (Đại số & Hình học đường tròn)',
    subject: 'toan',
    grade: 9,
    author: 'Thầy Đức Anh',
    copies: 96,
    durationMinutes: 90,
    examStandard: 'Chuẩn Công văn 7991/BGDĐT',
    departmentLine: 'BỘ ĐỀ ÔN TẬP THAM KHẢO',
    schoolLine: 'BIÊN SOẠN: THẦY ĐỨC ANH',
    examHeading: 'ĐỀ LUYỆN TẬP THAM KHẢO ÔN THI VÀO LỚP 10',
    subjectGradeLine: 'Môn: Toán – Lớp 9',
    code: '901',
    numbering: 'restart',
    mcTitle: 'PHẦN I. Câu trắc nghiệm nhiều phương án lựa chọn (3,0 điểm)',
    mcNote: 'Thí sinh trả lời từ câu 1 đến câu 12. Mỗi câu hỏi thí sinh chỉ chọn một phương án (0,25 điểm/câu).',
    mcPointsEach: '0,25',
    mc: [
      {
        stem: 'Điều kiện xác định của biểu thức $\\sqrt{2x - 6}$ là',
        options: ['$x \\gt 3$.', '$x \\le 3$.', '$x \\ge 3$.', '$x \\ge -3$.'],
        answer: 'C',
        explanation: 'Biểu thức xác định khi $2x - 6 \\ge 0 \\Leftrightarrow x \\ge 3$.',
      },
      {
        stem: 'Giá trị của biểu thức $\\sqrt{18} + \\sqrt{32} - \\sqrt{50}$ bằng',
        options: ['$2\\sqrt{2}$.', '$3\\sqrt{2}$.', '$4\\sqrt{2}$.', '$0$.'],
        answer: 'A',
        explanation: '$3\\sqrt{2} + 4\\sqrt{2} - 5\\sqrt{2} = 2\\sqrt{2}$.',
      },
      {
        stem: 'Hệ phương trình $\\begin{cases} 2x + y = 7 \\\\ x - y = 2 \\end{cases}$ có nghiệm duy nhất $(x; y)$ là',
        options: ['$(1; 3)$.', '$(3; 1)$.', '$(4; -1)$.', '$(2; 3)$.'],
        answer: 'B',
        explanation: 'Cộng hai phương trình được $3x = 9 \\Rightarrow x = 3$, suy ra $y = 1$.',
      },
      {
        stem: 'Đồ thị hàm số $y = -2x^2$ đi qua điểm nào sau đây?',
        options: ['$M(2; 8)$.', '$N(-1; 2)$.', '$P(1; -4)$.', '$Q(-2; -8)$.'],
        answer: 'D',
        explanation: 'Với $x = -2$ ta có $y = -2(-2)^2 = -8$.',
      },
      {
        stem: 'Gọi $x_1, x_2$ là hai nghiệm của phương trình $x^2 - 5x + 6 = 0$. Tổng $x_1 + x_2$ và tích $x_1 x_2$ lần lượt bằng',
        options: ['$5$ và $6$.', '$-5$ và $6$.', '$5$ và $-6$.', '$6$ và $5$.'],
        answer: 'A',
        explanation: 'Theo định lí Vi-ét: $x_1 + x_2 = 5$ và $x_1 x_2 = 6$.',
      },
      {
        stem: 'Nghiệm của bất phương trình $3x - 7 \\gt 2x - 2$ là',
        options: ['$x \\lt 5$.', '$x \\ge 5$.', '$x \\gt 5$.', '$x \\gt -5$.'],
        answer: 'C',
        explanation: '$3x - 2x \\gt 7 - 2 \\Leftrightarrow x \\gt 5$.',
      },
      {
        stem: 'Cho tam giác $ABC$ vuông tại $A$ có $AB = 6\\text{ cm}$, $AC = 8\\text{ cm}$. Giá trị của $\\sin B$ bằng',
        options: ['$\\dfrac{3}{5}$.', '$\\dfrac{4}{5}$.', '$\\dfrac{3}{4}$.', '$\\dfrac{4}{3}$.'],
        answer: 'B',
        explanation: '$BC = \\sqrt{6^2 + 8^2} = 10\\text{ cm}$ nên $\\sin B = \\dfrac{AC}{BC} = \\dfrac{8}{10} = \\dfrac{4}{5}$.',
      },
      {
        stem: 'Trong đường tròn $(O)$, góc ở tâm $\\widehat{AOB} = 110^\\circ$. Số đo góc nội tiếp $\\widehat{ACB}$ cùng chắn cung nhỏ $AB$ bằng',
        options: ['$110^\\circ$.', '$70^\\circ$.', '$220^\\circ$.', '$55^\\circ$.'],
        answer: 'D',
        explanation: 'Góc nội tiếp bằng nửa số đo góc ở tâm cùng chắn một cung: $\\dfrac{110^\\circ}{2} = 55^\\circ$.',
      },
      {
        stem: 'Cho tứ giác $ABCD$ nội tiếp đường tròn $(O)$ có $\\widehat{A} = 75^\\circ$. Số đo góc $\\widehat{C}$ bằng',
        options: ['$105^\\circ$.', '$75^\\circ$.', '$115^\\circ$.', '$95^\\circ$.'],
        answer: 'A',
        explanation: 'Tổng hai góc đối của tứ giác nội tiếp bằng $180^\\circ$ nên $\\widehat{C} = 180^\\circ - 75^\\circ = 105^\\circ$.',
      },
      {
        stem: 'Diện tích hình quạt tròn bán kính $R = 6\\text{ cm}$, cung có số đo $60^\\circ$ bằng',
        options: ['$2\\pi\\text{ cm}^2$.', '$6\\pi\\text{ cm}^2$.', '$12\\pi\\text{ cm}^2$.', '$36\\pi\\text{ cm}^2$.'],
        answer: 'B',
        explanation: '$S_q = \\dfrac{\\pi \\cdot 6^2 \\cdot 60}{360} = 6\\pi\\text{ cm}^2$.',
      },
      {
        stem: 'Thể tích của hình trụ có bán kính đáy $r = 3\\text{ cm}$ và chiều cao $h = 5\\text{ cm}$ bằng',
        options: ['$15\\pi\\text{ cm}^3$.', '$30\\pi\\text{ cm}^3$.', '$45\\pi\\text{ cm}^3$.', '$75\\pi\\text{ cm}^3$.'],
        answer: 'C',
        explanation: '$V = \\pi r^2 h = \\pi \\cdot 3^2 \\cdot 5 = 45\\pi\\text{ cm}^3$.',
      },
      {
        stem: 'Gieo ngẫu nhiên một con xúc xắc cân đối đồng chất một lần. Xác suất của biến cố "Mặt xuất hiện có số chấm là số nguyên tố" bằng',
        options: ['$\\dfrac{1}{6}$.', '$\\dfrac{1}{3}$.', '$\\dfrac{2}{3}$.', '$\\dfrac{1}{2}$.'],
        answer: 'D',
        explanation: 'Có $3$ kết quả thuận lợi là $\\{2; 3; 5\\}$ trên $6$ kết quả có thể nên $P = \\dfrac{3}{6} = \\dfrac{1}{2}$.',
      },
    ],
    tfTitle: 'PHẦN II. Câu trắc nghiệm đúng sai (2,0 điểm)',
    tfNote: 'Thí sinh trả lời từ câu 1 đến câu 2. Trong mỗi ý a), b), c), d) ở mỗi câu, thí sinh chọn đúng hoặc sai (1,0 điểm/câu).',
    tfPointsEach: '1,0',
    tf: [
      {
        stem: 'Cho phương trình bậc hai $x^2 - 2(m + 1)x + m^2 = 0$ với $m$ là tham số.',
        statements: [
          'Khi $m = 0$, phương trình có hai nghiệm phân biệt là $x = 0$ và $x = 2$.',
          'Biệt thức thu gọn của phương trình là $\\Delta\' = 2m + 1$.',
          'Phương trình có hai nghiệm phân biệt khi và chỉ khi $m \\gt \\dfrac{1}{2}$.',
          'Khi $m = 3$, tổng bình phương hai nghiệm $x_1^2 + x_2^2$ của phương trình bằng $46$.',
        ],
        answer: 'ĐĐSĐ',
        explanation: '$\\Delta\' = 2m + 1 \\gt 0 \\Leftrightarrow m \\gt -\\dfrac{1}{2}$; khi $m = 3$ có $x_1 + x_2 = 8, x_1 x_2 = 9 \\Rightarrow x_1^2 + x_2^2 = 64 - 18 = 46$.',
      },
      {
        stem: 'Từ điểm $M$ nằm ngoài đường tròn $(O; 6\\text{ cm})$ sao cho $OM = 10\\text{ cm}$, kẻ hai tiếp tuyến $MA, MB$ với đường tròn ($A, B$ là các tiếp điểm).',
        statements: [
          'Tam giác $OAM$ vuông tại $A$ và độ dài tiếp tuyến $MA = 8\\text{ cm}$.',
          'Bán kính đường tròn ngoại tiếp tứ giác $OAMB$ bằng $10\\text{ cm}$.',
          'Độ dài dây cung $AB$ bằng $9{,}6\\text{ cm}$.',
          'Diện tích tứ giác $OAMB$ bằng $24\\text{ cm}^2$.',
        ],
        answer: 'ĐSĐS',
        explanation: '$MA = \\sqrt{10^2 - 6^2} = 8\\text{ cm}$; đường tròn ngoại tiếp đường kính $OM$ có bán kính $5\\text{ cm}$; $AB = 2 \\cdot \\dfrac{6 \\cdot 8}{10} = 9{,}6\\text{ cm}$; $S_{OAMB} = OA \\cdot MA = 48\\text{ cm}^2$.',
      },
    ],
    shortTitle: 'PHẦN III. Câu trắc nghiệm trả lời ngắn (2,0 điểm)',
    shortNote: 'Thí sinh trả lời từ câu 1 đến câu 4 (0,5 điểm/câu).',
    shortPointsEach: '0,5',
    short: [
      {
        stem: 'Tính giá trị của biểu thức $P = \\sqrt{(3 - \\sqrt{5})^2} + \\sqrt{5}$.',
        answer: '3',
        explanation: 'Vì $3 \\gt \\sqrt{5}$ nên $P = (3 - \\sqrt{5}) + \\sqrt{5} = 3$.',
      },
      {
        stem: 'Tổng của hai số thực bằng $25$ và hiệu của số lớn trừ số bé bằng $7$. Tìm số lớn.',
        answer: '16',
        explanation: 'Số lớn bằng $\\dfrac{25 + 7}{2} = 16$.',
      },
      {
        stem: 'Một chiếc nón lá có dạng hình nón với đường kính đáy $40\\text{ cm}$ và chiều cao $15\\text{ cm}$. Tính độ dài đường sinh của hình nón đó (đơn vị: cm).',
        answer: '25',
        explanation: 'Bán kính đáy $r = 20\\text{ cm}$; đường sinh $l = \\sqrt{20^2 + 15^2} = 25\\text{ cm}$.',
      },
      {
        stem: 'Cho đường tròn $(O; 13\\text{ cm})$ và dây cung $AB$ cách tâm $O$ một khoảng bằng $5\\text{ cm}$. Tính độ dài dây cung $AB$ (đơn vị: cm).',
        answer: '24',
        explanation: 'Nửa dây cung $AH = \\sqrt{13^2 - 5^2} = 12\\text{ cm} \\Rightarrow AB = 24\\text{ cm}$.',
      },
    ],
    essayTitle: 'PHẦN IV. Tự luận (3,0 điểm)',
    essayNote: 'Thí sinh trình bày đầy đủ lời giải các câu từ 1 đến 3 (1,0 điểm/câu).',
    essay: [
      {
        stem: 'Cho biểu thức $P = \\left(\\dfrac{1}{\\sqrt{x} - 2} + \\dfrac{1}{\\sqrt{x} + 2}\\right) \\cdot \\dfrac{\\sqrt{x} - 2}{\\sqrt{x}}$ với $x \\gt 0$ và $x \\ne 4$. Rút gọn biểu thức $P$ và tìm giá trị của $x$ để $P = \\dfrac{2}{5}$.',
        answer: '$P = \\dfrac{2}{\\sqrt{x} + 2}$; $x = 9$',
        points: '1,0',
        steps: [
          {
            text: 'Quy đồng và rút gọn được $P = \\dfrac{2\\sqrt{x}}{(\\sqrt{x} - 2)(\\sqrt{x} + 2)} \\cdot \\dfrac{\\sqrt{x} - 2}{\\sqrt{x}} = \\dfrac{2}{\\sqrt{x} + 2}$',
            points: '0,5',
          },
          {
            text: 'Giải $\\dfrac{2}{\\sqrt{x} + 2} = \\dfrac{2}{5} \\Leftrightarrow \\sqrt{x} = 3 \\Leftrightarrow x = 9$ (thỏa mãn ĐKXĐ)',
            points: '0,5',
          },
        ],
      },
      {
        stem: 'Giải bài toán bằng cách lập phương trình: Một mảnh vườn hình chữ nhật có chu vi $34\\text{ m}$ và diện tích $60\\text{ m}^2$. Tính chiều dài và chiều rộng của mảnh vườn.',
        answer: 'Chiều dài $12\\text{ m}$, chiều rộng $5\\text{ m}$',
        points: '1,0',
        steps: [
          {
            text: 'Gọi chiều dài là $x\\text{ (m)}$ ($8{,}5 \\lt x \\lt 17$), chiều rộng là $17 - x\\text{ (m)}$ và lập phương trình $x(17 - x) = 60$',
            points: '0,5',
          },
          {
            text: 'Giải phương trình $x^2 - 17x + 60 = 0$ được $x = 12$ (nhận), $x = 5$ (loại); kết luận chiều dài $12\\text{ m}$, chiều rộng $5\\text{ m}$',
            points: '0,5',
          },
        ],
      },
      {
        stem: 'Cho nửa đường tròn $(O)$ đường kính $BC$, điểm $A$ nằm trên nửa đường tròn ($A$ khác $B, C$). Kẻ $AH \\perp BC$ tại $H$ (như hình vẽ). Chứng minh rằng tam giác $ABC$ vuông tại $A$ và $AH^2 = HB \\cdot HC$.',
        figureHtml: TOAN_9_SEMICIRCLE_SVG,
        answer: '$\\widehat{BAC} = 90^\\circ$ và $\\triangle HBA \\sim \\triangle HAC \\Rightarrow AH^2 = HB \\cdot HC$',
        points: '1,0',
        steps: [
          {
            text: 'Lập luận $\\widehat{BAC} = 90^\\circ$ (góc nội tiếp chắn nửa đường tròn) nên $\\triangle ABC$ vuông tại $A$',
            points: '0,5',
          },
          {
            text: 'Chứng minh $\\triangle HBA \\sim \\triangle HAC$ (g.g) suy ra $\\dfrac{HB}{HA} = \\dfrac{HA}{HC} \\Rightarrow AH^2 = HB \\cdot HC$',
            points: '0,5',
          },
        ],
      },
    ],
  }),

  // =========================================================================
  // 5. TOÁN 6 — GIỮA KÌ I (CÔNG VĂN 7991/BGDĐT) — 21 CÂU (10,0 ĐIỂM)
  // =========================================================================
  buildCommunityExam({
    slug: 'de-kiem-tra-giua-ky-i-toan-6-so-tu-nhien-va-hinh-hoc-truc-quan-a1111111-1111-4111-8111-111111111115',
    title: 'Đề ôn tập giữa kì I môn Toán 6 (Số tự nhiên & Hình học trực quan)',
    subject: 'toan',
    grade: 6,
    author: 'Cô Ngọc Mai',
    copies: 68,
    durationMinutes: 90,
    examStandard: 'Chuẩn Công văn 7991/BGDĐT',
    departmentLine: 'BỘ ĐỀ ÔN TẬP THAM KHẢO',
    schoolLine: 'BIÊN SOẠN: CÔ NGỌC MAI',
    examHeading: 'ĐỀ ÔN TẬP THAM KHẢO GIỮA HỌC KÌ I',
    subjectGradeLine: 'Môn: Toán – Lớp 6',
    code: '601',
    numbering: 'restart',
    mcTitle: 'PHẦN I. Câu trắc nghiệm nhiều phương án lựa chọn (3,0 điểm)',
    mcNote: 'Thí sinh trả lời từ câu 1 đến câu 12. Mỗi câu hỏi thí sinh chỉ chọn một phương án (0,25 điểm/câu).',
    mcPointsEach: '0,25',
    mc: [
      {
        stem: 'Cho tập hợp $A = \\{x \\in \\mathbb{N} \\mid 3 \\lt x \\le 7\\}$. Viết tập hợp $A$ bằng cách liệt kê các phần tử là',
        options: [
          '$A = \\{3; 4; 5; 6; 7\\}$.',
          '$A = \\{4; 5; 6; 7\\}$.',
          '$A = \\{4; 5; 6\\}$.',
          '$A = \\{3; 4; 5; 6\\}$.',
        ],
        answer: 'B',
        explanation: 'Các số tự nhiên lớn hơn $3$ và không vượt quá $7$ là $4, 5, 6, 7$.',
      },
      {
        stem: 'Số $24$ viết bằng chữ số La Mã là',
        options: ['$\\text{XXVI}$.', '$\\text{XXIIII}$.', '$\\text{XXIV}$.', '$\\text{XIX}$.'],
        answer: 'C',
        explanation: '$24 = 20 + 4 = \\text{XXIV}$.',
      },
      {
        stem: 'Viết kết quả phép tính $3^5 \\cdot 3^2$ dưới dạng một lũy thừa là',
        options: ['$3^7$.', '$3^{10}$.', '$9^7$.', '$3^3$.'],
        answer: 'A',
        explanation: '$3^5 \\cdot 3^2 = 3^{5+2} = 3^7$.',
      },
      {
        stem: 'Giá trị của biểu thức $24 + 16 : 2^3$ bằng',
        options: ['$5$.', '$28$.', '$32$.', '$26$.'],
        answer: 'D',
        explanation: '$24 + 16 : 8 = 24 + 2 = 26$.',
      },
      {
        stem: 'Trong các số sau, số nào chia hết cho cả $2$ và $5$?',
        options: ['$2345$.', '$2340$.', '$2342$.', '$2348$.'],
        answer: 'B',
        explanation: 'Số chia hết cho cả $2$ và $5$ có chữ số tận cùng là $0$.',
      },
      {
        stem: 'Số $\\overline{45a}$ chia hết cho $9$ khi chữ số $a$ nhận giá trị nào dưới đây?',
        options: ['$3$.', '$6$.', '$9$.', '$5$.'],
        answer: 'C',
        explanation: 'Tổng các chữ số $4 + 5 + 9 = 18 \\vdots 9$.',
      },
      {
        stem: 'Trong các số tự nhiên sau, số nào là số nguyên tố?',
        options: ['$19$.', '$15$.', '$21$.', '$27$.'],
        answer: 'A',
        explanation: '$19$ chỉ có hai ước là $1$ và $19$; các số còn lại đều là hợp số.',
      },
      {
        stem: 'Phân tích số $60$ ra thừa số nguyên tố được kết quả là',
        options: [
          '$2 \\cdot 3 \\cdot 10$.',
          '$4 \\cdot 3 \\cdot 5$.',
          '$2^3 \\cdot 3 \\cdot 5$.',
          '$2^2 \\cdot 3 \\cdot 5$.',
        ],
        answer: 'D',
        explanation: '$60 = 4 \\cdot 15 = 2^2 \\cdot 3 \\cdot 5$.',
      },
      {
        stem: 'Ước chung lớn nhất của $24$ và $36$ là',
        options: ['$12$.', '$6$.', '$24$.', '$72$.'],
        answer: 'A',
        explanation: '$24 = 2^3 \\cdot 3$, $36 = 2^2 \\cdot 3^2 \\Rightarrow \\text{ƯCLN}(24, 36) = 2^2 \\cdot 3 = 12$.',
      },
      {
        stem: 'Bội chung nhỏ nhất của $12$ và $18$ là',
        options: ['$6$.', '$36$.', '$72$.', '$18$.'],
        answer: 'B',
        explanation: '$12 = 2^2 \\cdot 3$, $18 = 2 \\cdot 3^2 \\Rightarrow \\text{BCNN}(12, 18) = 2^2 \\cdot 3^2 = 36$.',
      },
      {
        stem: 'Khẳng định nào sau đây là đúng về hình thoi?',
        options: [
          'Bốn góc của hình thoi luôn bằng $90^\\circ$.',
          'Hai đường chéo của hình thoi luôn bằng nhau.',
          'Hai đường chéo của hình thoi vuông góc với nhau.',
          'Hình thoi chỉ có hai cạnh bằng nhau.',
        ],
        answer: 'C',
        explanation: 'Trong hình thoi, bốn cạnh bằng nhau và hai đường chéo vuông góc với nhau.',
      },
      {
        stem: 'Trong hình lục giác đều, số đường chéo chính bằng',
        options: ['$6$.', '$2$.', '$4$.', '$3$.'],
        answer: 'D',
        explanation: 'Hình lục giác đều có $3$ đường chéo chính cắt nhau tại tâm.',
      },
    ],
    tfTitle: 'PHẦN II. Câu trắc nghiệm đúng sai (2,0 điểm)',
    tfNote: 'Thí sinh trả lời từ câu 1 đến câu 2. Trong mỗi ý a), b), c), d) ở mỗi câu, thí sinh chọn đúng hoặc sai (1,0 điểm/câu).',
    tfPointsEach: '1,0',
    tf: [
      {
        stem: 'Cho hai số tự nhiên $a = 45$ và $b = 60$.',
        statements: [
          'Số $a$ chia hết cho cả $3$, $5$ và $9$.',
          'Phân tích số $b$ ra thừa số nguyên tố là $b = 2^2 \\cdot 3 \\cdot 5$.',
          '$\\text{ƯCLN}(45, 60) = 5$.',
          '$\\text{BCNN}(45, 60) = 180$.',
        ],
        answer: 'ĐĐSĐ',
        explanation: '$45 = 3^2 \\cdot 5$, $60 = 2^2 \\cdot 3 \\cdot 5$ nên $\\text{ƯCLN}(45, 60) = 15$ và $\\text{BCNN}(45, 60) = 180$.',
      },
      {
        stem: 'Một mảnh vườn hình chữ nhật có chiều dài $12\\text{ m}$ và chiều rộng $8\\text{ m}$. Ở giữa vườn, người ta đào một ao cá hình thoi có độ dài hai đường chéo là $6\\text{ m}$ và $4\\text{ m}$.',
        statements: [
          'Chu vi mảnh vườn hình chữ nhật là $20\\text{ m}$.',
          'Diện tích mảnh vườn hình chữ nhật là $96\\text{ m}^2$.',
          'Diện tích ao cá hình thoi là $24\\text{ m}^2$.',
          'Phần diện tích còn lại của mảnh vườn (không tính ao cá) là $84\\text{ m}^2$.',
        ],
        answer: 'SĐSĐ',
        explanation: 'Chu vi là $2(12 + 8) = 40\\text{ m}$; diện tích vườn $96\\text{ m}^2$; diện tích ao $\\dfrac{6 \\cdot 4}{2} = 12\\text{ m}^2$; phần còn lại $96 - 12 = 84\\text{ m}^2$.',
      },
    ],
    shortTitle: 'PHẦN III. Câu trắc nghiệm trả lời ngắn (2,0 điểm)',
    shortNote: 'Thí sinh trả lời từ câu 1 đến câu 4 (0,5 điểm/câu).',
    shortPointsEach: '0,5',
    short: [
      {
        stem: 'Tìm số tự nhiên $x$ thỏa mãn $2^x = 32$.',
        answer: '5',
        explanation: '$32 = 2^5 \\Rightarrow x = 5$.',
      },
      {
        stem: 'Tính giá trị của biểu thức $A = 37 \\cdot 64 + 37 \\cdot 36 - 700$.',
        answer: '3000',
        explanation: '$A = 37 \\cdot (64 + 36) - 700 = 3700 - 700 = 3000$.',
      },
      {
        stem: 'Có $48$ quyển vở và $36$ chiếc bút bi được chia đều vào các phần thưởng sao cho số vở và số bút ở mỗi phần thưởng là như nhau. Hỏi có thể chia được nhiều nhất thành bao nhiêu phần thưởng?',
        answer: '12',
        explanation: 'Số phần thưởng nhiều nhất là $\\text{ƯCLN}(48, 36) = 12$.',
      },
      {
        stem: 'Một hình thang cân có độ dài hai đáy là $8\\text{ cm}$ và $14\\text{ cm}$, chiều cao bằng $6\\text{ cm}$. Tính diện tích của hình thang cân đó (đơn vị: $\\text{cm}^2$).',
        answer: '66',
        explanation: '$S = \\dfrac{(8 + 14) \\cdot 6}{2} = 66\\text{ cm}^2$.',
      },
    ],
    essayTitle: 'PHẦN IV. Tự luận (3,0 điểm)',
    essayNote: 'Thí sinh trình bày đầy đủ lời giải các câu từ 1 đến 3 (1,0 điểm/câu).',
    essay: [
      {
        stem: 'a) Tính hợp lí: $M = 120 - [58 - (7 - 3)^2] \\cdot 2$.<br/>b) Tìm số tự nhiên $x$ biết $3(x + 5) - 18 = 27$.',
        answer: 'a) $M = 36$; b) $x = 10$',
        points: '1,0',
        steps: [
          {
            text: 'Tính đúng $M = 120 - [58 - 16] \\cdot 2 = 120 - 84 = 36$',
            points: '0,5',
          },
          {
            text: 'Giải $3(x + 5) = 45 \\Rightarrow x + 5 = 15 \\Rightarrow x = 10$',
            points: '0,5',
          },
        ],
      },
      {
        stem: 'Số học sinh khối 6 của một trường khi xếp hàng $10$, hàng $12$, hàng $15$ đều vừa đủ không thừa học sinh nào. Biết số học sinh khối 6 nằm trong khoảng từ $150$ đến $200$ em. Tính số học sinh khối 6 của trường đó.',
        answer: '$180$ học sinh',
        points: '1,0',
        steps: [
          {
            text: 'Gọi số học sinh là $x$, lập luận $x \\in \\text{BC}(10, 12, 15)$ và tìm $\\text{BCNN}(10, 12, 15) = 60$',
            points: '0,5',
          },
          {
            text: 'Tìm các bội chung $\\{0; 60; 120; 180; 240; \\dots\\}$, đối chiếu $150 \\le x \\le 200$ kết luận $180$ học sinh',
            points: '0,5',
          },
        ],
      },
      {
        stem: 'Một sân chơi hình chữ nhật có chiều dài $15\\text{ m}$ và chiều rộng $8\\text{ m}$. Người ta lát kín sân bằng các viên gạch hình vuông có cạnh $50\\text{ cm}$ (coi mạch vữa không đáng kể). Tính diện tích sân chơi và số viên gạch cần dùng.',
        answer: 'Diện tích $120\\text{ m}^2$; cần $480$ viên gạch',
        points: '1,0',
        steps: [
          {
            text: 'Tính diện tích sân chơi: $15 \\cdot 8 = 120\\text{ m}^2 = 1\\,200\\,000\\text{ cm}^2$',
            points: '0,5',
          },
          {
            text: 'Tính diện tích mỗi viên gạch $50 \\cdot 50 = 2500\\text{ cm}^2$ và số viên gạch $1\\,200\\,000 : 2500 = 480$ viên',
            points: '0,5',
          },
        ],
      },
    ],
  }),

  // =========================================================================
  // 6. TOÁN 4 — GIỮA KÌ II (THÔNG TƯ 27/BGDĐT) — 12 CÂU (10,0 ĐIỂM)
  // =========================================================================
  buildCommunityExam({
    slug: 'de-kiem-tra-giua-ky-ii-toan-4-phan-so-va-toan-co-loi-van-a1111111-1111-4111-8111-111111111116',
    title: 'Đề ôn tập giữa kì II môn Toán 4 (Phân số & Toán có lời văn)',
    subject: 'toan',
    grade: 4,
    author: 'Cô Thanh Tâm',
    copies: 54,
    durationMinutes: 40,
    examStandard: 'Chuẩn Thông tư 27/BGDĐT',
    departmentLine: 'BỘ ĐỀ ÔN TẬP THAM KHẢO',
    schoolLine: 'BIÊN SOẠN: CÔ THANH TÂM',
    examHeading: 'ĐỀ ÔN TẬP THAM KHẢO GIỮA HỌC KÌ II',
    subjectGradeLine: 'Môn: Toán – Lớp 4',
    code: '402',
    numbering: 'continuous',
    mcTitle: 'PHẦN I. Trắc nghiệm (4,0 điểm)',
    mcNote: 'Khoanh tròn vào chữ cái đặt trước câu trả lời đúng từ câu 1 đến câu 8 (0,5 điểm/câu).',
    mcPointsEach: '0,5',
    mc: [
      {
        stem: 'Phân số nào dưới đây bằng phân số $\\dfrac{3}{4}$?',
        options: ['$\\dfrac{9}{16}$.', '$\\dfrac{15}{20}$.', '$\\dfrac{12}{15}$.', '$\\dfrac{6}{12}$.'],
        answer: 'B',
        explanation: 'Nhân cả tử số và mẫu số của $\\dfrac{3}{4}$ với $5$ được $\\dfrac{15}{20}$.',
      },
      {
        stem: 'Trong các phân số sau, phân số nào là phân số tối giản?',
        options: ['$\\dfrac{7}{12}$.', '$\\dfrac{6}{9}$.', '$\\dfrac{10}{15}$.', '$\\dfrac{14}{21}$.'],
        answer: 'A',
        explanation: '$7$ và $12$ chỉ cùng chia hết cho $1$ nên $\\dfrac{7}{12}$ tối giản.',
      },
      {
        stem: 'Phân số lớn nhất trong các phân số $\\dfrac{5}{6}$, $\\dfrac{7}{12}$, $\\dfrac{2}{3}$, $\\dfrac{11}{12}$ là',
        options: ['$\\dfrac{5}{6}$.', '$\\dfrac{7}{12}$.', '$\\dfrac{2}{3}$.', '$\\dfrac{11}{12}$.'],
        answer: 'D',
        explanation: 'Quy đồng mẫu số $12$: $\\dfrac{10}{12}, \\dfrac{7}{12}, \\dfrac{8}{12}, \\dfrac{11}{12}$ nên lớn nhất là $\\dfrac{11}{12}$.',
      },
      {
        stem: 'Kết quả của phép tính $\\dfrac{2}{5} + \\dfrac{3}{10}$ là',
        options: ['$\\dfrac{5}{15}$.', '$\\dfrac{5}{10}$.', '$\\dfrac{7}{10}$.', '$\\dfrac{1}{2}$.'],
        answer: 'C',
        explanation: '$\\dfrac{2}{5} + \\dfrac{3}{10} = \\dfrac{4}{10} + \\dfrac{3}{10} = \\dfrac{7}{10}$.',
      },
      {
        stem: '$\\dfrac{3}{5}$ của $45\\text{ kg}$ là',
        options: ['$27\\text{ kg}$.', '$15\\text{ kg}$.', '$30\\text{ kg}$.', '$25\\text{ kg}$.'],
        answer: 'A',
        explanation: '$45 \\times \\dfrac{3}{5} = 27\\text{ kg}$.',
      },
      {
        stem: 'Số thích hợp điền vào chỗ chấm $3\\text{ m}^2\\ 25\\text{ dm}^2 = \\dots \\text{ dm}^2$ là',
        options: ['$3250$.', '$325$.', '$3025$.', '$55$.'],
        answer: 'B',
        explanation: '$3\\text{ m}^2 = 300\\text{ dm}^2$, cộng thêm $25\\text{ dm}^2$ được $325\\text{ dm}^2$.',
      },
      {
        stem: 'Một hình bình hành có độ dài đáy là $14\\text{ cm}$ và chiều cao tương ứng là $6\\text{ cm}$. Diện tích hình bình hành đó là',
        options: ['$40\\text{ cm}^2$.', '$42\\text{ cm}^2$.', '$84\\text{ cm}^2$.', '$20\\text{ cm}^2$.'],
        answer: 'C',
        explanation: 'Diện tích hình bình hành bằng $14 \\times 6 = 84\\text{ cm}^2$.',
      },
      {
        stem: 'Trung bình cộng của ba số $24$, $36$ và $45$ là',
        options: ['$30$.', '$32$.', '$38$.', '$35$.'],
        answer: 'D',
        explanation: '$(24 + 36 + 45) : 3 = 105 : 3 = 35$.',
      },
    ],
    essayTitle: 'PHẦN II. Tự luận (6,0 điểm)',
    essayNote: 'Học sinh trình bày bài làm từ câu 9 đến câu 12 (1,5 điểm/câu).',
    essay: [
      {
        stem: 'Tính rồi rút gọn kết quả đến phân số tối giản:<br/>a) $\\dfrac{3}{4} + \\dfrac{5}{6}$ &nbsp;&nbsp;&nbsp;&nbsp; b) $\\dfrac{7}{8} - \\dfrac{1}{4}$ &nbsp;&nbsp;&nbsp;&nbsp; c) $\\dfrac{4}{9} \\times \\dfrac{3}{8}$',
        answer: 'a) $\\dfrac{19}{12}$; b) $\\dfrac{5}{8}$; c) $\\dfrac{1}{6}$',
        points: '1,5',
        steps: [
          { text: 'a) $\\dfrac{9}{12} + \\dfrac{10}{12} = \\dfrac{19}{12}$', points: '0,5' },
          { text: 'b) $\\dfrac{7}{8} - \\dfrac{2}{8} = \\dfrac{5}{8}$', points: '0,5' },
          { text: 'c) $\\dfrac{12}{72} = \\dfrac{1}{6}$', points: '0,5' },
        ],
      },
      {
        stem: 'Tìm $x$ biết:<br/>a) $x + \\dfrac{2}{5} = \\dfrac{9}{10}$ &nbsp;&nbsp;&nbsp;&nbsp; b) $x : \\dfrac{3}{4} = \\dfrac{8}{9}$',
        answer: 'a) $x = \\dfrac{1}{2}$; b) $x = \\dfrac{2}{3}$',
        points: '1,5',
        steps: [
          { text: 'a) $x = \\dfrac{9}{10} - \\dfrac{2}{5} = \\dfrac{5}{10} = \\dfrac{1}{2}$', points: '0,75' },
          { text: 'b) $x = \\dfrac{8}{9} \\times \\dfrac{3}{4} = \\dfrac{24}{36} = \\dfrac{2}{3}$', points: '0,75' },
        ],
      },
      {
        stem: 'Điền số thích hợp vào chỗ chấm:<br/>a) $4\\text{ tấn } 35\\text{ kg} = \\dots \\text{ kg}$ &nbsp;&nbsp;&nbsp;&nbsp; b) $2\\text{ giờ } 15\\text{ phút} = \\dots \\text{ phút}$ &nbsp;&nbsp;&nbsp;&nbsp; c) $5\\text{ dm}^2\\ 8\\text{ cm}^2 = \\dots \\text{ cm}^2$',
        answer: 'a) $4035$; b) $135$; c) $508$',
        points: '1,5',
        steps: [
          { text: 'a) $4\\text{ tấn } 35\\text{ kg} = 4035\\text{ kg}$', points: '0,5' },
          { text: 'b) $2\\text{ giờ } 15\\text{ phút} = 135\\text{ phút}$', points: '0,5' },
          { text: 'c) $5\\text{ dm}^2\\ 8\\text{ cm}^2 = 508\\text{ cm}^2$', points: '0,5' },
        ],
      },
      {
        stem: 'Một thửa ruộng hình chữ nhật có nửa chu vi là $64\\text{ m}$, chiều dài hơn chiều rộng $12\\text{ m}$. Tính diện tích thửa ruộng đó.',
        answer: '$988\\text{ m}^2$',
        points: '1,5',
        steps: [
          { text: 'Tìm chiều rộng thửa ruộng: $(64 - 12) : 2 = 26\\text{ (m)}$', points: '0,5' },
          { text: 'Tìm chiều dài thửa ruộng: $26 + 12 = 38\\text{ (m)}$', points: '0,5' },
          { text: 'Tính diện tích thửa ruộng: $38 \\times 26 = 988\\text{ (m}^2\\text{)}$', points: '0,5' },
        ],
      },
    ],
  }),

  // =========================================================================
  // 7. TOÁN 2 — GIỮA KÌ I (THÔNG TƯ 27/BGDĐT) — 12 CÂU (10,0 ĐIỂM)
  // =========================================================================
  buildCommunityExam({
    slug: 'de-kiem-tra-giua-ky-i-toan-2-cong-tru-co-nho-pham-vi-100-a1111111-1111-4111-8111-111111111117',
    title: 'Đề ôn tập giữa kì I môn Toán 2 (Cộng trừ có nhớ phạm vi 100)',
    subject: 'toan',
    grade: 2,
    author: 'Cô Bích Ngọc',
    copies: 41,
    durationMinutes: 40,
    examStandard: 'Chuẩn Thông tư 27/BGDĐT',
    departmentLine: 'BỘ ĐỀ ÔN TẬP THAM KHẢO',
    schoolLine: 'BIÊN SOẠN: CÔ BÍCH NGỌC',
    examHeading: 'ĐỀ ÔN TẬP THAM KHẢO GIỮA HỌC KÌ I',
    subjectGradeLine: 'Môn: Toán – Lớp 2',
    code: '201',
    numbering: 'continuous',
    mcTitle: 'PHẦN I. Trắc nghiệm (4,0 điểm)',
    mcNote: 'Khoanh tròn vào chữ cái đặt trước câu trả lời đúng từ câu 1 đến câu 8 (0,5 điểm/câu).',
    mcPointsEach: '0,5',
    mc: [
      {
        stem: 'Số liền trước của số $70$ là',
        options: ['$71$.', '$68$.', '$69$.', '$60$.'],
        answer: 'C',
        explanation: 'Số liền trước của $70$ là $70 - 1 = 69$.',
      },
      {
        stem: 'Kết quả của phép tính $8 + 7$ bằng',
        options: ['$15$.', '$14$.', '$16$.', '$13$.'],
        answer: 'A',
        explanation: '$8 + 7 = 15$.',
      },
      {
        stem: 'Kết quả của phép tính $14 - 6$ bằng',
        options: ['$7$.', '$9$.', '$6$.', '$8$.'],
        answer: 'D',
        explanation: '$14 - 6 = 8$.',
      },
      {
        stem: 'Tổng của $28$ và $15$ là',
        options: ['$33$.', '$43$.', '$42$.', '$53$.'],
        answer: 'B',
        explanation: '$28 + 15 = 43$.',
      },
      {
        stem: 'Hiệu của $62$ và $27$ là',
        options: ['$45$.', '$36$.', '$35$.', '$25$.'],
        answer: 'C',
        explanation: '$62 - 27 = 35$.',
      },
      {
        stem: 'Độ dài $4\\text{ dm}$ bằng bao nhiêu xăng-ti-mét?',
        options: ['$40\\text{ cm}$.', '$4\\text{ cm}$.', '$14\\text{ cm}$.', '$400\\text{ cm}$.'],
        answer: 'A',
        explanation: '$1\\text{ dm} = 10\\text{ cm}$ nên $4\\text{ dm} = 40\\text{ cm}$.',
      },
      {
        stem: 'Can thứ nhất đựng $16\\text{ l}$ nước, can thứ hai đựng ít hơn can thứ nhất $7\\text{ l}$ nước. Can thứ hai đựng số lít nước là',
        options: ['$23\\text{ l}$.', '$9\\text{ l}$.', '$8\\text{ l}$.', '$11\\text{ l}$.'],
        answer: 'B',
        explanation: 'Số lít nước ở can thứ hai là $16 - 7 = 9\\text{ l}$.',
      },
      {
        stem: 'Đường gấp khúc $ABCD$ gồm ba đoạn thẳng $AB = 12\\text{ cm}$, $BC = 15\\text{ cm}$ và $CD = 18\\text{ cm}$. Độ dài đường gấp khúc $ABCD$ là',
        options: ['$35\\text{ cm}$.', '$44\\text{ cm}$.', '$40\\text{ cm}$.', '$45\\text{ cm}$.'],
        answer: 'D',
        explanation: 'Độ dài đường gấp khúc là $12 + 15 + 18 = 45\\text{ cm}$.',
      },
    ],
    essayTitle: 'PHẦN II. Tự luận (6,0 điểm)',
    essayNote: 'Học sinh trình bày bài làm từ câu 9 đến câu 12 (1,5 điểm/câu).',
    essay: [
      {
        stem: 'Đặt tính rồi tính:<br/>a) $37 + 48$ &nbsp;&nbsp;&nbsp;&nbsp; b) $49 + 25$ &nbsp;&nbsp;&nbsp;&nbsp; c) $83 - 36$',
        answer: 'a) $85$; b) $74$; c) $47$',
        points: '1,5',
        steps: [
          { text: 'a) Đặt tính thẳng cột và tính đúng $37 + 48 = 85$', points: '0,5' },
          { text: 'b) Đặt tính thẳng cột và tính đúng $49 + 25 = 74$', points: '0,5' },
          { text: 'c) Đặt tính thẳng cột và tính đúng $83 - 36 = 47$', points: '0,5' },
        ],
      },
      {
        stem: 'Điền dấu $\\gt$, $\\lt$, $=$ thích hợp vào chỗ chấm:<br/>a) $28 + 16 \\dots 45$ &nbsp;&nbsp;&nbsp;&nbsp; b) $72 - 25 \\dots 47$ &nbsp;&nbsp;&nbsp;&nbsp; c) $39 + 24 \\dots 80 - 19$',
        answer: 'a) $\\lt$; b) $=$; c) $\\gt$',
        points: '1,5',
        steps: [
          { text: 'a) $28 + 16 = 44 \\lt 45$, điền dấu $\\lt$', points: '0,5' },
          { text: 'b) $72 - 25 = 47 = 47$, điền dấu $=$', points: '0,5' },
          { text: 'c) $39 + 24 = 63 \\gt 61 = 80 - 19$, điền dấu $\\gt$', points: '0,5' },
        ],
      },
      {
        stem: 'Tính và điền kết quả kèm đơn vị đo:<br/>a) $35\\text{ cm} + 28\\text{ cm} = \\dots$ &nbsp;&nbsp;&nbsp;&nbsp; b) $7\\text{ dm} - 25\\text{ cm} = \\dots \\text{ cm}$<br/>c) Một sợi dây dài $6\\text{ dm}$, người ta cắt đi $18\\text{ cm}$. Hỏi đoạn dây còn lại dài bao nhiêu xăng-ti-mét?',
        answer: 'a) $63\\text{ cm}$; b) $45\\text{ cm}$; c) $42\\text{ cm}$',
        points: '1,5',
        steps: [
          { text: 'a) $35\\text{ cm} + 28\\text{ cm} = 63\\text{ cm}$', points: '0,5' },
          { text: 'b) Đổi $7\\text{ dm} = 70\\text{ cm}$, tính $70 - 25 = 45\\text{ cm}$', points: '0,5' },
          { text: 'c) Đổi $6\\text{ dm} = 60\\text{ cm}$, đoạn dây còn lại dài $60 - 18 = 42\\text{ cm}$', points: '0,5' },
        ],
      },
      {
        stem: 'Trong vườn có $27$ cây cam. Số cây bưởi nhiều hơn số cây cam là $15$ cây. Hỏi:<br/>a) Trong vườn có bao nhiêu cây bưởi?<br/>b) Trong vườn có tất cả bao nhiêu cây cam và cây bưởi?',
        answer: 'a) $42$ cây bưởi; b) $69$ cây',
        points: '1,5',
        steps: [
          { text: 'a) Số cây bưởi trong vườn là: $27 + 15 = 42$ (cây)', points: '0,75' },
          { text: 'b) Tổng số cây cam và cây bưởi là: $27 + 42 = 69$ (cây)', points: '0,75' },
        ],
      },
    ],
  }),
];
