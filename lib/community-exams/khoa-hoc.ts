import { buildCommunityExam, type RawCommunityExam } from './builders';

export const KHOA_HOC_EXAMS: RawCommunityExam[] = [
  // =========================================================================
  // 1. VẬT LÍ 12 — CHUẨN TN THPT 2025 (28 câu · QĐ 764/BGDĐT · 10,0 điểm)
  // =========================================================================
  buildCommunityExam({
    slug: 'de-kiem-tra-vat-li-12-vat-li-nhiet-va-khi-li-tuong-thpt-2025-a1111111-1111-4111-8111-111111111105',
    title: 'Đề luyện tập Vật lí 12 — Vật lí nhiệt & Khí lí tưởng (Cấu trúc 2025)',
    subject: 'vat-li',
    grade: 12,
    author: 'Thầy Quốc Bảo',
    copies: 63,
    durationMinutes: 50,
    examStandard: 'Chuẩn TN THPT 2025 (28 câu · QĐ 764/BGDĐT)',
    departmentLine: 'BỘ ĐỀ ÔN TẬP THAM KHẢO',
    schoolLine: 'BIÊN SOẠN: THẦY QUỐC BẢO',
    examHeading: 'ĐỀ LUYỆN TẬP THEO CẤU TRÚC TN THPT 2025',
    subjectGradeLine: 'Môn: Vật lí – Lớp 12',
    code: '0201',
    numbering: 'restart',
    mcTitle: 'PHẦN I. Câu trắc nghiệm nhiều phương án lựa chọn (4,5 điểm)',
    mcNote: 'Thí sinh trả lời từ câu 1 đến câu 18. Mỗi câu hỏi thí sinh chỉ chọn một phương án. Cho biết: $T(\\text{K}) = t(^\\circ\\text{C}) + 273$; $R = 8,31\\text{ J/(mol}\\cdot\\text{K)}$; $k_B = 1,38 \\times 10^{-23}\\text{ J/K}$; $N_A = 6,02 \\times 10^{23}\\text{ mol}^{-1}$.',
    mcPointsEach: '0,25',
    mc: [
      {
        stem: 'Theo mô hình động học phân tử về cấu tạo chất, đặc điểm nào sau đây là đúng đối với chất rắn kết tinh?',
        options: [
          'Các phân tử chuyển động hỗn loạn không ngừng về mọi phía và chiếm toàn bộ thể tích bình chứa.',
          'Các phân tử sắp xếp có trật tự và dao động quanh các vị trí cân bằng cố định.',
          'Lực tương tác giữa các phân tử rất yếu nên chất rắn không có hình dạng xác định.',
          'Khoảng cách giữa các phân tử rất lớn so với kích thước của chúng.',
        ],
        answer: 'B',
      },
      {
        stem: 'Nhiệt độ cơ thể người bình thường là $37^\\circ\\text{C}$. Trong thang nhiệt độ Kelvin, nhiệt độ này tương ứng với giá trị nào sau đây?',
        options: ['$236\\text{ K}$.', '$273\\text{ K}$.', '$310\\text{ K}$.', '$337\\text{ K}$.'],
        answer: 'C',
      },
      {
        stem: 'Theo quy ước dấu của định luật I nhiệt động lực học $\\Delta U = A + Q$, trường hợp hệ truyền nhiệt lượng ra môi trường xung quanh và nhận công từ bên ngoài tương ứng với',
        options: [
          '$Q \\lt 0$ và $A \\gt 0$.',
          '$Q \\gt 0$ và $A \\gt 0$.',
          '$Q \\gt 0$ và $A \\lt 0$.',
          '$Q \\lt 0$ và $A \\lt 0$.',
        ],
        answer: 'A',
      },
      {
        stem: 'Truyền cho một khối khí nhiệt lượng $120\\text{ J}$, khối khí giãn nở và thực hiện công $75\\text{ J}$ lên môi trường ngoài. Nội năng của khối khí biến thiên như thế nào?',
        options: ['Giảm $195\\text{ J}$.', 'Tăng $195\\text{ J}$.', 'Giảm $45\\text{ J}$.', 'Tăng $45\\text{ J}$.'],
        answer: 'D',
      },
      {
        stem: 'Trong hệ đơn vị SI, đơn vị đo của nhiệt dung riêng là',
        options: [
          '$\\text{J/kg}$.',
          '$\\text{J/K}$.',
          '$\\text{J/(kg}\\cdot\\text{K)}$.',
          '$\\text{W/(m}\\cdot\\text{K)}$.',
        ],
        answer: 'C',
      },
      {
        stem: 'Biết nhiệt dung riêng của nước là $c = 4200\\text{ J/(kg}\\cdot\\text{K)}$. Nhiệt lượng cần cung cấp để làm nóng $2\\text{ kg}$ nước từ $20^\\circ\\text{C}$ lên $70^\\circ\\text{C}$ là',
        options: ['$210\\text{ kJ}$.', '$420\\text{ kJ}$.', '$588\\text{ kJ}$.', '$840\\text{ kJ}$.'],
        answer: 'B',
      },
      {
        stem: 'Trong quá trình nóng chảy hoàn toàn ở nhiệt độ nóng chảy của một chất rắn kết tinh, nhiệt lượng cung cấp cho vật được dùng để',
        options: [
          'phá vỡ các liên kết giữa các phân tử làm tăng thế năng tương tác phân tử, còn nhiệt độ của vật không đổi.',
          'làm tăng động năng trung bình của các phân tử nên nhiệt độ của vật tăng đều.',
          'làm tăng đồng thời cả nhiệt độ và động năng phân tử của chất rắn.',
          'chuyển hoá hoàn toàn thành công cơ học đẩy không khí xung quanh.',
        ],
        answer: 'A',
      },
      {
        stem: 'Biết nhiệt hoá hơi riêng của nước ở $100^\\circ\\text{C}$ là $L = 2,26 \\times 10^6\\text{ J/kg}$. Nhiệt lượng cần thiết để làm hoá hơi hoàn toàn $500\\text{ g}$ nước đang sôi ở $100^\\circ\\text{C}$ là',
        options: ['$4520\\text{ kJ}$.', '$2260\\text{ kJ}$.', '$565\\text{ kJ}$.', '$1130\\text{ kJ}$.'],
        answer: 'D',
      },
      {
        stem: 'Phát biểu nào sau đây là đúng khi so sánh sự bay hơi và sự sôi của chất lỏng?',
        options: [
          'Sự bay hơi chỉ xảy ra ở một nhiệt độ xác định gọi là nhiệt độ sôi.',
          'Sự bay hơi xảy ra ở bề mặt chất lỏng tại mọi nhiệt độ, còn sự sôi xảy ra cả ở bề mặt và trong lòng chất lỏng ở nhiệt độ sôi.',
          'Nhiệt độ sôi của chất lỏng không phụ thuộc vào áp suất khí quyển trên mặt thoáng.',
          'Tốc độ bay hơi giảm khi diện tích mặt thoáng tăng và gió thổi mạnh hơn.',
        ],
        answer: 'B',
      },
      {
        stem: 'Một lượng khí lí tưởng xác định ở nhiệt độ không đổi có áp suất $p_1 = 1,5\\text{ atm}$ và thể tích $V_1 = 8\\text{ lít}$. Nếu nén đẳng nhiệt để thể tích còn $V_2 = 3\\text{ lít}$ thì áp suất của khối khí lúc này là',
        options: ['$2,0\\text{ atm}$.', '$3,0\\text{ atm}$.', '$4,0\\text{ atm}$.', '$4,5\\text{ atm}$.'],
        answer: 'C',
      },
      {
        stem: 'Trong hệ toạ độ $(p, V)$, đường biểu diễn quá trình đẳng nhiệt của một lượng khí lí tưởng xác định là',
        options: [
          'một nhánh của đường hypebol.',
          'đường thẳng kéo dài đi qua gốc toạ độ.',
          'đường thẳng song song với trục $Op$.',
          'đường thẳng song song với trục $OV$.',
        ],
        answer: 'A',
      },
      {
        stem: 'Trong quá trình đẳng áp của một khối khí lí tưởng xác định, khi nhiệt độ tuyệt đối tăng từ $300\\text{ K}$ lên $450\\text{ K}$ thì thể tích của khối khí sẽ',
        options: ['giảm đi $1,5$ lần.', 'giảm đi $2$ lần.', 'tăng lên $2$ lần.', 'tăng lên $1,5$ lần.'],
        answer: 'D',
      },
      {
        stem: 'Một bình kín chứa khí lí tưởng ở $27^\\circ\\text{C}$ có áp suất $10^5\\text{ Pa}$. Khi nung nóng đẳng tích khối khí tới $177^\\circ\\text{C}$, áp suất khí trong bình bằng',
        options: [
          '$0,67 \\times 10^5\\text{ Pa}$.',
          '$1,25 \\times 10^5\\text{ Pa}$.',
          '$1,5 \\times 10^5\\text{ Pa}$.',
          '$6,56 \\times 10^5\\text{ Pa}$.',
        ],
        answer: 'C',
      },
      {
        stem: 'Phương trình Clapeyron mô tả trạng thái của $n$ mol khí lí tưởng ở áp suất $p$, thể tích $V$ và nhiệt độ tuyệt đối $T$ là',
        options: [
          '$pV = \\dfrac{nR}{T}$.',
          '$pV = nRT$.',
          '$pT = nRV$.',
          '$pV = \\dfrac{m}{M}\\cdot\\dfrac{T}{R}$.',
        ],
        answer: 'B',
      },
      {
        stem: 'Theo mô hình động học phân tử chất khí, hệ thức liên hệ giữa áp suất $p$, mật độ phân tử $\\mu$ và động năng tịnh tiến trung bình $E_\\text{đ}$ của các phân tử khí lí tưởng là',
        options: [
          '$p = \\dfrac{2}{3}\\mu E_\\text{đ}$.',
          '$p = \\dfrac{1}{3}\\mu E_\\text{đ}$.',
          '$p = \\dfrac{3}{2}\\mu E_\\text{đ}$.',
          '$p = \\dfrac{1}{2}\\mu E_\\text{đ}$.',
        ],
        answer: 'A',
      },
      {
        stem: 'Khi nhiệt độ tuyệt đối của một khối khí lí tưởng tăng lên $4$ lần thì tốc độ căn quân phương của các phân tử khí sẽ',
        options: ['tăng lên $4$ lần.', 'giảm đi $2$ lần.', 'không thay đổi.', 'tăng lên $2$ lần.'],
        answer: 'D',
      },
      {
        stem: 'Động năng tịnh tiến trung bình của một phân tử khí lí tưởng ở nhiệt độ $27^\\circ\\text{C}$ bằng',
        options: [
          '$4,14 \\times 10^{-21}\\text{ J}$.',
          '$2,07 \\times 10^{-21}\\text{ J}$.',
          '$6,21 \\times 10^{-21}\\text{ J}$.',
          '$8,28 \\times 10^{-21}\\text{ J}$.',
        ],
        answer: 'C',
      },
      {
        stem: 'Trong thí nghiệm đo nhiệt nóng chảy riêng của nước đá bằng nhiệt lượng kế có dây đốt nóng công suất không đổi $P$, thời gian để khối lượng $m$ nước đá ở $0^\\circ\\text{C}$ tan chảy hoàn toàn là $\\tau$ (bỏ qua hao phí nhiệt). Công thức xác định nhiệt nóng chảy riêng $\\lambda$ của nước đá là',
        options: [
          '$\\lambda = \\dfrac{P\\tau}{m}$.',
          '$\\lambda = \\dfrac{Pm}{\\tau}$.',
          '$\\lambda = \\dfrac{m}{P\\tau}$.',
          '$\\lambda = Pm\\tau$.',
        ],
        answer: 'A',
      },
    ],
    tfTitle: 'PHẦN II. Câu trắc nghiệm đúng sai (4,0 điểm)',
    tfNote: 'Thí sinh trả lời từ câu 1 đến câu 4. Trong mỗi ý a), b), c), d) ở mỗi câu, thí sinh chọn đúng hoặc sai.',
    tfPointsEach: '1,0',
    tf: [
      {
        stem: 'Một ấm điện có công suất $P = 1500\\text{ W}$ dùng để đun $1,5\\text{ kg}$ nước từ $20^\\circ\\text{C}$ đến $100^\\circ\\text{C}$ ở áp suất chuẩn. Biết nhiệt dung riêng của nước $c = 4200\\text{ J/(kg}\\cdot\\text{K)}$, nhiệt hoá hơi riêng $L = 2,26 \\times 10^6\\text{ J/kg}$ và hiệu suất của ấm là $H = 80\\%$.',
        statements: [
          'Nhiệt lượng nước hấp thụ để tăng nhiệt độ từ $20^\\circ\\text{C}$ lên $100^\\circ\\text{C}$ là $504\\text{ kJ}$.',
          'Trong suốt quá trình đun nóng từ $20^\\circ\\text{C}$ đến $100^\\circ\\text{C}$, nội năng của nước không thay đổi.',
          'Thời gian cần thiết để đun sôi lượng nước trên là $7$ phút.',
          'Nếu tiếp tục bật ấm thêm $100\\text{ s}$ kể từ lúc nước bắt đầu sôi (hiệu suất không đổi) thì khối lượng nước hoá hơi vượt quá $100\\text{ g}$.',
        ],
        answer: 'ĐSĐS',
        explanation: 'a) $Q_i = 1,5 \\times 4200 \\times 80 = 504\\text{ kJ}$. b) Nhiệt độ tăng nên nội năng tăng. c) $t = Q_i/(H \\cdot P) = 504000/(0,8 \\times 1500) = 420\\text{ s} = 7$ phút. d) $\\Delta m = (0,8 \\times 1500 \\times 100)/(2,26 \\times 10^6) \\approx 53,1\\text{ g} \\lt 100\\text{ g}$.',
      },
      {
        stem: 'Một lượng khí lí tưởng xác định thực hiện chu trình biến đổi trạng thái gồm 3 quá trình liên tiếp $(1) \\to (2) \\to (3) \\to (1)$: trạng thái $(1)$ có $p_1 = 10^5\\text{ Pa}$, $V_1 = 4\\text{ lít}$, $T_1 = 300\\text{ K}$; từ $(1) \\to (2)$ khí giãn nở đẳng áp đến $V_2 = 8\\text{ lít}$; từ $(2) \\to (3)$ khí nén đẳng nhiệt về thể tích $V_3 = 4\\text{ lít}$; từ $(3) \\to (1)$ khí làm lạnh đẳng tích về trạng thái ban đầu.',
        statements: [
          'Nhiệt độ tuyệt đối của khối khí ở trạng thái $(2)$ bằng $600\\text{ K}$.',
          'Áp suất của khối khí ở trạng thái $(3)$ bằng $2 \\times 10^5\\text{ Pa}$.',
          'Trong quá trình đẳng áp $(1) \\to (2)$, công mà khối khí thực hiện lên môi trường ngoài bằng $800\\text{ J}$.',
          'Trong quá trình đẳng tích $(3) \\to (1)$, khối khí không thực hiện công và truyền nhiệt lượng ra môi trường ngoài.',
        ],
        answer: 'ĐĐSĐ',
        explanation: 'a) $T_2 = T_1(V_2/V_1) = 600\\text{ K}$. b) $p_3 = p_2(V_2/V_3) = 2 \\times 10^5\\text{ Pa}$. c) $A\'_{12} = p_1(V_2 - V_1) = 10^5 \\times 4 \\times 10^{-3} = 400\\text{ J}$. d) Đẳng tích nên $A = 0$; $T$ giảm nên $\\Delta U \\lt 0 \\Rightarrow Q \\lt 0$.',
      },
      {
        stem: 'Một bình kín có dung tích $V = 20\\text{ lít}$ chứa $m = 64\\text{ g}$ khí oxygen ($\\text{O}_2$, khối lượng mol $M = 32\\text{ g/mol}$) coi là khí lí tưởng ở nhiệt độ $27^\\circ\\text{C}$.',
        statements: [
          'Số mol khí oxygen chứa trong bình là $4\\text{ mol}$.',
          'Áp suất của khí oxygen trong bình ở $27^\\circ\\text{C}$ bằng $2,493 \\times 10^5\\text{ Pa}$.',
          'Mật độ phân tử khí trong bình bằng $6,02 \\times 10^{25}\\text{ phân tử/m}^3$.',
          'Nếu xả bớt một nửa khối lượng khí ra ngoài và giữ nguyên nhiệt độ bình thì động năng tịnh tiến trung bình của mỗi phân tử khí giảm đi một nửa.',
        ],
        answer: 'SĐĐS',
        explanation: 'a) $n = 64/32 = 2\\text{ mol}$. b) $p = nRT/V = (2 \\times 8,31 \\times 300)/0,02 = 2,493 \\times 10^5\\text{ Pa}$. c) $\\mu = nN_A/V = (2 \\times 6,02 \\times 10^{23})/0,02 = 6,02 \\times 10^{25}\\text{ m}^{-3}$. d) $E_\\text{đ} = \\dfrac{3}{2}k_B T$ chỉ phụ thuộc nhiệt độ nên không đổi.',
      },
      {
        stem: 'Một người thợ rèn nhúng một phôi sắt khối lượng $m_1 = 2\\text{ kg}$ đang ở nhiệt độ $500^\\circ\\text{C}$ vào một thùng chứa $m_2 = 10\\text{ kg}$ nước ở $20^\\circ\\text{C}$. Biết nhiệt dung riêng của sắt là $c_1 = 460\\text{ J/(kg}\\cdot\\text{K)}$, của nước là $c_2 = 4200\\text{ J/(kg}\\cdot\\text{K)}$. Bỏ qua sự hoá hơi của nước và trao đổi nhiệt với thùng cũng như môi trường.',
        statements: [
          'Trong quá trình trao đổi nhiệt, phôi sắt truyền nhiệt lượng cho nước cho đến khi hai vật đạt cùng một nhiệt độ.',
          'Nhiệt độ của hệ khi cân bằng nhiệt xấp xỉ bằng $30,3^\\circ\\text{C}$ (làm tròn đến một chữ số thập phân).',
          'Nhiệt lượng mà nước đã hấp thụ vượt quá $500\\text{ kJ}$.',
          'Nếu thay phôi sắt bằng phôi nhôm cùng khối lượng $2\\text{ kg}$ ở $500^\\circ\\text{C}$ (biết $c_\\text{Al} = 880\\text{ J/(kg}\\cdot\\text{K)}$) thì nhiệt độ cân bằng sẽ thấp hơn trường hợp dùng sắt.',
        ],
        answer: 'ĐĐSS',
        explanation: 'a) Nhiệt truyền tự phát từ vật nóng sang vật lạnh. b) $920(500 - t) = 42000(t - 20) \\Rightarrow t \\approx 30,29^\\circ\\text{C} \\approx 30,3^\\circ\\text{C}$. c) $Q = 42000 \\times 10,29 \\approx 432,1\\text{ kJ} \\lt 500\\text{ kJ}$. d) $c_\\text{Al} \\gt c_\\text{Fe}$ nên nhiệt độ cân bằng cao hơn ($\\approx 39,3^\\circ\\text{C}$).',
      },
    ],
    shortTitle: 'PHẦN III. Câu trắc nghiệm trả lời ngắn (1,5 điểm)',
    shortNote: 'Thí sinh trả lời từ câu 1 đến câu 6.',
    shortPointsEach: '0,25',
    short: [
      {
        stem: 'Một khối đồng có khối lượng $500\\text{ g}$ nhận nhiệt lượng $19\\text{ kJ}$ thì nhiệt độ của khối đồng tăng thêm bao nhiêu độ Celsius ($^\\circ\\text{C}$)? Biết nhiệt dung riêng của đồng là $380\\text{ J/(kg}\\cdot\\text{K)}$.',
        answer: '100',
        explanation: '$\\Delta t = \\dfrac{Q}{mc} = \\dfrac{19000}{0,5 \\times 380} = 100^\\circ\\text{C}$',
      },
      {
        stem: 'Tính nhiệt lượng (theo đơn vị $\\text{kJ}$) cần cung cấp để làm nóng chảy hoàn toàn $2\\text{ kg}$ nước đá đang ở $0^\\circ\\text{C}$. Biết nhiệt nóng chảy riêng của nước đá là $\\lambda = 3,34 \\times 10^5\\text{ J/kg}$.',
        answer: '668',
        explanation: '$Q = \\lambda m = 3,34 \\times 10^5 \\times 2 = 668\\text{ kJ}$',
      },
      {
        stem: 'Một xilanh chứa $200\\text{ cm}^3$ khí lí tưởng ở áp suất $1,2 \\times 10^5\\text{ Pa}$. Nén chậm pittông để nhiệt độ khí không đổi cho tới khi áp suất khí trong xilanh tăng lên $3 \\times 10^5\\text{ Pa}$. Thể tích khí lúc sau bằng bao nhiêu $\\text{cm}^3$?',
        answer: '80',
        explanation: '$V_2 = \\dfrac{p_1 V_1}{p_2} = \\dfrac{1,2 \\times 200}{3} = 80\\text{ cm}^3$',
      },
      {
        stem: 'Một bóng thám không chứa khí helium ở mặt đất có thể tích $10\\text{ m}^3$, áp suất $1,0\\text{ atm}$ và nhiệt độ $27^\\circ\\text{C}$. Khi bay lên độ cao mà áp suất còn $0,4\\text{ atm}$ và nhiệt độ là $-33^\\circ\\text{C}$ thì thể tích của bóng bằng bao nhiêu $\\text{m}^3$?',
        answer: '20',
        explanation: '$V_2 = 10 \\times \\dfrac{1,0}{0,4} \\times \\dfrac{240}{300} = 20\\text{ m}^3$',
      },
      {
        stem: 'Một bình kín có dung tích $8,31\\text{ lít}$ chứa một lượng khí lí tưởng ở nhiệt độ $27^\\circ\\text{C}$ và áp suất $4,5 \\times 10^5\\text{ Pa}$. Số mol khí chứa trong bình bằng bao nhiêu?',
        answer: '1,5',
        explanation: '$n = \\dfrac{pV}{RT} = \\dfrac{4,5 \\times 10^5 \\times 8,31 \\times 10^{-3}}{8,31 \\times 300} = 1,5\\text{ mol}$',
      },
      {
        stem: 'Tính tốc độ căn quân phương (theo đơn vị $\\text{m/s}$, làm tròn đến hàng đơn vị) của các phân tử khí nitrogen ($\\text{N}_2$, khối lượng mol $M = 28\\text{ g/mol}$) ở nhiệt độ $27^\\circ\\text{C}$.',
        answer: '517',
        explanation: '$v_\\text{rms} = \\sqrt{\\dfrac{3RT}{M}} = \\sqrt{\\dfrac{3 \\times 8,31 \\times 300}{0,028}} \\approx 516,82 \\approx 517\\text{ m/s}$',
      },
    ],
  }),

  // =========================================================================
  // 2. HOÁ HỌC 12 — CHUẨN TN THPT 2025 (28 câu · QĐ 764/BGDĐT · 10,0 điểm)
  // =========================================================================
  buildCommunityExam({
    slug: 'de-kiem-tra-hoa-hoc-12-ester-lipid-carbohydrate-thpt-2025-a1111111-1111-4111-8111-111111111123',
    title: 'Đề luyện tập Hoá học 12 — Ester, Lipid & Carbohydrate (Cấu trúc 2025)',
    subject: 'hoa-hoc',
    grade: 12,
    author: 'Cô Khánh Linh',
    copies: 73,
    durationMinutes: 50,
    examStandard: 'Chuẩn TN THPT 2025 (28 câu · QĐ 764/BGDĐT)',
    departmentLine: 'BỘ ĐỀ ÔN TẬP THAM KHẢO',
    schoolLine: 'BIÊN SOẠN: CÔ KHÁNH LINH',
    examHeading: 'ĐỀ LUYỆN TẬP THEO CẤU TRÚC TN THPT 2025',
    subjectGradeLine: 'Môn: Hoá học – Lớp 12',
    code: '0301',
    numbering: 'restart',
    mcTitle: 'PHẦN I. Câu trắc nghiệm nhiều phương án lựa chọn (4,5 điểm)',
    mcNote: 'Thí sinh trả lời từ câu 1 đến câu 18. Mỗi câu hỏi thí sinh chỉ chọn một phương án. Cho nguyên tử khối: $\\text{H}=1$; $\\text{C}=12$; $\\text{N}=14$; $\\text{O}=16$; $\\text{Na}=23$; $\\text{Cl}=35,5$; $\\text{Ag}=108$.',
    mcPointsEach: '0,25',
    mc: [
      {
        stem: 'Công thức phân tử tổng quát của ester no, đơn chức, mạch hở là',
        options: [
          '$\\text{C}_n\\text{H}_{2n+2}\\text{O}_2\\ (n \\ge 2)$.',
          '$\\text{C}_n\\text{H}_{2n-2}\\text{O}_2\\ (n \\ge 2)$.',
          '$\\text{C}_n\\text{H}_{2n}\\text{O}_2\\ (n \\ge 2)$.',
          '$\\text{C}_n\\text{H}_{2n}\\text{O}\\ (n \\ge 2)$.',
        ],
        answer: 'C',
      },
      {
        stem: 'Tên gọi của ester có công thức cấu tạo $\\text{CH}_3\\text{COOC}_2\\text{H}_5$ là',
        options: ['ethyl acetate.', 'methyl propionate.', 'methyl acetate.', 'ethyl formate.'],
        answer: 'A',
      },
      {
        stem: 'Số đồng phân cấu tạo ester ứng với công thức phân tử $\\text{C}_4\\text{H}_8\\text{O}_2$ là',
        options: ['$2$.', '$3$.', '$5$.', '$4$.'],
        answer: 'D',
      },
      {
        stem: 'Thuỷ phân hoàn toàn methyl acetate ($\\text{CH}_3\\text{COOCH}_3$) trong dung dịch $\\text{NaOH}$ đun nóng thu được hai sản phẩm là',
        options: [
          '$\\text{HCOONa}$ và $\\text{C}_2\\text{H}_5\\text{OH}$.',
          '$\\text{CH}_3\\text{COONa}$ và $\\text{CH}_3\\text{OH}$.',
          '$\\text{CH}_3\\text{COOH}$ và $\\text{CH}_3\\text{ONa}$.',
          '$\\text{CH}_3\\text{COONa}$ và $\\text{C}_2\\text{H}_5\\text{OH}$.',
        ],
        answer: 'B',
      },
      {
        stem: 'Công thức cấu tạo thu gọn của tristearin là',
        options: [
          '$(\\text{C}_{17}\\text{H}_{35}\\text{COO})_3\\text{C}_3\\text{H}_5$.',
          '$(\\text{C}_{15}\\text{H}_{31}\\text{COO})_3\\text{C}_3\\text{H}_5$.',
          '$(\\text{C}_{17}\\text{H}_{33}\\text{COO})_3\\text{C}_3\\text{H}_5$.',
          '$(\\text{C}_{17}\\text{H}_{31}\\text{COO})_3\\text{C}_3\\text{H}_5$.',
        ],
        answer: 'A',
      },
      {
        stem: 'Chất nào sau đây là thành phần chính của xà phòng?',
        options: [
          '$\\text{CH}_3[\\text{CH}_2]_{11}\\text{OSO}_3\\text{Na}$.',
          '$(\\text{C}_{17}\\text{H}_{35}\\text{COO})_2\\text{Ca}$.',
          '$\\text{C}_{17}\\text{H}_{35}\\text{COONa}$.',
          '$\\text{C}_3\\text{H}_5(\\text{OH})_3$.',
        ],
        answer: 'C',
      },
      {
        stem: 'Ở dạng mạch hở, mỗi phân tử glucose ($\\text{C}_6\\text{H}_{12}\\text{O}_6$) có chứa',
        options: [
          '$5$ nhóm $-\\text{OH}$ và $1$ nhóm ketone.',
          '$5$ nhóm $-\\text{OH}$ và $1$ nhóm $-\\text{CHO}$.',
          '$4$ nhóm $-\\text{OH}$ và $2$ nhóm $-\\text{CHO}$.',
          '$6$ nhóm $-\\text{OH}$ và không có nhóm carbonyl.',
        ],
        answer: 'B',
      },
      {
        stem: 'Thuốc thử dùng để phân biệt dung dịch glucose và dung dịch fructose là',
        options: [
          '$\\text{Cu(OH)}_2$ ở nhiệt độ thường.',
          'thuốc thử Tollens ($[\\text{Ag(NH}_3)_2]\\text{OH}$).',
          'dung dịch $\\text{NaOH}$ loãng.',
          'nước bromine ($\\text{Br}_2$).',
        ],
        answer: 'D',
      },
      {
        stem: 'Thuỷ phân hoàn toàn saccharose trong dung dịch acid loãng, đun nóng thu được sản phẩm là',
        options: ['chỉ có glucose.', 'chỉ có fructose.', 'glucose và fructose.', 'maltose và glucose.'],
        answer: 'C',
      },
      {
        stem: 'Nhỏ vài giọt dung dịch iodine ($\\text{I}_2$) vào mặt cắt củ khoai lang tươi thấy xuất hiện màu xanh tím. Hiện tượng này chứng tỏ trong khoai lang có chứa',
        options: ['tinh bột.', 'cellulose.', 'saccharose.', 'fructose.'],
        answer: 'A',
      },
      {
        stem: 'Phát biểu nào sau đây đúng khi nói về cellulose?',
        options: [
          'Cellulose tan tốt trong nước nóng tạo hồ keo.',
          'Cellulose có cấu trúc mạch phân nhánh giống amylopectin.',
          'Cellulose tham gia phản ứng tráng bạc với thuốc thử Tollens.',
          'Mỗi mắt xích glucose trong phân tử cellulose còn $3$ nhóm $-\\text{OH}$ tự do nên có thể phản ứng với $\\text{HNO}_3$ đặc (xúc tác $\\text{H}_2\\text{SO}_4$ đặc).',
        ],
        answer: 'D',
      },
      {
        stem: 'Amine nào sau đây là amine bậc hai?',
        options: [
          '$\\text{CH}_3\\text{NH}_2$.',
          '$\\text{CH}_3\\text{NHCH}_3$.',
          '$(\\text{CH}_3)_3\\text{N}$.',
          '$\\text{C}_6\\text{H}_5\\text{NH}_2$.',
        ],
        answer: 'B',
      },
      {
        stem: 'Nhỏ nước bromine dư vào ống nghiệm chứa dung dịch aniline ($\\text{C}_6\\text{H}_5\\text{NH}_2$) ở nhiệt độ thường, hiện tượng quan sát được là',
        options: [
          'xuất hiện kết tủa trắng.',
          'có khí không màu thoát ra.',
          'dung dịch chuyển sang màu tím.',
          'không có hiện tượng xảy ra.',
        ],
        answer: 'A',
      },
      {
        stem: 'Dung dịch chất nào sau đây <b>không</b> làm đổi màu giấy quỳ tím?',
        options: [
          'Methylamine ($\\text{CH}_3\\text{NH}_2$).',
          'Dimethylamine ($\\text{CH}_3\\text{NHCH}_3$).',
          'Aniline ($\\text{C}_6\\text{H}_5\\text{NH}_2$).',
          'Ethylamine ($\\text{C}_2\\text{H}_5\\text{NH}_2$).',
        ],
        answer: 'C',
      },
      {
        stem: 'Công thức cấu tạo thu gọn của glycine ($\\text{Gly}$) là',
        options: [
          '$\\text{CH}_3-\\text{CH(NH}_2)-\\text{COOH}$.',
          '$\\text{H}_2\\text{N}-\\text{CH}_2-\\text{COOH}$.',
          '$\\text{H}_2\\text{N}-[\\text{CH}_2]_4-\\text{CH(NH}_2)-\\text{COOH}$.',
          '$\\text{HOOC}-\\text{CH}_2-\\text{CH}_2-\\text{CH(NH}_2)-\\text{COOH}$.',
        ],
        answer: 'B',
      },
      {
        stem: 'Dung dịch amino acid nào sau đây làm giấy quỳ tím chuyển sang màu xanh?',
        options: ['Glycine.', 'Alanine.', 'Glutamic acid.', 'Lysine.'],
        answer: 'D',
      },
      {
        stem: 'Số liên kết peptide ($-\\text{CO}-\\text{NH}-$) có trong một phân tử tripeptide $\\text{Gly}-\\text{Ala}-\\text{Val}$ là',
        options: ['$1$.', '$2$.', '$3$.', '$4$.'],
        answer: 'B',
      },
      {
        stem: 'Chất nào sau đây <b>không</b> có phản ứng màu biuret với $\\text{Cu(OH)}_2$ trong môi trường kiềm?',
        options: [
          '$\\text{Gly}-\\text{Ala}-\\text{Gly}$.',
          'Albumin (lòng trắng trứng).',
          '$\\text{Gly}-\\text{Ala}$.',
          '$\\text{Ala}-\\text{Val}-\\text{Gly}-\\text{Ala}$.',
        ],
        answer: 'C',
      },
    ],
    tfTitle: 'PHẦN II. Câu trắc nghiệm đúng sai (4,0 điểm)',
    tfNote: 'Thí sinh trả lời từ câu 1 đến câu 4. Trong mỗi ý a), b), c), d) ở mỗi câu, thí sinh chọn đúng hoặc sai.',
    tfPointsEach: '1,0',
    tf: [
      {
        stem: 'Tiến hành thí nghiệm điều chế ethyl acetate trong phòng thí nghiệm: cho $1\\text{ mL}$ ethanol nguyên chất, $1\\text{ mL}$ acetic acid nguyên chất và vài giọt $\\text{H}_2\\text{SO}_4$ đặc vào ống nghiệm, đun cách thuỷ ở $65^\\circ\\text{C} - 70^\\circ\\text{C}$ trong $5$ phút, sau đó làm lạnh và thêm $2\\text{ mL}$ dung dịch $\\text{NaCl}$ bão hoà.',
        statements: [
          'Phản ứng ester hoá giữa acetic acid và ethanol là phản ứng thuận nghịch.',
          '$\\text{H}_2\\text{SO}_4$ đặc vừa đóng vai trò chất xúc tác vừa hút nước làm chuyển dịch cân bằng theo chiều thuận.',
          'Dung dịch $\\text{NaCl}$ bão hoà được thêm vào nhằm trung hoà hoàn toàn lượng $\\text{H}_2\\text{SO}_4$ đặc còn dư.',
          'Sau khi thêm dung dịch $\\text{NaCl}$ bão hoà và để yên, chất lỏng tách thành hai lớp, lớp trên là ethyl acetate có mùi thơm dễ chịu.',
        ],
        answer: 'ĐĐSĐ',
        explanation: 'c) Sai vì $\\text{NaCl}$ bão hoà không trung hoà acid mà giúp tăng khối lượng riêng lớp nước và giảm độ tan của ester để ester dễ tách lớp nổi lên trên.',
      },
      {
        stem: 'Xét chất béo triolein có công thức $(\\text{C}_{17}\\text{H}_{33}\\text{COO})_3\\text{C}_3\\text{H}_5$ (phân tử khối $M = 884\\text{ g/mol}$).',
        statements: [
          'Ở điều kiện thường, triolein tồn tại ở trạng thái rắn do chứa gốc acid béo no.',
          'Hydrogen hoá hoàn toàn $1\\text{ mol}$ triolein (xúc tác $\\text{Ni},\\, t^\\circ$) cần vừa đủ $3\\text{ mol}$ $\\text{H}_2$, thu được tristearin.',
          'Đun nóng $88,4\\text{ g}$ triolein với dung dịch $\\text{NaOH}$ dư thu được $9,2\\text{ g}$ glycerol.',
          'Xà phòng hoá hoàn toàn triolein trong dung dịch $\\text{NaOH}$ thu được muối sodium stearate.',
        ],
        answer: 'SĐĐS',
        explanation: 'a) Triolein chứa gốc acid béo không no nên ở trạng thái lỏng. b) Có $3$ liên kết $\\text{C}=\\text{C}$ nên cộng $3\\text{ mol }\\text{H}_2$. c) $n_\\text{triolein} = 0,1\\text{ mol} \\Rightarrow m_\\text{glycerol} = 0,1 \\times 92 = 9,2\\text{ g}$. d) Thu được sodium oleate ($\\text{C}_{17}\\text{H}_{33}\\text{COONa}$).',
      },
      {
        stem: 'Xét bốn carbohydrate phổ biến trong tự nhiên và công nghiệp gồm: glucose, fructose, saccharose và tinh bột.',
        statements: [
          'Glucose và fructose là đồng phân cấu tạo của nhau, cùng có công thức phân tử $\\text{C}_6\\text{H}_{12}\\text{O}_6$.',
          'Cả bốn chất trên đều tham gia phản ứng thuỷ phân trong môi trường acid khi đun nóng.',
          'Glucose, fructose và saccharose đều hoà tan $\\text{Cu(OH)}_2$ ở nhiệt độ thường tạo dung dịch màu xanh lam.',
          'Trong công nghiệp, thuỷ phân tinh bột thu được glucose, sau đó lên men glucose thu được ethanol dùng làm nhiên liệu sinh học.',
        ],
        answer: 'ĐSĐĐ',
        explanation: 'b) Sai vì glucose và fructose là monosaccharide nên không tham gia phản ứng thuỷ phân.',
      },
      {
        stem: 'Xét amino acid alanine ($\\text{H}_2\\text{N}-\\text{CH(CH}_3)-\\text{COOH}$, $M = 89$) và tripeptide $Y$ có công thức $\\text{Gly}-\\text{Ala}-\\text{Gly}$ ($M = 203$).',
        statements: [
          'Ở điều kiện thường, alanine tồn tại chủ yếu ở dạng ion lưỡng cực, là chất rắn kết tinh, dễ tan trong nước.',
          'Cho $8,9\\text{ g}$ alanine phản ứng hoàn toàn với dung dịch $\\text{NaOH}$ vừa đủ thu được $11,1\\text{ g}$ muối.',
          'Trong phân tử tripeptide $\\text{Gly}-\\text{Ala}-\\text{Gly}$, amino acid đầu N là alanine và amino acid đầu C là glycine.',
          'Thuỷ phân hoàn toàn $0,1\\text{ mol}$ $\\text{Gly}-\\text{Ala}-\\text{Gly}$ trong dung dịch $\\text{HCl}$ dư cần phản ứng với $0,2\\text{ mol}$ $\\text{HCl}$.',
        ],
        answer: 'ĐĐSS',
        explanation: 'b) $n_\\text{Ala} = 0,1\\text{ mol} \\Rightarrow m_\\text{muối} = 0,1 \\times (89 + 22) = 11,1\\text{ g}$. c) Cả đầu N và đầu C đều là Gly. d) Cần $0,3\\text{ mol }\\text{HCl}$ vì có $3$ mắt xích amino acid.',
      },
    ],
    shortTitle: 'PHẦN III. Câu trắc nghiệm trả lời ngắn (1,5 điểm)',
    shortNote: 'Thí sinh trả lời từ câu 1 đến câu 6.',
    shortPointsEach: '0,25',
    short: [
      {
        stem: 'Đun nóng $12\\text{ g}$ acetic acid ($\\text{CH}_3\\text{COOH}$) với $13,8\\text{ g}$ ethanol ($\\text{C}_2\\text{H}_5\\text{OH}$) có xúc tác $\\text{H}_2\\text{SO}_4$ đặc, hiệu suất phản ứng đạt $75\\%$. Khối lượng ethyl acetate thu được bằng bao nhiêu gam?',
        answer: '13,2',
        explanation: '$n_\\text{acid} = 0,2\\text{ mol} \\lt n_\\text{alcohol} = 0,3\\text{ mol}$; $m_\\text{ester} = 0,2 \\times 0,75 \\times 88 = 13,2\\text{ g}$',
      },
      {
        stem: 'Cho $17,6\\text{ g}$ ethyl acetate tác dụng hoàn toàn với $250\\text{ mL}$ dung dịch $\\text{NaOH}\\ 1\\text{ M}$, cô cạn dung dịch sau phản ứng thu được $m$ gam chất rắn khan. Giá trị của $m$ bằng bao nhiêu?',
        answer: '18,4',
        explanation: '$n_\\text{ester} = 0,2\\text{ mol}$; $n_\\text{NaOH} = 0,25\\text{ mol}$ (dư $0,05\\text{ mol}$); $m = 0,2 \\times 82 + 0,05 \\times 40 = 18,4\\text{ g}$',
      },
      {
        stem: 'Cho $9\\text{ g}$ glucose tác dụng hết với lượng dư thuốc thử Tollens đun nóng, thu được bao nhiêu gam bạc ($\\text{Ag}$)?',
        answer: '10,8',
        explanation: '$n_\\text{glucose} = 9/180 = 0,05\\text{ mol} \\Rightarrow n_\\text{Ag} = 0,1\\text{ mol} \\Rightarrow m_\\text{Ag} = 10,8\\text{ g}$',
      },
      {
        stem: 'Lên men $162\\text{ kg}$ tinh bột thành ethanol với hiệu suất cả quá trình đạt $80\\%$. Khối lượng ethanol thu được bằng bao nhiêu kilôgam ($\\text{kg}$)?',
        answer: '73,6',
        explanation: '$n_{\\text{C}_6\\text{H}_{10}\\text{O}_5} = 1\\text{ kmol} \\Rightarrow m_{\\text{C}_2\\text{H}_5\\text{OH}} = 2 \\times 1 \\times 0,8 \\times 46 = 73,6\\text{ kg}$',
      },
      {
        stem: 'Cho $9,3\\text{ g}$ methylamine ($\\text{CH}_3\\text{NH}_2$) tác dụng vừa đủ với $V\\text{ mL}$ dung dịch $\\text{HCl}\\ 1,5\\text{ M}$. Giá trị của $V$ bằng bao nhiêu?',
        answer: '200',
        explanation: '$n_{\\text{CH}_3\\text{NH}_2} = 9,3/31 = 0,3\\text{ mol} \\Rightarrow V = 0,3/1,5 = 0,2\\text{ lít} = 200\\text{ mL}$',
      },
      {
        stem: 'Thuỷ phân hoàn toàn $20,3\\text{ g}$ tripeptide $\\text{Gly}-\\text{Ala}-\\text{Gly}$ ($M = 203$) trong dung dịch $\\text{NaOH}$ dư, đun nóng. Khối lượng muối thu được sau phản ứng bằng bao nhiêu gam?',
        answer: '30,5',
        explanation: '$n_\\text{peptide} = 0,1\\text{ mol}$; BTKL: $m_\\text{muối} = 20,3 + 0,3 \\times 40 - 0,1 \\times 18 = 30,5\\text{ g}$',
      },
    ],
  }),

  // =========================================================================
  // 3. SINH HỌC 12 — CHUẨN TN THPT 2025 (28 câu · QĐ 764/BGDĐT · 10,0 điểm)
  // =========================================================================
  buildCommunityExam({
    slug: 'de-kiem-tra-sinh-hoc-12-co-che-di-truyen-phan-tu-a1111111-1111-4111-8111-111111111107',
    title: 'Đề luyện tập Sinh học 12 — Di truyền phân tử & Quy luật Mendel (Cấu trúc 2025)',
    subject: 'sinh-hoc',
    grade: 12,
    author: 'Cô Diệu Linh',
    copies: 42,
    durationMinutes: 50,
    examStandard: 'Chuẩn TN THPT 2025 (28 câu · QĐ 764/BGDĐT)',
    departmentLine: 'BỘ ĐỀ ÔN TẬP THAM KHẢO',
    schoolLine: 'BIÊN SOẠN: CÔ DIỆU LINH',
    examHeading: 'ĐỀ LUYỆN TẬP THEO CẤU TRÚC TN THPT 2025',
    subjectGradeLine: 'Môn: Sinh học – Lớp 12',
    code: '0401',
    numbering: 'restart',
    mcTitle: 'PHẦN I. Câu trắc nghiệm nhiều phương án lựa chọn (4,5 điểm)',
    mcNote: 'Thí sinh trả lời từ câu 1 đến câu 18. Mỗi câu hỏi thí sinh chỉ chọn một phương án.',
    mcPointsEach: '0,25',
    mc: [
      {
        stem: 'Các đơn phân cấu tạo nên phân tử DNA gồm bốn loại nucleotide là',
        options: ['A, U, G, C.', 'A, T, U, G.', 'T, U, G, C.', 'A, T, G, C.'],
        answer: 'D',
      },
      {
        stem: 'Trong cấu trúc xoắn kép của phân tử DNA, giữa hai mạch đơn các base nitơ liên kết bổ sung với nhau bằng liên kết hydrogen theo nguyên tắc',
        options: [
          'A liên kết với T bằng $3$ liên kết hydrogen, G liên kết với C bằng $2$ liên kết hydrogen.',
          'A liên kết với T bằng $2$ liên kết hydrogen, G liên kết với C bằng $3$ liên kết hydrogen.',
          'A liên kết với U bằng $2$ liên kết hydrogen, G liên kết với C bằng $3$ liên kết hydrogen.',
          'A liên kết với G bằng $2$ liên kết hydrogen, T liên kết với C bằng $3$ liên kết hydrogen.',
        ],
        answer: 'B',
      },
      {
        stem: 'Trong quá trình tái bản DNA, enzyme DNA polymerase tổng hợp mạch polynucleotide mới theo chiều',
        options: [
          '$5\' \\to 3\'$.',
          '$3\' \\to 5\'$.',
          'cả hai chiều $5\' \\to 3\'$ và $3\' \\to 5\'$ trên cùng một mạch.',
          'ngẫu nhiên tuỳ theo trình tự nucleotide trên mạch khuôn.',
        ],
        answer: 'A',
      },
      {
        stem: 'Trên mạch khuôn có chiều $5\' \\to 3\'$, mạch DNA mới được tổng hợp gián đoạn thành từng đoạn Okazaki. Enzyme nào sau đây xúc tác nối các đoạn Okazaki thành mạch hoàn chỉnh?',
        options: ['RNA polymerase.', 'Helicase.', 'DNA ligase.', 'Primase.'],
        answer: 'C',
      },
      {
        stem: 'Kết quả của một lần tái bản từ một phân tử DNA mẹ tạo ra hai phân tử DNA con giống hệt nhau và giống DNA mẹ, mỗi phân tử con gồm một mạch cũ của DNA mẹ và một mạch mới tổng hợp. Đây là biểu hiện của nguyên tắc',
        options: [
          'bảo toàn hoàn toàn.',
          'bán bảo toàn.',
          'phân tán ngẫu nhiên.',
          'khuôn mẫu gián đoạn.',
        ],
        answer: 'B',
      },
      {
        stem: 'Loại phân tử nucleic acid nào sau đây làm khuôn trực tiếp cho quá trình dịch mã tổng hợp chuỗi polypeptide tại ribosome?',
        options: ['DNA.', 'rRNA.', 'tRNA.', 'mRNA.'],
        answer: 'D',
      },
      {
        stem: 'Một đoạn mạch khuôn của gene có trình tự $3\'-\\text{TAC GGA CTT}-5\'$. Đoạn phân tử mRNA được phiên mã từ đoạn mạch khuôn này có trình tự là',
        options: [
          '$5\'-\\text{ATG CCT GAA}-3\'$.',
          '$3\'-\\text{AUG CCU GAA}-5\'$.',
          '$5\'-\\text{AUG CCU GAA}-3\'$.',
          '$5\'-\\text{UAC GGA CUU}-3\'$.',
        ],
        answer: 'C',
      },
      {
        stem: 'Bộ ba nào sau đây trên phân tử mRNA là mã mở đầu quy định amino acid mở đầu (methionine ở sinh vật nhân thực)?',
        options: ['$5\'\\text{AUG}3\'$.', '$5\'\\text{UAA}3\'$.', '$5\'\\text{UAG}3\'$.', '$5\'\\text{UGA}3\'$.'],
        answer: 'A',
      },
      {
        stem: 'Hiện tượng nhiều bộ ba khác nhau cùng mã hoá cho một loại amino acid thể hiện đặc điểm nào của mã di truyền?',
        options: ['Tính đặc hiệu.', 'Tính phổ biến.', 'Tính liên tục.', 'Tính thoái hoá.'],
        answer: 'D',
      },
      {
        stem: 'Trong quá trình dịch mã, nếu một codon trên mRNA có trình tự $5\'\\text{GCA}3\'$ thì bộ ba đối mã (anticodon) tương ứng trên tRNA khớp bổ sung với nó là',
        options: ['$3\'\\text{GCA}5\'$.', '$3\'\\text{CGU}5\'$.', '$3\'\\text{CGT}5\'$.', '$5\'\\text{CGU}3\'$.'],
        answer: 'B',
      },
      {
        stem: 'Theo mô hình của Jacob và Monod, cấu trúc của một operon <i>lac</i> ở vi khuẩn <i>E. coli</i> gồm các thành phần là',
        options: [
          'vùng khởi động (P), vùng vận hành (O) và các gene cấu trúc (<i>lacZ</i>, <i>lacY</i>, <i>lacA</i>).',
          'gene điều hoà (<i>lacI</i>), vùng khởi động (P) và vùng vận hành (O).',
          'gene điều hoà (<i>lacI</i>), vùng vận hành (O) và các gene cấu trúc (<i>lacZ</i>, <i>lacY</i>, <i>lacA</i>).',
          'chỉ gồm ba gene cấu trúc <i>lacZ</i>, <i>lacY</i>, <i>lacA</i>.',
        ],
        answer: 'A',
      },
      {
        stem: 'Trong cơ chế điều hoà biểu hiện của operon <i>lac</i> ở <i>E. coli</i>, khi môi trường có lactose thì chất cảm ứng (allolactose) sẽ tương tác trực tiếp với thành phần nào sau đây?',
        options: ['Vùng vận hành O.', 'Enzyme RNA polymerase.', 'Protein ức chế.', 'Gene cấu trúc <i>lacZ</i>.'],
        answer: 'C',
      },
      {
        stem: 'Một đột biến điểm làm thay thế một cặp nucleotide $\\text{A}-\\text{T}$ bằng một cặp $\\text{G}-\\text{C}$ trong vùng mã hoá của gene. Số liên kết hydrogen của gene sau đột biến sẽ',
        options: ['giảm đi $1$.', 'tăng thêm $1$.', 'tăng thêm $2$.', 'không thay đổi.'],
        answer: 'B',
      },
      {
        stem: 'Dạng đột biến điểm nào sau đây thường gây hậu quả nghiêm trọng nhất đến cấu trúc chuỗi polypeptide do làm thay đổi khung đọc mã từ vị trí đột biến trở về sau?',
        options: [
          'Thay thế một cặp nucleotide ở bộ ba cuối cùng.',
          'Thay thế một cặp nucleotide đồng nghĩa (đột biến im lặng).',
          'Đảo vị trí hai cặp nucleotide trong vùng không mã hoá.',
          'Mất hoặc thêm một cặp nucleotide ngay sau bộ ba mở đầu.',
        ],
        answer: 'D',
      },
      {
        stem: 'Ở sinh vật nhân thực, đơn vị cấu trúc cơ bản của sợi cơ bản (nhiễm sắc thể) gồm lõi $8$ phân tử protein histone được quấn quanh bởi một đoạn DNA gọi là',
        options: ['chromatid.', 'tâm động.', 'nucleosome.', 'telomere.'],
        answer: 'C',
      },
      {
        stem: 'Ở đại mạch, dạng đột biến cấu trúc nhiễm sắc thể nào làm tăng hoạt tính của enzyme amylase, có ý nghĩa quan trọng trong công nghiệp sản xuất bia?',
        options: ['Lặp đoạn.', 'Mất đoạn.', 'Đảo đoạn.', 'Chuyển đoạn tương hỗ.'],
        answer: 'A',
      },
      {
        stem: 'Biết một gene quy định một tính trạng, allele trội là trội hoàn toàn. Phép lai $Aa \\times Aa$ cho đời con có tỉ lệ kiểu hình là',
        options: ['$1 : 1$.', '$1 : 2 : 1$.', '$9 : 3 : 3 : 1$.', '$3 : 1$.'],
        answer: 'D',
      },
      {
        stem: 'Một cơ thể lưỡng bội có kiểu gene $AaBbDd$ (các cặp gene nằm trên các cặp nhiễm sắc thể tương đồng khác nhau) giảm phân bình thường tạo ra tối đa bao nhiêu loại giao tử?',
        options: ['$6$.', '$8$.', '$4$.', '$16$.'],
        answer: 'B',
      },
    ],
    tfTitle: 'PHẦN II. Câu trắc nghiệm đúng sai (4,0 điểm)',
    tfNote: 'Thí sinh trả lời từ câu 1 đến câu 4. Trong mỗi ý a), b), c), d) ở mỗi câu, thí sinh chọn đúng hoặc sai.',
    tfPointsEach: '1,0',
    tf: [
      {
        stem: 'Một gene không phân mảnh ở vi khuẩn có chiều dài $L = 5100\\text{ Å}$ ($510\\text{ nm}$), trong đó số nucleotide loại A chiếm $20\\%$ tổng số nucleotide của gene.',
        statements: [
          'Tổng số nucleotide của gene bằng $3000$ nucleotide.',
          'Số lượng nucleotide loại G của gene là $600$ nucleotide.',
          'Số liên kết hydrogen của gene bằng $3900$.',
          'Nếu gene này tái bản liên tiếp $3$ lần thì tạo ra $8$ phân tử DNA con, trong đó có $6$ phân tử được cấu tạo hoàn toàn từ nguyên liệu mới của môi trường.',
        ],
        answer: 'ĐSĐĐ',
        explanation: 'a) $N = 2L/3,4 = 3000$. b) $A = T = 600$, $G = C = 30\\% \\times 3000 = 900$. c) $H = 2(600) + 3(900) = 3900$. d) $2^3 = 8$; hoàn toàn mới $= 2^3 - 2 = 6$.',
      },
      {
        stem: 'Khi nghiên cứu cơ chế điều hoà biểu hiện của operon <i>lac</i> ở vi khuẩn <i>E. coli</i>, các nhà khoa học phân tích ảnh hưởng của một số đột biến lên sự phiên mã của cụm gene cấu trúc (<i>lacZ</i>, <i>lacY</i>, <i>lacA</i>).',
        statements: [
          'Ở chủng kiểu dại (bình thường), khi môi trường không có lactose, protein ức chế liên kết với vùng vận hành O nên cụm gene cấu trúc không được phiên mã.',
          'Nếu đột biến làm mất chức năng của gene điều hoà <i>lacI</i> (không tạo được protein ức chế có hoạt tính) thì cụm gene cấu trúc phiên mã ngay cả khi môi trường không có lactose.',
          'Nếu đột biến làm hỏng vùng khởi động P của operon khiến RNA polymerase không thể bám vào thì các gene cấu trúc vẫn phiên mã bình thường khi có lactose.',
          'Nếu đột biến ở vùng vận hành O khiến protein ức chế không thể bám vào O thì các gene cấu trúc phiên mã liên tục ngay cả khi không có lactose.',
        ],
        answer: 'ĐĐSĐ',
        explanation: 'c) Sai vì RNA polymerase không bám được vào vùng khởi động P nên operon không thể phiên mã kể cả khi có lactose.',
      },
      {
        stem: 'Xét một đoạn mạch khuôn (mạch gốc) của một gene ở sinh vật nhân sơ có trình tự: $3\'-\\text{TAC TTG CGA ACC ACT}-5\'$.',
        statements: [
          'Trình tự phân tử mRNA được phiên mã từ đoạn mạch khuôn trên là $5\'-\\text{AUG AAC GCU UGG UAG}-3\'$.',
          'Khi dịch mã từ đoạn mRNA bình thường này, chuỗi polypeptide tạo thành gồm $4$ amino acid (tính cả amino acid mở đầu).',
          'Nếu đột biến điểm thay thế nucleotide thứ $12$ (tính từ đầu $3\'$ mạch khuôn, là C) bằng T thì bộ ba thứ tư trên mRNA biến đổi thành $5\'\\text{UGA}3\'$, làm quá trình dịch mã dừng sớm.',
          'Đột biến thay thế nói trên làm tăng chiều dài của chuỗi polypeptide so với bình thường.',
        ],
        answer: 'SĐĐS',
        explanation: 'a) Bộ ba cuối $\\text{ACT}$ phiên mã thành $\\text{UGA}$, không phải $\\text{UAG}$. b) $4$ codon mã hoá ($\\text{AUG, AAC, GCU, UGG}$) + $1$ codon kết thúc ($\\text{UGA}$). c) $\\text{ACC} \\to \\text{ACT}$ làm mRNA đổi $\\text{UGG} \\to \\text{UGA}$ (mã kết thúc). d) Chuỗi polypeptide bị rút ngắn còn $3$ amino acid.',
      },
      {
        stem: 'Ở đậu Hà Lan, xét $2$ cặp tính trạng di truyền độc lập: hạt vàng ($A$) trội hoàn toàn so với hạt xanh ($a$); hạt trơn ($B$) trội hoàn toàn so với hạt nhăn ($b$). Cho cây dị hợp hai cặp gene ($AaBb$) tự thụ phấn thu được đời con $F_1$.',
        statements: [
          'Ở $F_1$ xuất hiện $9$ loại kiểu gene và $4$ loại kiểu hình khác nhau.',
          'Tỉ lệ cây hạt vàng, trơn ($A\\_B\\_$) ở $F_1$ chiếm $\\dfrac{9}{16}$.',
          'Trong số các cây hạt vàng, trơn ở $F_1$, tỉ lệ cây thuần chủng ($AABB$) chiếm $\\dfrac{1}{16}$.',
          'Tỉ lệ cây dị hợp hai cặp gene ($AaBb$) ở $F_1$ là $50\\%$.',
        ],
        answer: 'ĐĐSS',
        explanation: 'c) Trong số các cây vàng, trơn ($9/16$) thì $AABB$ chiếm $1/9$ (chỉ bằng $1/16$ nếu tính trên toàn bộ $F_1$). d) $AaBb$ chiếm $4/16 = 25\\%$.',
      },
    ],
    shortTitle: 'PHẦN III. Câu trắc nghiệm trả lời ngắn (1,5 điểm)',
    shortNote: 'Thí sinh trả lời từ câu 1 đến câu 6.',
    shortPointsEach: '0,25',
    short: [
      {
        stem: 'Một phân tử DNA mạch kép có chiều dài $4080\\text{ Å}$ ($408\\text{ nm}$). Tổng số nucleotide của phân tử DNA này bằng bao nhiêu?',
        answer: '2400',
        explanation: '$N = \\dfrac{2 \\times 4080}{3,4} = 2400$ nucleotide',
      },
      {
        stem: 'Một gene có tổng cộng $2400$ nucleotide, trong đó số nucleotide loại A bằng $480$. Tính số liên kết hydrogen của gene này.',
        answer: '3120',
        explanation: '$G = 2400/2 - 480 = 720$; $H = 2A + 3G = 2(480) + 3(720) = 3120$',
      },
      {
        stem: 'Một phân tử DNA tái bản liên tiếp $4$ lần sẽ tạo ra bao nhiêu phân tử DNA con?',
        answer: '16',
        explanation: '$2^4 = 16$ phân tử DNA con',
      },
      {
        stem: 'Một phân tử mRNA trưởng thành có vùng mã hoá gồm $900$ ribonucleotide (tính cả bộ ba mở đầu và một bộ ba kết thúc). Khi một ribosome dịch mã hết vùng mã hoá này, chuỗi polypeptide hoàn chỉnh (sau khi cắt bỏ amino acid mở đầu) có bao nhiêu amino acid?',
        answer: '298',
        explanation: 'Số bộ ba $= 900/3 = 300$; số amino acid chuỗi hoàn chỉnh $= 300 - 2 = 298$',
      },
      {
        stem: 'Cho phép lai $AaBbDd \\times AaBbdd$ (các cặp gene phân li độc lập). Tính số loại kiểu gene tối đa thu được ở đời con.',
        answer: '18',
        explanation: '$3 \\times 3 \\times 2 = 18$ loại kiểu gene',
      },
      {
        stem: 'Cho phép lai $AaBb \\times Aabb$ (các gene phân li độc lập, mỗi gene quy định một tính trạng, trội hoàn toàn). Tỉ lệ cá thể ở đời con có kiểu hình trội về cả hai tính trạng bằng bao nhiêu phần trăm?',
        answer: '37,5',
        explanation: '$P(A\\_B\\_) = \\dfrac{3}{4} \\times \\dfrac{1}{2} = \\dfrac{3}{8} = 37,5\\%$',
      },
    ],
  }),

  // =========================================================================
  // 4. VẬT LÍ 10 — CHUẨN CÔNG VĂN 7991/BGDĐT (21 câu · 10,0 điểm)
  // =========================================================================
  buildCommunityExam({
    slug: 'de-kiem-tra-vat-li-10-dong-hoc-va-ba-dinh-luat-newton-a1111111-1111-4111-8111-111111111122',
    title: 'Đề ôn tập giữa kì I Vật lí 10 — Động học & Ba định luật Newton',
    subject: 'vat-li',
    grade: 10,
    author: 'Thầy Gia Huy',
    copies: 65,
    durationMinutes: 45,
    examStandard: 'Chuẩn Công văn 7991/BGDĐT',
    departmentLine: 'BỘ ĐỀ ÔN TẬP THAM KHẢO',
    schoolLine: 'BIÊN SOẠN: THẦY GIA HUY',
    examHeading: 'ĐỀ ÔN TẬP THAM KHẢO GIỮA HỌC KÌ I',
    subjectGradeLine: 'Môn: Vật lí – Lớp 10',
    code: '101',
    numbering: 'continuous',
    mcTitle: 'PHẦN I. Câu trắc nghiệm nhiều phương án lựa chọn (3,0 điểm)',
    mcNote: 'Thí sinh trả lời từ câu 1 đến câu 12. Mỗi câu hỏi thí sinh chỉ chọn một phương án.',
    mcPointsEach: '0,25',
    mc: [
      {
        stem: 'Một học sinh đi bộ từ nhà đến trường dài $600\\text{ m}$ theo một đường thẳng rồi đi ngược lại $200\\text{ m}$ đến hiệu sách. Quãng đường đi được và độ lớn độ dịch chuyển của học sinh lần lượt là',
        options: [
          '$400\\text{ m}$ và $800\\text{ m}$.',
          '$800\\text{ m}$ và $400\\text{ m}$.',
          '$800\\text{ m}$ và $800\\text{ m}$.',
          '$600\\text{ m}$ và $200\\text{ m}$.',
        ],
        answer: 'B',
      },
      {
        stem: 'Đại lượng nào sau đây là đại lượng vectơ?',
        options: ['Quãng đường đi được.', 'Tốc độ trung bình.', 'Thời gian chuyển động.', 'Độ dịch chuyển.'],
        answer: 'D',
      },
      {
        stem: 'Một ô tô đang chuyển động thẳng với vận tốc $10\\text{ m/s}$ thì tăng tốc đều, sau $5\\text{ s}$ đạt vận tốc $25\\text{ m/s}$. Gia tốc của ô tô là',
        options: ['$3\\text{ m/s}^2$.', '$5\\text{ m/s}^2$.', '$7\\text{ m/s}^2$.', '$1,5\\text{ m/s}^2$.'],
        answer: 'A',
      },
      {
        stem: 'Tính chất nào sau đây đúng với chuyển động thẳng chậm dần đều?',
        options: [
          'Vectơ gia tốc luôn cùng chiều với vectơ vận tốc.',
          'Gia tốc luôn có giá trị âm trong mọi hệ quy chiếu.',
          'Vectơ gia tốc luôn ngược chiều với vectơ vận tốc.',
          'Vận tốc không đổi theo thời gian.',
        ],
        answer: 'C',
      },
      {
        stem: 'Trong đồ thị độ dịch chuyển – thời gian ($d - t$) của chuyển động thẳng đều, hệ số góc (độ dốc) của đường thẳng biểu diễn đại lượng nào?',
        options: ['Gia tốc.', 'Quãng đường.', 'Lực tác dụng.', 'Vận tốc.'],
        answer: 'D',
      },
      {
        stem: 'Một vật rơi tự do không vận tốc đầu tại nơi có gia tốc rơi tự do $g = 10\\text{ m/s}^2$. Sau $3\\text{ s}$ rơi, vận tốc của vật bằng',
        options: ['$30\\text{ m/s}$.', '$15\\text{ m/s}$.', '$45\\text{ m/s}$.', '$90\\text{ m/s}$.'],
        answer: 'A',
      },
      {
        stem: 'Bỏ qua sức cản không khí, thời gian rơi của một vật được ném ngang từ độ cao $h$ với vận tốc ban đầu $v_0$ tại nơi có gia tốc rơi tự do $g$ được tính bằng công thức',
        options: [
          '$t = \\dfrac{v_0}{g}$.',
          '$t = \\dfrac{2h}{g}$.',
          '$t = \\sqrt{\\dfrac{2h}{g}}$.',
          '$t = v_0\\sqrt{\\dfrac{2h}{g}}$.',
        ],
        answer: 'C',
      },
      {
        stem: 'Hai lực đồng quy có độ lớn $F_1 = 6\\text{ N}$ và $F_2 = 8\\text{ N}$ có phương vuông góc với nhau. Độ lớn hợp lực của hai lực này bằng',
        options: ['$14\\text{ N}$.', '$10\\text{ N}$.', '$2\\text{ N}$.', '$48\\text{ N}$.'],
        answer: 'B',
      },
      {
        stem: 'Theo định luật I Newton, đại lượng vật lí đặc trưng cho mức quán tính của một vật là',
        options: ['khối lượng của vật.', 'vận tốc của vật.', 'trọng lượng của vật.', 'hình dạng của vật.'],
        answer: 'A',
      },
      {
        stem: 'Một hợp lực có độ lớn $F = 12\\text{ N}$ tác dụng lên một vật có khối lượng $m = 4\\text{ kg}$. Độ lớn gia tốc mà vật thu được là',
        options: ['$48\\text{ m/s}^2$.', '$0,33\\text{ m/s}^2$.', '$8\\text{ m/s}^2$.', '$3\\text{ m/s}^2$.'],
        answer: 'D',
      },
      {
        stem: 'Phát biểu nào sau đây là đúng về cặp lực và phản lực theo định luật III Newton?',
        options: [
          'Luôn cân bằng nhau vì có cùng độ lớn và ngược chiều.',
          'Luôn tác dụng vào hai vật khác nhau nên không triệt tiêu nhau.',
          'Chỉ xuất hiện khi hai vật tiếp xúc trực tiếp với nhau.',
          'Lực tác dụng luôn lớn hơn phản lực khi vật này đẩy vật kia chuyển động.',
        ],
        answer: 'B',
      },
      {
        stem: 'Một vật khối lượng $m = 5\\text{ kg}$ trượt trên mặt phẳng nằm ngang với hệ số ma sát trượt $\\mu_t = 0,2$, lấy $g = 10\\text{ m/s}^2$. Độ lớn lực ma sát trượt tác dụng lên vật là',
        options: ['$1\\text{ N}$.', '$5\\text{ N}$.', '$10\\text{ N}$.', '$25\\text{ N}$.'],
        answer: 'C',
      },
    ],
    tfTitle: 'PHẦN II. Câu trắc nghiệm đúng sai (2,0 điểm)',
    tfNote: 'Thí sinh trả lời từ câu 13 đến câu 14. Trong mỗi ý a), b), c), d) ở mỗi câu, thí sinh chọn đúng hoặc sai.',
    tfPointsEach: '1,0',
    tf: [
      {
        stem: 'Một đoàn tàu bắt đầu rời ga chuyển động thẳng nhanh dần đều trên đường ray thẳng. Sau $20\\text{ s}$ kể từ lúc khởi hành, tàu đạt vận tốc $10\\text{ m/s}$.',
        statements: [
          'Gia tốc của đoàn tàu có độ lớn bằng $0,5\\text{ m/s}^2$.',
          'Quãng đường tàu đi được trong $20\\text{ s}$ đầu tiên là $100\\text{ m}$.',
          'Sau $30\\text{ s}$ kể từ lúc rời ga, vận tốc của tàu đạt $20\\text{ m/s}$.',
          'Nếu giữ nguyên gia tốc trên, tàu cần $40\\text{ s}$ kể từ lúc rời ga để đạt tốc độ $72\\text{ km/h}$.',
        ],
        answer: 'ĐĐSĐ',
        explanation: 'a) $a = 10/20 = 0,5\\text{ m/s}^2$. b) $s = \\dfrac{1}{2}at^2 = 0,5 \\times 0,5 \\times 400 = 100\\text{ m}$. c) $v(30) = 0,5 \\times 30 = 15\\text{ m/s}$. d) $72\\text{ km/h} = 20\\text{ m/s} \\Rightarrow t = 20/0,5 = 40\\text{ s}$.',
      },
      {
        stem: 'Một thùng hàng khối lượng $m = 20\\text{ kg}$ đặt trên sàn nhà nằm ngang chịu tác dụng của lực kéo $F = 80\\text{ N}$ theo phương ngang. Biết hệ số ma sát trượt giữa thùng và sàn là $\\mu_t = 0,25$, lấy $g = 10\\text{ m/s}^2$.',
        statements: [
          'Áp lực của thùng hàng lên mặt sàn có độ lớn bằng $200\\text{ N}$.',
          'Lực ma sát trượt tác dụng lên thùng hàng có độ lớn bằng $40\\text{ N}$.',
          'Gia tốc chuyển động của thùng hàng bằng $1,5\\text{ m/s}^2$.',
          'Bắt đầu từ trạng thái nghỉ, sau $4\\text{ s}$ thùng hàng đi được quãng đường $24\\text{ m}$.',
        ],
        answer: 'ĐSĐS',
        explanation: 'a) $N = mg = 200\\text{ N}$. b) $F_\\text{ms} = 0,25 \\times 200 = 50\\text{ N}$. c) $a = (80 - 50)/20 = 1,5\\text{ m/s}^2$. d) $s = \\dfrac{1}{2} \\times 1,5 \\times 4^2 = 12\\text{ m}$.',
      },
    ],
    shortTitle: 'PHẦN III. Câu trắc nghiệm trả lời ngắn (2,0 điểm)',
    shortNote: 'Thí sinh trả lời từ câu 15 đến câu 18.',
    shortPointsEach: '0,5',
    short: [
      {
        stem: 'Một ô tô đang chạy với tốc độ $54\\text{ km/h}$ ($15\\text{ m/s}$) thì hãm phanh chuyển động thẳng chậm dần đều với gia tốc có độ lớn $3\\text{ m/s}^2$ cho đến khi dừng hẳn. Quãng đường ô tô đi được kể từ lúc hãm phanh đến khi dừng hẳn bằng bao nhiêu mét?',
        answer: '37,5',
        explanation: '$s = \\dfrac{v_0^2}{2|a|} = \\dfrac{15^2}{2 \\times 3} = 37,5\\text{ m}$',
      },
      {
        stem: 'Một viên bi được ném ngang từ độ cao $h = 20\\text{ m}$ với vận tốc ban đầu $v_0 = 15\\text{ m/s}$. Lấy $g = 10\\text{ m/s}^2$, bỏ qua sức cản không khí. Tầm ném xa của viên bi bằng bao nhiêu mét?',
        answer: '30',
        explanation: '$t = \\sqrt{2h/g} = 2\\text{ s}$; $L = v_0 t = 15 \\times 2 = 30\\text{ m}$',
      },
      {
        stem: 'Một ca nô chạy xuôi dòng sông thẳng. Tốc độ của ca nô đối với nước là $18\\text{ km/h}$, tốc độ của dòng nước đối với bờ là $4\\text{ km/h}$. Tốc độ của ca nô đối với bờ bằng bao nhiêu $\\text{km/h}$?',
        answer: '22',
        explanation: '$v = v_{12} + v_{23} = 18 + 4 = 22\\text{ km/h}$',
      },
      {
        stem: 'Một lực không đổi $F$ tác dụng lên vật có khối lượng $m_1$ gây ra gia tốc $6\\text{ m/s}^2$; tác dụng lên vật có khối lượng $m_2$ gây ra gia tốc $3\\text{ m/s}^2$. Nếu dùng lực $F$ đó tác dụng lên vật có khối lượng $m = m_1 + m_2$ thì gia tốc của vật bằng bao nhiêu $\\text{m/s}^2$?',
        answer: '2',
        explanation: '$\\dfrac{1}{a} = \\dfrac{1}{a_1} + \\dfrac{1}{a_2} = \\dfrac{1}{6} + \\dfrac{1}{3} = \\dfrac{1}{2} \\Rightarrow a = 2\\text{ m/s}^2$',
      },
    ],
    essayTitle: 'PHẦN IV. Tự luận (3,0 điểm)',
    essayNote: 'Thí sinh trình bày lời giải chi tiết từ câu 19 đến câu 21.',
    essay: [
      {
        stem: 'Một vật rơi tự do từ độ cao $h = 80\\text{ m}$ so với mặt đất tại nơi có gia tốc rơi tự do $g = 10\\text{ m/s}^2$.<br/>a) Tính thời gian rơi và vận tốc của vật ngay trước khi chạm đất.<br/>b) Tính quãng đường vật rơi được trong giây cuối cùng.',
        answer: 'a) t = 4 s; v = 40 m/s. b) Δh = 35 m',
        points: '1,0',
        steps: [
          {
            text: 'Tính $t = \\sqrt{\\dfrac{2h}{g}} = \\sqrt{\\dfrac{160}{10}} = 4\\text{ s}$ và $v = gt = 40\\text{ m/s}$',
            points: '0,5',
          },
          {
            text: 'Tính quãng đường trong $3\\text{ s}$ đầu $h_3 = \\dfrac{1}{2}g \\cdot 3^2 = 45\\text{ m}$ và suy ra giây cuối $\\Delta h = 80 - 45 = 35\\text{ m}$',
            points: '0,5',
          },
        ],
      },
      {
        stem: 'Một ô tô khối lượng $m = 1200\\text{ kg}$ bắt đầu khởi hành trên đường thẳng nằm ngang dưới tác dụng của lực kéo động cơ $F_k = 3000\\text{ N}$. Biết lực cản tổng cộng ngược chiều chuyển động là $F_c = 600\\text{ N}$.<br/>a) Tính gia tốc của ô tô.<br/>b) Tính vận tốc và quãng đường ô tô đi được sau $10\\text{ s}$ khởi hành.',
        answer: 'a) a = 2 m/s². b) v = 20 m/s; s = 100 m',
        points: '1,0',
        steps: [
          {
            text: 'Áp dụng định luật II Newton: $F_k - F_c = ma \\Rightarrow a = \\dfrac{3000 - 600}{1200} = 2\\text{ m/s}^2$',
            points: '0,5',
          },
          {
            text: 'Tính $v = at = 2 \\times 10 = 20\\text{ m/s}$ và $s = \\dfrac{1}{2}at^2 = \\dfrac{1}{2} \\times 2 \\times 10^2 = 100\\text{ m}$',
            points: '0,5',
          },
        ],
      },
      {
        stem: 'Một vật khối lượng $m = 2\\text{ kg}$ trượt không vận tốc đầu từ đỉnh một mặt phẳng nghiêng góc $\\alpha = 30^\\circ$ so với phương ngang. Biết hệ số ma sát trượt giữa vật và mặt nghiêng là $\\mu_t = 0,2$, lấy $g = 10\\text{ m/s}^2$ và $\\sqrt{3} \\approx 1,73$.<br/>a) Xác định các lực tác dụng lên vật và tính độ lớn phản lực pháp tuyến $N$, lực ma sát trượt $F_\\text{ms}$.<br/>b) Tính gia tốc của vật dọc theo mặt phẳng nghiêng (làm tròn đến hai chữ số thập phân).',
        answer: 'a) N ≈ 17,3 N; F_ms ≈ 3,46 N. b) a ≈ 3,27 m/s²',
        points: '1,0',
        steps: [
          {
            text: 'Phân tích các lực ($\\vec{P}, \\vec{N}, \\vec{F}_\\text{ms}$), chiếu lên phương vuông góc mặt nghiêng: $N = mg\\cos 30^\\circ = 10\\sqrt{3} \\approx 17,3\\text{ N}$; $F_\\text{ms} = \\mu_t N \\approx 3,46\\text{ N}$',
            points: '0,5',
          },
          {
            text: 'Chiếu lên phương song song mặt nghiêng: $mg\\sin 30^\\circ - F_\\text{ms} = ma \\Rightarrow a = \\dfrac{10 - 3,46}{2} = 3,27\\text{ m/s}^2$',
            points: '0,5',
          },
        ],
      },
    ],
  }),

  // =========================================================================
  // 5. HOÁ HỌC 11 — CHUẨN CÔNG VĂN 7991/BGDĐT (21 câu · 10,0 điểm)
  // =========================================================================
  buildCommunityExam({
    slug: 'de-kiem-tra-hoa-hoc-11-can-bang-hoa-hoc-va-nitrogen-a1111111-1111-4111-8111-111111111106',
    title: 'Đề ôn tập giữa kì I Hoá học 11 — Cân bằng hoá học & Nitrogen',
    subject: 'hoa-hoc',
    grade: 11,
    author: 'Thầy Tuấn Kiệt',
    copies: 51,
    durationMinutes: 45,
    examStandard: 'Chuẩn Công văn 7991/BGDĐT',
    departmentLine: 'BỘ ĐỀ ÔN TẬP THAM KHẢO',
    schoolLine: 'BIÊN SOẠN: THẦY TUẤN KIỆT',
    examHeading: 'ĐỀ ÔN TẬP THAM KHẢO GIỮA HỌC KÌ I',
    subjectGradeLine: 'Môn: Hoá học – Lớp 11',
    code: '111',
    numbering: 'continuous',
    mcTitle: 'PHẦN I. Câu trắc nghiệm nhiều phương án lựa chọn (3,0 điểm)',
    mcNote: 'Thí sinh trả lời từ câu 1 đến câu 12. Mỗi câu hỏi thí sinh chỉ chọn một phương án. Cho nguyên tử khối: $\\text{H}=1$; $\\text{N}=14$; $\\text{O}=16$; $\\text{Cu}=64$.',
    mcPointsEach: '0,25',
    mc: [
      {
        stem: 'Tại trạng thái cân bằng hoá học của một phản ứng thuận nghịch,',
        options: [
          'phản ứng thuận và phản ứng nghịch đều dừng lại hoàn toàn.',
          'nồng độ các chất tham gia luôn bằng nồng độ các chất sản phẩm.',
          'tốc độ phản ứng thuận bằng tốc độ phản ứng nghịch và nồng độ các chất không đổi.',
          'các chất ban đầu đã chuyển hoá hoàn toàn thành sản phẩm.',
        ],
        answer: 'C',
      },
      {
        stem: 'Biểu thức hằng số cân bằng $K_C$ của phản ứng $\\text{N}_2(g) + 3\\text{H}_2(g) \\rightleftharpoons 2\\text{NH}_3(g)$ là',
        options: [
          '$K_C = \\dfrac{[\\text{NH}_3]^2}{[\\text{N}_2][\\text{H}_2]^3}$.',
          '$K_C = \\dfrac{[\\text{N}_2][\\text{H}_2]^3}{[\\text{NH}_3]^2}$.',
          '$K_C = \\dfrac{2[\\text{NH}_3]}{[\\text{N}_2]\\cdot 3[\\text{H}_2]}$.',
          '$K_C = \\dfrac{[\\text{NH}_3]}{[\\text{N}_2][\\text{H}_2]}$.',
        ],
        answer: 'A',
      },
      {
        stem: 'Chất nào sau đây là chất điện li mạnh khi tan trong nước?',
        options: ['$\\text{CH}_3\\text{COOH}$.', '$\\text{C}_2\\text{H}_5\\text{OH}$.', '$\\text{HF}$.', '$\\text{Na}_2\\text{SO}_4$.'],
        answer: 'D',
      },
      {
        stem: 'Theo thuyết Brønsted – Lowry, trong phản ứng $\\text{NH}_3 + \\text{H}_2\\text{O} \\rightleftharpoons \\text{NH}_4^+ + \\text{OH}^-$, chất đóng vai trò là base ở chiều thuận là',
        options: ['$\\text{H}_2\\text{O}$.', '$\\text{NH}_3$.', '$\\text{NH}_4^+$.', '$\\text{H}_3\\text{O}^+$.'],
        answer: 'B',
      },
      {
        stem: 'Ở $25^\\circ\\text{C}$, dung dịch $\\text{HCl}$ nồng độ $0,01\\text{ M}$ có giá trị $\\text{pH}$ bằng',
        options: ['$1$.', '$12$.', '$2$.', '$13$.'],
        answer: 'C',
      },
      {
        stem: 'Xét cân bằng hoá học $2\\text{NO}_2(g) \\rightleftharpoons \\text{N}_2\\text{O}_4(g)$ có $\\Delta_r H^\\circ_{298} = -58\\text{ kJ}$. Khi tăng nhiệt độ của hệ, cân bằng sẽ chuyển dịch theo chiều nào?',
        options: [
          'Chiều thuận (tạo thêm $\\text{N}_2\\text{O}_4$).',
          'Chiều nghịch (tạo thêm $\\text{NO}_2$).',
          'Không chuyển dịch vì $K_C$ không phụ thuộc nhiệt độ.',
          'Chuyển dịch theo chiều giảm tổng số mol khí.',
        ],
        answer: 'B',
      },
      {
        stem: 'Ở nhiệt độ thường, đơn chất nitrogen ($\\text{N}_2$) khá trơ về mặt hoá học là do',
        options: [
          'phân tử $\\text{N}_2$ chứa liên kết ba bền vững có năng lượng liên kết rất lớn.',
          'nitrogen có độ âm điện nhỏ nhất trong nhóm VA.',
          'phân tử $\\text{N}_2$ có cấu trúc phân cực mạnh.',
          'nguyên tử nitrogen có bán kính nguyên tử rất lớn.',
        ],
        answer: 'A',
      },
      {
        stem: 'Phân tử ammonia ($\\text{NH}_3$) có dạng hình học là',
        options: ['đường thẳng.', 'tam giác phẳng.', 'tứ diện đều.', 'chóp tam giác.'],
        answer: 'D',
      },
      {
        stem: 'Thuốc thử dùng để nhận biết ion ammonium ($\\text{NH}_4^+$) trong dung dịch muối là',
        options: [
          'dung dịch $\\text{HCl}$ loãng.',
          'dung dịch $\\text{NaOH}$ đun nóng và giấy quỳ tím ẩm.',
          'dung dịch $\\text{BaCl}_2$.',
          'dung dịch $\\text{AgNO}_3$.',
        ],
        answer: 'B',
      },
      {
        stem: 'Số oxi hoá của nguyên tử nitrogen trong phân tử nitric acid ($\\text{HNO}_3$) là',
        options: ['$-3$.', '$+3$.', '$+5$.', '$+4$.'],
        answer: 'C',
      },
      {
        stem: 'Hiện tượng phú dưỡng ở ao, hồ chủ yếu do sự dư thừa quá mức các hợp chất chứa hai nguyên tố dinh dưỡng nào sau đây?',
        options: [
          'Carbon và hydrogen.',
          'Sulfur và chlorine.',
          'Sodium và potassium.',
          'Nitrogen và phosphorus.',
        ],
        answer: 'D',
      },
      {
        stem: 'Cho mảnh đồng ($\\text{Cu}$) vào dung dịch $\\text{HNO}_3$ đặc, khí màu nâu đỏ thoát ra là',
        options: ['$\\text{NO}_2$.', '$\\text{NO}$.', '$\\text{N}_2\\text{O}$.', '$\\text{NH}_3$.'],
        answer: 'A',
      },
    ],
    tfTitle: 'PHẦN II. Câu trắc nghiệm đúng sai (2,0 điểm)',
    tfNote: 'Thí sinh trả lời từ câu 13 đến câu 14. Trong mỗi ý a), b), c), d) ở mỗi câu, thí sinh chọn đúng hoặc sai.',
    tfPointsEach: '1,0',
    tf: [
      {
        stem: 'Trong công nghiệp, ammonia được tổng hợp theo quá trình Haber – Bosch dựa trên cân bằng: $\\text{N}_2(g) + 3\\text{H}_2(g) \\rightleftharpoons 2\\text{NH}_3(g)$ với $\\Delta_r H^\\circ_{298} = -91,8\\text{ kJ}$.',
        statements: [
          'Phản ứng tổng hợp ammonia theo chiều thuận là phản ứng toả nhiệt.',
          'Khi tăng áp suất của hệ ở nhiệt độ không đổi, cân bằng chuyển dịch theo chiều thuận làm tăng hiệu suất tạo $\\text{NH}_3$.',
          'Việc sử dụng chất xúc tác sắt ($\\text{Fe}$) làm cân bằng chuyển dịch mạnh theo chiều thuận và tăng giá trị hằng số cân bằng $K_C$.',
          'Trong sản xuất công nghiệp, phản ứng được thực hiện ở khoảng $400^\\circ\\text{C} - 450^\\circ\\text{C}$ để đảm bảo tốc độ phản ứng đủ nhanh và hiệu suất phù hợp.',
        ],
        answer: 'ĐĐSĐ',
        explanation: 'c) Sai vì chất xúc tác chỉ làm tăng tốc độ đạt trạng thái cân bằng, không làm chuyển dịch cân bằng và không thay đổi hằng số $K_C$.',
      },
      {
        stem: 'Thực hiện phép chuẩn độ dung dịch $\\text{NaOH}$ chưa biết nồng độ bằng dung dịch chuẩn $\\text{HCl}\\ 0,10\\text{ M}$ với chất chỉ thị phenolphthalein. Lấy chính xác $10,0\\text{ mL}$ dung dịch $\\text{NaOH}$ vào bình tam giác, thêm $2$ giọt phenolphthalein; nhỏ từ từ dung dịch $\\text{HCl}\\ 0,10\\text{ M}$ từ burette đến khi dung dịch vừa mất màu hồng thì thể tích $\\text{HCl}$ tiêu thụ trung bình là $12,5\\text{ mL}$.',
        statements: [
          'Trước khi chuẩn độ, dung dịch $\\text{NaOH}$ có nhỏ phenolphthalein trong bình tam giác không có màu.',
          'Phương trình ion rút gọn của phản ứng chuẩn độ là $\\text{H}^+ + \\text{OH}^- \\to \\text{H}_2\\text{O}$.',
          'Nồng độ mol của dung dịch $\\text{NaOH}$ xác định được từ thí nghiệm là $0,125\\text{ M}$.',
          'Nếu nhỏ dư $2\\text{ mL}$ dung dịch $\\text{HCl}$ sau điểm tương đương thì dung dịch trong bình tam giác có $\\text{pH} \\gt 7$.',
        ],
        answer: 'SĐĐS',
        explanation: 'a) Phenolphthalein trong môi trường base có màu hồng. c) $C_{\\text{NaOH}} = (0,10 \\times 12,5)/10,0 = 0,125\\text{ M}$. d) Dư acid nên $\\text{pH} \\lt 7$.',
      },
    ],
    shortTitle: 'PHẦN III. Câu trắc nghiệm trả lời ngắn (2,0 điểm)',
    shortNote: 'Thí sinh trả lời từ câu 15 đến câu 18.',
    shortPointsEach: '0,5',
    short: [
      {
        stem: 'Tính $\\text{pH}$ của dung dịch $\\text{Ba(OH)}_2\\ 0,005\\text{ M}$ ở $25^\\circ\\text{C}$.',
        answer: '12',
        explanation: '$[\\text{OH}^-] = 2 \\times 0,005 = 10^{-2}\\text{ M} \\Rightarrow \\text{pOH} = 2 \\Rightarrow \\text{pH} = 12$',
      },
      {
        stem: 'Xét cân bằng $\\text{H}_2(g) + \\text{I}_2(g) \\rightleftharpoons 2\\text{HI}(g)$ ở một nhiệt độ xác định. Tại trạng thái cân bằng, nồng độ các chất là $[\\text{H}_2] = 0,2\\text{ M}$, $[\\text{I}_2] = 0,2\\text{ M}$ và $[\\text{HI}] = 1,4\\text{ M}$. Tính hằng số cân bằng $K_C$ của phản ứng.',
        answer: '49',
        explanation: '$K_C = \\dfrac{1,4^2}{0,2 \\times 0,2} = \\dfrac{1,96}{0,04} = 49$',
      },
      {
        stem: 'Trộn $4\\text{ mol}$ $\\text{N}_2$ và $10\\text{ mol}$ $\\text{H}_2$ vào bình kín rồi thực hiện phản ứng tổng hợp $\\text{NH}_3$. Khi phản ứng đạt cân bằng thu được $2\\text{ mol}$ $\\text{NH}_3$. Hiệu suất của phản ứng tổng hợp $\\text{NH}_3$ bằng bao nhiêu phần trăm?',
        answer: '30',
        explanation: 'Vì $\\dfrac{10}{3} \\lt \\dfrac{4}{1}$ nên hiệu suất tính theo $\\text{H}_2$: $n_{\\text{H}_2\\text{ pư}} = 3\\text{ mol} \\Rightarrow H = \\dfrac{3}{10} \\times 100\\% = 30\\%$',
      },
      {
        stem: 'Hoà tan hoàn toàn $6,4\\text{ g}$ đồng ($\\text{Cu}$) vào dung dịch $\\text{HNO}_3$ đặc dư thu được $V\\text{ lít}$ khí $\\text{NO}_2$ (sản phẩm khử duy nhất, ở điều kiện chuẩn $25^\\circ\\text{C},\\ 1\\text{ bar}$). Giá trị của $V$ bằng bao nhiêu (làm tròn đến hai chữ số thập phân)?',
        answer: '4,96',
        explanation: '$n_\\text{Cu} = 0,1\\text{ mol} \\Rightarrow n_{\\text{NO}_2} = 0,2\\text{ mol} \\Rightarrow V = 0,2 \\times 24,79 = 4,958 \\approx 4,96\\text{ lít}$',
      },
    ],
    essayTitle: 'PHẦN IV. Tự luận (3,0 điểm)',
    essayNote: 'Thí sinh trình bày lời giải chi tiết từ câu 19 đến câu 21.',
    essay: [
      {
        stem: 'Xét cân bằng hoá học trong bình kín dung tích $1\\text{ lít}$ ở $430^\\circ\\text{C}$: $\\text{H}_2(g) + \\text{I}_2(g) \\rightleftharpoons 2\\text{HI}(g)$ có $K_C = 64$. Ban đầu nạp vào bình $0,5\\text{ mol}$ $\\text{H}_2$ và $0,5\\text{ mol}$ $\\text{I}_2$. Tính nồng độ mol của các chất tại trạng thái cân bằng.',
        answer: '[H₂] = [I₂] = 0,1 M; [HI] = 0,8 M',
        points: '1,0',
        steps: [
          {
            text: 'Đặt nồng độ $\\text{H}_2$ phản ứng là $x\\text{ (M)}$ ($0 \\lt x \\lt 0,5$); tại cân bằng $[\\text{H}_2] = [\\text{I}_2] = 0,5 - x$, $[\\text{HI}] = 2x$',
            points: '0,25',
          },
          {
            text: 'Lập biểu thức $K_C = \\dfrac{(2x)^2}{(0,5 - x)^2} = 64 \\Rightarrow \\dfrac{2x}{0,5 - x} = 8$',
            points: '0,25',
          },
          {
            text: 'Giải phương trình tìm được $x = 0,4\\text{ M}$',
            points: '0,25',
          },
          {
            text: 'Kết luận $[\\text{H}_2] = [\\text{I}_2] = 0,1\\text{ M}$ và $[\\text{HI}] = 0,8\\text{ M}$',
            points: '0,25',
          },
        ],
      },
      {
        stem: 'Trộn $300\\text{ mL}$ dung dịch $\\text{HCl}\\ 0,1\\text{ M}$ với $200\\text{ mL}$ dung dịch $\\text{NaOH}\\ 0,125\\text{ M}$.<br/>a) Viết phương trình ion rút gọn của phản ứng xảy ra.<br/>b) Tính $\\text{pH}$ của dung dịch thu được sau phản ứng (ở $25^\\circ\\text{C}$).',
        answer: 'a) H⁺ + OH⁻ → H₂O. b) pH = 2',
        points: '1,0',
        steps: [
          {
            text: 'Viết phương trình ion rút gọn: $\\text{H}^+ + \\text{OH}^- \\to \\text{H}_2\\text{O}$',
            points: '0,25',
          },
          {
            text: 'Tính $n_{\\text{H}^+} = 0,03\\text{ mol}$, $n_{\\text{OH}^-} = 0,025\\text{ mol} \\Rightarrow \\text{H}^+$ dư $0,005\\text{ mol}$',
            points: '0,25',
          },
          {
            text: 'Tính thể tích sau trộn $V = 0,5\\text{ lít}$ và $[\\text{H}^+] = \\dfrac{0,005}{0,5} = 0,01\\text{ M}$',
            points: '0,25',
          },
          {
            text: 'Tính $\\text{pH} = -\\lg(10^{-2}) = 2$',
            points: '0,25',
          },
        ],
      },
      {
        stem: 'Viết các phương trình hoá học hoàn thành chuỗi chuyển hoá sau (ghi rõ điều kiện phản ứng nếu có):<br/>$\\text{N}_2 \\xrightarrow{(1)} \\text{NH}_3 \\xrightarrow{(2)} \\text{NO} \\xrightarrow{(3)} \\text{NO}_2 \\xrightarrow{(4)} \\text{HNO}_3$.',
        answer: '4 phương trình hoá học cân bằng đúng kèm điều kiện',
        points: '1,0',
        steps: [
          {
            text: '$(1)\\ \\text{N}_2 + 3\\text{H}_2 \\overset{t^\\circ,\\, p,\\, \\text{xt}}{\\rightleftharpoons} 2\\text{NH}_3$',
            points: '0,25',
          },
          {
            text: '$(2)\\ 4\\text{NH}_3 + 5\\text{O}_2 \\xrightarrow{850^\\circ\\text{C},\\, \\text{Pt}} 4\\text{NO} + 6\\text{H}_2\\text{O}$',
            points: '0,25',
          },
          {
            text: '$(3)\\ 2\\text{NO} + \\text{O}_2 \\to 2\\text{NO}_2$',
            points: '0,25',
          },
          {
            text: '$(4)\\ 4\\text{NO}_2 + \\text{O}_2 + 2\\text{H}_2\\text{O} \\to 4\\text{HNO}_3$',
            points: '0,25',
          },
        ],
      },
    ],
  }),

  // =========================================================================
  // 6. SINH HỌC 10 — CHUẨN CÔNG VĂN 7991/BGDĐT (21 câu · 10,0 điểm)
  // =========================================================================
  buildCommunityExam({
    slug: 'de-kiem-tra-sinh-hoc-10-cau-truc-te-bao-va-trao-doi-chat-a1111111-1111-4111-8111-111111111124',
    title: 'Đề ôn tập giữa kì I Sinh học 10 — Cấu trúc tế bào & Trao đổi chất',
    subject: 'sinh-hoc',
    grade: 10,
    author: 'Cô Hải Yến',
    copies: 36,
    durationMinutes: 45,
    examStandard: 'Chuẩn Công văn 7991/BGDĐT',
    departmentLine: 'BỘ ĐỀ ÔN TẬP THAM KHẢO',
    schoolLine: 'BIÊN SOẠN: CÔ HẢI YẾN',
    examHeading: 'ĐỀ ÔN TẬP THAM KHẢO GIỮA HỌC KÌ I',
    subjectGradeLine: 'Môn: Sinh học – Lớp 10',
    code: '102',
    numbering: 'continuous',
    mcTitle: 'PHẦN I. Câu trắc nghiệm nhiều phương án lựa chọn (3,0 điểm)',
    mcNote: 'Thí sinh trả lời từ câu 1 đến câu 12. Mỗi câu hỏi thí sinh chỉ chọn một phương án.',
    mcPointsEach: '0,25',
    mc: [
      {
        stem: 'Nội dung nào sau đây <b>không</b> thuộc học thuyết tế bào hiện đại?',
        options: [
          'Các tế bào có thể tự hình thành ngẫu nhiên từ các chất vô cơ trong tự nhiên hiện nay.',
          'Tất cả mọi sinh vật đều được cấu tạo từ một hoặc nhiều tế bào.',
          'Tế bào là đơn vị cơ bản về cấu trúc và chức năng của cơ thể sống.',
          'Các tế bào mới được sinh ra từ các tế bào có trước thông qua phân bào.',
        ],
        answer: 'A',
      },
      {
        stem: 'Bào quan nào sau đây có mặt ở cả tế bào nhân sơ và tế bào nhân thực?',
        options: ['Ti thể.', 'Lưới nội chất.', 'Bộ máy Golgi.', 'Ribosome.'],
        answer: 'D',
      },
      {
        stem: 'Thành tế bào của đa số vi khuẩn được cấu tạo chủ yếu từ chất nào sau đây?',
        options: ['Cellulose.', 'Peptidoglycan.', 'Chitin.', 'Phospholipid.'],
        answer: 'B',
      },
      {
        stem: 'Chức năng chính của lưới nội chất hạt trong tế bào nhân thực là',
        options: [
          'tổng hợp lipid và phân huỷ độc tố.',
          'tổng hợp ATP cung cấp năng lượng cho tế bào.',
          'tổng hợp các protein màng và protein tiết ra ngoài tế bào.',
          'quang hợp chuyển hoá quang năng thành hoá năng.',
        ],
        answer: 'C',
      },
      {
        stem: 'Bào quan nào sau đây được ví như "nhà máy năng lượng" cung cấp phần lớn ATP cho các hoạt động sống của tế bào nhân thực?',
        options: ['Ti thể.', 'Lysosome.', 'Không bào.', 'Peroxisome.'],
        answer: 'A',
      },
      {
        stem: 'Ở tế bào thực vật, hệ sắc tố quang hợp (diệp lục) phân bố chủ yếu trên cấu trúc nào của lục lạp?',
        options: ['Màng ngoài lục lạp.', 'Chất nền stroma.', 'Màng thylakoid.', 'Không bào trung tâm.'],
        answer: 'C',
      },
      {
        stem: 'Bào quan thực hiện chức năng sửa đổi, phân loại, đóng gói và phân phối các sản phẩm protein, lipid của tế bào là',
        options: ['ribosome.', 'trung thể.', 'ti thể.', 'bộ máy Golgi.'],
        answer: 'D',
      },
      {
        stem: 'Theo mô hình khảm động của Singer và Nicolson, thành phần hoá học chính cấu tạo nên khung cơ bản của màng sinh chất là',
        options: [
          'cellulose và tinh bột.',
          'lớp kép phospholipid và protein.',
          'DNA và protein histone.',
          'chitin và glycogen.',
        ],
        answer: 'B',
      },
      {
        stem: 'Đặc điểm chung của vận chuyển thụ động các chất qua màng sinh chất là',
        options: [
          'luôn cần kênh protein đặc hiệu và tiêu tốn năng lượng ATP.',
          'vận chuyển các chất ngược chiều gradient nồng độ.',
          'vận chuyển các chất xuôi chiều gradient nồng độ và không tiêu tốn ATP.',
          'chỉ vận chuyển các đại phân tử như protein và polysaccharide.',
        ],
        answer: 'C',
      },
      {
        stem: 'Chất nào sau đây khuếch tán trực tiếp qua lớp kép phospholipid của màng sinh chất?',
        options: [
          'Khí $\\text{O}_2$ và $\\text{CO}_2$.',
          'Ion $\\text{Na}^+$ và $\\text{K}^+$.',
          'Phân tử glucose.',
          'Các đại phân tử protein.',
        ],
        answer: 'A',
      },
      {
        stem: 'Khi đặt tế bào hồng cầu người vào dung dịch muối ưu trương (nồng độ chất tan cao hơn bên trong tế bào), hiện tượng gì sẽ xảy ra?',
        options: [
          'Nước đi vào tế bào làm hồng cầu trương phồng và vỡ ra.',
          'Hình dạng và kích thước tế bào hồng cầu không thay đổi.',
          'Tế bào hồng cầu thực hiện hiện tượng phản co nguyên sinh.',
          'Nước thẩm thấu ra ngoài làm tế bào hồng cầu bị teo lại (nhăn nheo).',
        ],
        answer: 'D',
      },
      {
        stem: 'Hình thức vận chuyển các ion qua màng sinh chất nhờ bơm $\\text{Na}^+/\\text{K}^+$ (ngược chiều gradient nồng độ và tiêu tốn ATP) thuộc kiểu vận chuyển nào?',
        options: ['Khuếch tán đơn giản.', 'Vận chuyển chủ động.', 'Khuếch tán tăng cường.', 'Xuất bào.'],
        answer: 'B',
      },
    ],
    tfTitle: 'PHẦN II. Câu trắc nghiệm đúng sai (2,0 điểm)',
    tfNote: 'Thí sinh trả lời từ câu 13 đến câu 14. Trong mỗi ý a), b), c), d) ở mỗi câu, thí sinh chọn đúng hoặc sai.',
    tfPointsEach: '1,0',
    tf: [
      {
        stem: 'Xét sự giống và khác nhau về cấu trúc và hoạt động sống giữa tế bào thực vật và tế bào động vật (đều thuộc tế bào nhân thực).',
        statements: [
          'Cả tế bào thực vật và tế bào động vật đều có nhân hoàn chỉnh có màng nhân bao bọc, ti thể và bộ máy Golgi.',
          'Tế bào thực vật không có ti thể vì đã có lục lạp tạo năng lượng cho mọi hoạt động sống.',
          'Tế bào thực vật có thành tế bào bằng cellulose và thường có không bào trung tâm lớn giúp duy trì sức trương.',
          'Khi đặt tế bào thực vật vào dung dịch nhược trương (như nước cất), tế bào hút nước trương lên nhưng không bị vỡ nhờ có thành tế bào vững chắc.',
        ],
        answer: 'ĐSĐĐ',
        explanation: 'b) Sai vì tế bào thực vật vẫn có ti thể để thực hiện hô hấp tế bào cung cấp ATP cho các hoạt động sống (đặc biệt vào ban đêm hoặc ở các mô không quang hợp).',
      },
      {
        stem: 'Xét các phương thức vận chuyển các chất qua màng sinh chất ở tế bào nhân thực.',
        statements: [
          'Nước di chuyển nhanh qua màng sinh chất nhờ các kênh protein chuyên biệt gọi là aquaporin.',
          'Bạch cầu tiêu diệt vi khuẩn bằng cách bao lấy vi khuẩn nhờ biến dạng màng sinh chất là hình thức thực bào (nhập bào), có tiêu tốn năng lượng ATP.',
          'Các ion tích điện như $\\text{Ca}^{2+}$, $\\text{Cl}^-$ dễ dàng khuếch tán trực tiếp qua lớp đuôi kị nước của phospholipid mà không cần protein vận chuyển.',
          'Khi đặt tế bào biểu bì hành tím vào dung dịch đường ưu trương, nước thẩm thấu từ ngoài vào trong không bào gây ra hiện tượng co nguyên sinh.',
        ],
        answer: 'ĐĐSS',
        explanation: 'c) Ion tích điện không đi qua lớp đuôi kị nước mà cần kênh hoặc bơm protein. d) Trong dung dịch ưu trương, nước đi từ trong tế bào ra ngoài gây co nguyên sinh.',
      },
    ],
    shortTitle: 'PHẦN III. Câu trắc nghiệm trả lời ngắn (2,0 điểm)',
    shortNote: 'Thí sinh trả lời từ câu 15 đến câu 18.',
    shortPointsEach: '0,5',
    short: [
      {
        stem: 'Một tế bào hình lập phương có cạnh $a = 2\\ \\mu\\text{m}$. Tính tỉ lệ diện tích bề mặt trên thể tích ($S/V$, theo đơn vị $\\mu\\text{m}^{-1}$) của tế bào đó.',
        answer: '3',
        explanation: '$S = 6a^2 = 24\\ \\mu\\text{m}^2$, $V = a^3 = 8\\ \\mu\\text{m}^3 \\Rightarrow S/V = 24/8 = 3\\ \\mu\\text{m}^{-1}$',
      },
      {
        stem: 'Trong các bào quan sau của tế bào thực vật: (1) ti thể, (2) lục lạp, (3) lưới nội chất, (4) bộ máy Golgi, (5) ribosome, (6) không bào. Có bao nhiêu bào quan có cấu trúc màng kép (hai lớp màng)?',
        answer: '2',
        explanation: 'Gồm $2$ bào quan màng kép là ti thể và lục lạp',
      },
      {
        stem: 'Một bơm $\\text{Na}^+/\\text{K}^+$ trên màng tế bào thần kinh tiêu thụ $1$ phân tử ATP để bơm $3$ ion $\\text{Na}^+$ ra ngoài và $2$ ion $\\text{K}^+$ vào trong tế bào. Để bơm $150$ ion $\\text{Na}^+$ ra ngoài tế bào, bơm này cần tiêu thụ tối thiểu bao nhiêu phân tử ATP?',
        answer: '50',
        explanation: '$150 / 3 = 50$ phân tử ATP',
      },
      {
        stem: 'Một tế bào vi khuẩn <i>E. coli</i> trong điều kiện nuôi cấy tối ưu cứ sau $20$ phút lại phân chia một lần (nhân đôi). Từ $1$ tế bào ban đầu, sau $2$ giờ ($120$ phút) tạo ra bao nhiêu tế bào vi khuẩn?',
        answer: '64',
        explanation: 'Số lần phân chia $k = 120/20 = 6 \\Rightarrow 2^6 = 64$ tế bào',
      },
    ],
    essayTitle: 'PHẦN IV. Tự luận (3,0 điểm)',
    essayNote: 'Thí sinh trình bày lời giải chi tiết từ câu 19 đến câu 21.',
    essay: [
      {
        stem: 'So sánh cấu trúc tế bào nhân sơ và tế bào nhân thực dựa trên $4$ tiêu chí: kích thước, nhân tế bào, hệ thống bào quan có màng bao bọc và loại ribosome.',
        answer: 'Nhân sơ nhỏ (1–5 μm), chưa có màng nhân, không có bào quan có màng, ribosome 70S; nhân thực lớn hơn (10–100 μm), có màng nhân kép, có bào quan có màng, ribosome 80S',
        points: '1,0',
        steps: [
          {
            text: 'Kích thước: nhân sơ nhỏ ($1 - 5\\ \\mu\\text{m}$), nhân thực lớn hơn nhiều ($10 - 100\\ \\mu\\text{m}$)',
            points: '0,25',
          },
          {
            text: 'Nhân tế bào: nhân sơ chưa có màng nhân (vùng nhân chứa DNA vòng trần), nhân thực có nhân hoàn chỉnh với màng nhân kép',
            points: '0,25',
          },
          {
            text: 'Bào quan có màng: nhân sơ không có bào quan có màng, nhân thực có đầy đủ (ti thể, lưới nội chất, bộ máy Golgi, lysosome...)',
            points: '0,25',
          },
          {
            text: 'Ribosome: nhân sơ có ribosome nhỏ loại $70\\text{S}$, nhân thực có ribosome lớn loại $80\\text{S}$ trong tế bào chất',
            points: '0,25',
          },
        ],
      },
      {
        stem: 'Giải thích cơ sở khoa học của hai hiện tượng sau:<br/>a) Vì sao khi ngâm rau sống trong nước muối quá mặn một thời gian thì rau bị héo (mềm nhũn)?<br/>b) Vì sao tế bào cơ tim người lại có số lượng ti thể nhiều hơn rất nhiều so với tế bào biểu bì da?',
        answer: 'a) Môi trường ưu trương làm nước thẩm thấu ra ngoài gây co nguyên sinh. b) Cơ tim co bóp liên tục cần rất nhiều ATP do ti thể tổng hợp',
        points: '1,0',
        steps: [
          {
            text: 'Nước muối mặn là môi trường ưu trương so với dịch tế bào rau nên nước thẩm thấu từ trong tế bào ra ngoài gây co nguyên sinh, tế bào mất sức trương làm rau héo',
            points: '0,5',
          },
          {
            text: 'Tế bào cơ tim co bóp liên tục suốt đời nên nhu cầu năng lượng ATP rất lớn, mà ti thể là bào quan hô hấp tế bào tạo ATP nên tập trung mật độ rất cao',
            points: '0,5',
          },
        ],
      },
      {
        stem: 'Phân biệt vận chuyển thụ động và vận chuyển chủ động các chất qua màng sinh chất về: chiều vận chuyển so với gradient nồng độ, nhu cầu năng lượng ATP, vai trò của protein màng và nêu mỗi hình thức một ví dụ minh hoạ.',
        answer: 'Thụ động: xuôi chiều, không tốn ATP; Chủ động: ngược chiều, tốn ATP và bắt buộc cần protein bơm đặc hiệu',
        points: '1,0',
        steps: [
          {
            text: 'Chiều vận chuyển: thụ động xuôi chiều gradient nồng độ (cao $\\to$ thấp); chủ động ngược chiều gradient nồng độ (thấp $\\to$ cao)',
            points: '0,25',
          },
          {
            text: 'Nhu cầu năng lượng: thụ động không tiêu tốn ATP; chủ động cần tiêu tốn năng lượng ATP',
            points: '0,25',
          },
          {
            text: 'Protein màng: thụ động có thể trực tiếp qua lớp phospholipid hoặc qua kênh protein; chủ động bắt buộc cần protein vận chuyển đặc hiệu (bơm)',
            points: '0,25',
          },
          {
            text: 'Ví dụ đúng: thụ động (khuếch tán $\\text{O}_2, \\text{CO}_2$ ở phế nang, nước qua aquaporin); chủ động (bơm $\\text{Na}^+/\\text{K}^+$, tái hấp thu glucose ở ống thận)',
            points: '0,25',
          },
        ],
      },
    ],
  }),

  // =========================================================================
  // 7. KHOA HỌC TỰ NHIÊN 8 — CHUẨN CÔNG VĂN 7991/BGDĐT (21 câu · 10,0 điểm)
  // =========================================================================
  buildCommunityExam({
    slug: 'de-kiem-tra-khtn-8-phan-ung-hoa-hoc-va-khoi-luong-rieng-a1111111-1111-4111-8111-111111111108',
    title: 'Đề ôn tập giữa kì I Khoa học tự nhiên 8 — Phản ứng hoá học & Áp suất',
    subject: 'khtn',
    grade: 8,
    author: 'Thầy Bảo Long',
    copies: 58,
    durationMinutes: 60,
    examStandard: 'Chuẩn Công văn 7991/BGDĐT',
    departmentLine: 'BỘ ĐỀ ÔN TẬP THAM KHẢO',
    schoolLine: 'BIÊN SOẠN: THẦY BẢO LONG',
    examHeading: 'ĐỀ ÔN TẬP THAM KHẢO GIỮA HỌC KÌ I',
    subjectGradeLine: 'Môn: Khoa học tự nhiên – Lớp 8',
    code: '801',
    numbering: 'continuous',
    mcTitle: 'PHẦN I. Câu trắc nghiệm nhiều phương án lựa chọn (3,0 điểm)',
    mcNote: 'Thí sinh trả lời từ câu 1 đến câu 12. Mỗi câu hỏi thí sinh chỉ chọn một phương án. Cho khối lượng nguyên tử: $\\text{H}=1$; $\\text{C}=12$; $\\text{O}=16$; $\\text{Al}=27$; $\\text{S}=32$; $\\text{Cl}=35,5$; $\\text{Ca}=40$; $\\text{Zn}=65$.',
    mcPointsEach: '0,25',
    mc: [
      {
        stem: 'Quá trình nào sau đây là biến đổi hoá học?',
        options: [
          'Nước đá tan chảy thành nước lỏng ở nhiệt độ phòng.',
          'Đinh sắt để lâu ngoài không khí ẩm bị gỉ tạo lớp bột màu nâu đỏ.',
          'Hoà tan muối ăn vào nước thu được nước muối.',
          'Uốn thẳng một đoạn dây đồng bị cong.',
        ],
        answer: 'B',
      },
      {
        stem: 'Đốt cháy hoàn toàn $4,8\\text{ g}$ magnesium ($\\text{Mg}$) trong không khí thu được $8,0\\text{ g}$ magnesium oxide ($\\text{MgO}$). Theo định luật bảo toàn khối lượng, khối lượng khí oxygen đã tham gia phản ứng là',
        options: ['$12,8\\text{ g}$.', '$1,6\\text{ g}$.', '$3,2\\text{ g}$.', '$4,0\\text{ g}$.'],
        answer: 'C',
      },
      {
        stem: 'Ở điều kiện chuẩn ($25^\\circ\\text{C}$, $1\\text{ bar}$), thể tích của $0,5\\text{ mol}$ khí carbon dioxide ($\\text{CO}_2$) là',
        options: ['$12,395\\text{ lít}$.', '$24,79\\text{ lít}$.', '$11,2\\text{ lít}$.', '$49,58\\text{ lít}$.'],
        answer: 'A',
      },
      {
        stem: 'Dung dịch chất nào sau đây làm giấy quỳ tím chuyển sang màu đỏ?',
        options: ['$\\text{NaOH}$.', '$\\text{Ca(OH)}_2$.', '$\\text{NaCl}$.', '$\\text{H}_2\\text{SO}_4$.'],
        answer: 'D',
      },
      {
        stem: 'Công thức tính khối lượng riêng $D$ của một chất có khối lượng $m$ và thể tích $V$ là',
        options: ['$D = m \\cdot V$.', '$D = \\dfrac{V}{m}$.', '$D = \\dfrac{m}{V}$.', '$D = \\dfrac{10m}{V}$.'],
        answer: 'C',
      },
      {
        stem: 'Để giảm áp suất của một vật nặng tác dụng lên mặt sàn nằm ngang, biện pháp nào sau đây là hiệu quả nhất?',
        options: [
          'Tăng diện tích mặt bị ép và giảm độ lớn áp lực.',
          'Giảm diện tích mặt bị ép và giữ nguyên áp lực.',
          'Tăng áp lực và giảm diện tích mặt bị ép.',
          'Giữ nguyên diện tích mặt bị ép và tăng áp lực.',
        ],
        answer: 'A',
      },
      {
        stem: 'Áp suất tại một điểm trong lòng chất lỏng đứng yên phụ thuộc vào',
        options: [
          'hình dạng của bình chứa chất lỏng.',
          'khối lượng tổng cộng của chất lỏng trong bình.',
          'diện tích đáy bình chứa chất lỏng.',
          'bản chất của chất lỏng và độ sâu tính từ mặt thoáng đến điểm đang xét.',
        ],
        answer: 'D',
      },
      {
        stem: 'Tay nắm của cánh cửa thường được lắp ở mép cửa xa bản lề nhất nhằm mục đích',
        options: [
          'giảm trọng lượng của cánh cửa.',
          'tăng cánh tay đòn của lực để dễ làm quay cánh cửa với lực nhỏ hơn.',
          'tăng lực ma sát tại bản lề cửa.',
          'làm giảm moment lực khi đẩy cửa.',
        ],
        answer: 'B',
      },
      {
        stem: 'Thành phần hoá học giúp xương người có tính cứng chắc (chịu lực nén tốt) chủ yếu là',
        options: [
          'nước và đường glucose.',
          'chất béo (lipid).',
          'chất hữu cơ (cốt giao).',
          'chất khoáng (chủ yếu là muối calcium).',
        ],
        answer: 'D',
      },
      {
        stem: 'Enzyme amylase trong nước bọt ở khoang miệng có tác dụng biến đổi một phần chất nào sau đây?',
        options: [
          'Protein thành amino acid.',
          'Tinh bột thành đường maltose.',
          'Lipid thành acid béo và glycerol.',
          'Cellulose thành glucose.',
        ],
        answer: 'B',
      },
      {
        stem: 'Cơ quan nào trong ống tiêu hoá của người đóng vai trò chủ yếu trong việc hấp thụ các chất dinh dưỡng vào máu và mạch bạch huyết?',
        options: ['Ruột non.', 'Thực quản.', 'Dạ dày.', 'Ruột già.'],
        answer: 'A',
      },
      {
        stem: 'Khi sơ cứu người bị nghi gãy xương cẳng tay, thao tác nào sau đây là đúng?',
        options: [
          'Kéo mạnh và tự nắn lại chỗ xương bị lệch trước khi băng bó.',
          'Để nạn nhân tự cử động cánh tay kiểm tra mức độ đau.',
          'Đặt nẹp cố định cẳng tay có lót gạc mềm, băng cố định chắc chắn và đưa đến cơ sở y tế.',
          'Xoa bóp mạnh bằng dầu nóng trực tiếp lên vùng sưng tấy.',
        ],
        answer: 'C',
      },
    ],
    tfTitle: 'PHẦN II. Câu trắc nghiệm đúng sai (2,0 điểm)',
    tfNote: 'Thí sinh trả lời từ câu 13 đến câu 14. Trong mỗi ý a), b), c), d) ở mỗi câu, thí sinh chọn đúng hoặc sai.',
    tfPointsEach: '1,0',
    tf: [
      {
        stem: 'Cho $6,5\\text{ g}$ kẽm ($\\text{Zn}$) phản ứng hoàn toàn với $200\\text{ g}$ dung dịch $\\text{HCl}$ vừa đủ theo phương trình hoá học: $\\text{Zn} + 2\\text{HCl} \\to \\text{ZnCl}_2 + \\text{H}_2\\uparrow$.',
        statements: [
          'Số mol kẽm tham gia phản ứng là $0,1\\text{ mol}$.',
          'Thể tích khí $\\text{H}_2$ thu được ở điều kiện chuẩn ($25^\\circ\\text{C}$, $1\\text{ bar}$) là $2,479\\text{ lít}$.',
          'Nồng độ phần trăm của dung dịch $\\text{HCl}$ đã dùng bằng $7,3\\%$.',
          'Khối lượng dung dịch thu được sau phản ứng là $206,3\\text{ g}$.',
        ],
        answer: 'ĐĐSĐ',
        explanation: 'a) $n_\\text{Zn} = 6,5/65 = 0,1\\text{ mol}$. b) $V_{\\text{H}_2} = 0,1 \\times 24,79 = 2,479\\text{ lít}$. c) $m_\\text{HCl} = 0,2 \\times 36,5 = 7,3\\text{ g} \\Rightarrow C\\% = (7,3/200)\\times 100\\% = 3,65\\%$. d) $m_\\text{dd sau} = 6,5 + 200 - 0,2 = 206,3\\text{ g}$.',
      },
      {
        stem: 'Một học sinh có khối lượng $45\\text{ kg}$ đứng thẳng bằng cả hai bàn chân trên mặt sàn nằm ngang. Biết diện tích tiếp xúc của mỗi bàn chân với sàn là $150\\text{ cm}^2$, lấy $P = 10m$.',
        statements: [
          'Áp lực học sinh tác dụng lên mặt sàn có độ lớn bằng $450\\text{ N}$.',
          'Áp suất học sinh tác dụng lên mặt sàn khi đứng bằng cả hai chân là $30\\,000\\text{ Pa}$.',
          'Nếu học sinh co một chân lên và chỉ đứng bằng một chân thì áp suất tác dụng lên sàn tăng gấp đôi.',
          'Để phòng chống cong vẹo cột sống, học sinh nên đeo ba lô lệch về một bên vai để giảm áp lực lên cả hai vai.',
        ],
        answer: 'ĐSĐS',
        explanation: 'a) $F = P = 10 \\times 45 = 450\\text{ N}$. b) Tổng diện tích hai chân $S = 300\\text{ cm}^2 = 0,03\\text{ m}^2 \\Rightarrow p = 450/0,03 = 15\\,000\\text{ Pa}$. c) Diện tích giảm một nửa nên áp suất tăng gấp đôi. d) Phải đeo đều hai vai để tránh cong vẹo cột sống.',
      },
    ],
    shortTitle: 'PHẦN III. Câu trắc nghiệm trả lời ngắn (2,0 điểm)',
    shortNote: 'Thí sinh trả lời từ câu 15 đến câu 18.',
    shortPointsEach: '0,5',
    short: [
      {
        stem: 'Hoà tan $25\\text{ g}$ muối ăn ($\\text{NaCl}$) vào $100\\text{ g}$ nước thu được dung dịch nước muối có nồng độ phần trăm ($C\\%$) bằng bao nhiêu phần trăm?',
        answer: '20',
        explanation: '$m_\\text{dd} = 25 + 100 = 125\\text{ g} \\Rightarrow C\\% = \\dfrac{25}{125} \\times 100\\% = 20\\%$',
      },
      {
        stem: 'Khối lượng mol của hợp chất calcium carbonate ($\\text{CaCO}_3$) bằng bao nhiêu $\\text{g/mol}$?',
        answer: '100',
        explanation: '$M_{\\text{CaCO}_3} = 40 + 12 + 3 \\times 16 = 100\\text{ g/mol}$',
      },
      {
        stem: 'Một khối nhôm đặc có thể tích $2\\text{ dm}^3$ ($0,002\\text{ m}^3$) và khối lượng $5,4\\text{ kg}$. Khối lượng riêng của nhôm bằng bao nhiêu $\\text{kg/m}^3$?',
        answer: '2700',
        explanation: '$D = \\dfrac{m}{V} = \\dfrac{5,4}{0,002} = 2700\\text{ kg/m}^3$',
      },
      {
        stem: 'Một khối sắt đặc có thể tích $500\\text{ cm}^3$ ($5 \\times 10^{-4}\\text{ m}^3$) được nhúng chìm hoàn toàn trong nước có trọng lượng riêng $d = 10\\,000\\text{ N/m}^3$. Độ lớn lực đẩy Archimedes tác dụng lên khối sắt bằng bao nhiêu Newton ($\\text{N}$)?',
        answer: '5',
        explanation: '$F_A = d \\cdot V = 10\\,000 \\times 5 \\times 10^{-4} = 5\\text{ N}$',
      },
    ],
    essayTitle: 'PHẦN IV. Tự luận (3,0 điểm)',
    essayNote: 'Thí sinh trình bày lời giải chi tiết từ câu 19 đến câu 21.',
    essay: [
      {
        stem: 'Cho $5,4\\text{ g}$ nhôm ($\\text{Al}$) tác dụng hoàn toàn với dung dịch $\\text{H}_2\\text{SO}_4$ loãng dư thu được muối $\\text{Al}_2(\\text{SO}_4)_3$ và khí $\\text{H}_2$.<br/>a) Lập phương trình hoá học của phản ứng.<br/>b) Tính thể tích khí $\\text{H}_2$ thu được ở điều kiện chuẩn ($25^\\circ\\text{C}$, $1\\text{ bar}$) và khối lượng muối $\\text{Al}_2(\\text{SO}_4)_3$ tạo thành.',
        answer: 'a) 2Al + 3H₂SO₄ → Al₂(SO₄)₃ + 3H₂↑. b) V = 7,437 lít; m = 34,2 g',
        points: '1,0',
        steps: [
          {
            text: 'Lập đúng phương trình: $2\\text{Al} + 3\\text{H}_2\\text{SO}_4 \\to \\text{Al}_2(\\text{SO}_4)_3 + 3\\text{H}_2\\uparrow$',
            points: '0,25',
          },
          {
            text: 'Tính $n_\\text{Al} = \\dfrac{5,4}{27} = 0,2\\text{ mol}$',
            points: '0,25',
          },
          {
            text: 'Tính $n_{\\text{H}_2} = 0,3\\text{ mol} \\Rightarrow V_{\\text{H}_2} = 0,3 \\times 24,79 = 7,437\\text{ lít}$',
            points: '0,25',
          },
          {
            text: 'Tính $n_{\\text{Al}_2(\\text{SO}_4)_3} = 0,1\\text{ mol} \\Rightarrow m = 0,1 \\times 342 = 34,2\\text{ g}$',
            points: '0,25',
          },
        ],
      },
      {
        stem: 'Một bể bơi có chiều sâu $h = 2,5\\text{ m}$ chứa đầy nước (trọng lượng riêng của nước là $d = 10\\,000\\text{ N/m}^3$).<br/>a) Tính áp suất của nước tác dụng lên đáy bể bơi.<br/>b) Tính áp suất của nước tác dụng lên một điểm cách đáy bể $0,7\\text{ m}$.',
        answer: 'a) p₁ = 25 000 Pa. b) p₂ = 18 000 Pa',
        points: '1,0',
        steps: [
          {
            text: 'Áp suất tại đáy bể: $p_1 = d \\cdot h = 10\\,000 \\times 2,5 = 25\\,000\\text{ Pa}$',
            points: '0,5',
          },
          {
            text: 'Độ sâu của điểm cần xét so với mặt thoáng: $h_2 = 2,5 - 0,7 = 1,8\\text{ m}$',
            points: '0,25',
          },
          {
            text: 'Áp suất tại điểm đó: $p_2 = 10\\,000 \\times 1,8 = 18\\,000\\text{ Pa}$',
            points: '0,25',
          },
        ],
      },
      {
        stem: 'a) Kể tên ít nhất $4$ cơ quan chính thuộc ống tiêu hoá của người theo đúng thứ tự thức ăn đi qua từ miệng đến hậu môn.<br/>b) Đề xuất $2$ biện pháp cụ thể giúp bảo vệ hệ tiêu hoá và phòng tránh bệnh đau dạ dày ở lứa tuổi học sinh.',
        answer: 'a) Khoang miệng → thực quản → dạ dày → ruột non → ruột già → hậu môn. b) Ăn đúng giờ, nhai kĩ, vệ sinh thực phẩm, hạn chế đồ cay chua',
        points: '1,0',
        steps: [
          {
            text: 'Nêu đúng thứ tự tối thiểu $4$ cơ quan chính: khoang miệng $\\to$ thực quản $\\to$ dạ dày $\\to$ ruột non $\\to$ ruột già $\\to$ hậu môn',
            points: '0,5',
          },
          {
            text: 'Đề xuất được $2$ biện pháp khoa học hợp lí: ăn đúng giờ, không bỏ bữa sáng, ăn chậm nhai kĩ; hạn chế đồ ăn quá cay, chua, nước ngọt có gas; đảm bảo vệ sinh an toàn thực phẩm và tránh căng thẳng',
            points: '0,5',
          },
        ],
      },
    ],
  }),

  // =========================================================================
  // 8. KHOA HỌC TỰ NHIÊN 6 — CHUẨN CÔNG VĂN 7991/BGDĐT (21 câu · 10,0 điểm)
  // =========================================================================
  buildCommunityExam({
    slug: 'de-kiem-tra-khtn-6-do-luong-chat-va-te-bao-a1111111-1111-4111-8111-111111111125',
    title: 'Đề ôn tập giữa kì I Khoa học tự nhiên 6 — Đo lường, Chất & Tế bào',
    subject: 'khtn',
    grade: 6,
    author: 'Cô Minh Châu',
    copies: 49,
    durationMinutes: 60,
    examStandard: 'Chuẩn Công văn 7991/BGDĐT',
    departmentLine: 'BỘ ĐỀ ÔN TẬP THAM KHẢO',
    schoolLine: 'BIÊN SOẠN: CÔ MINH CHÂU',
    examHeading: 'ĐỀ ÔN TẬP THAM KHẢO GIỮA HỌC KÌ I',
    subjectGradeLine: 'Môn: Khoa học tự nhiên – Lớp 6',
    code: '601',
    numbering: 'continuous',
    mcTitle: 'PHẦN I. Câu trắc nghiệm nhiều phương án lựa chọn (3,0 điểm)',
    mcNote: 'Thí sinh trả lời từ câu 1 đến câu 12. Mỗi câu hỏi thí sinh chỉ chọn một phương án.',
    mcPointsEach: '0,25',
    mc: [
      {
        stem: 'Trong hệ đơn vị đo lường hợp pháp của nước ta, đơn vị cơ bản dùng để đo khối lượng là',
        options: ['mét ($\\text{m}$).', 'lít ($\\text{L}$).', 'giây ($\\text{s}$).', 'kilôgam ($\\text{kg}$).'],
        answer: 'D',
      },
      {
        stem: 'Trên một thước kẻ có chiều dài $30\\text{ cm}$, khoảng cách giữa hai vạch chia liên tiếp là $1\\text{ mm}$. Giới hạn đo (GHĐ) và độ chia nhỏ nhất (ĐCNN) của thước là',
        options: [
          'GHĐ $30\\text{ cm}$, ĐCNN $1\\text{ mm}$.',
          'GHĐ $30\\text{ mm}$, ĐCNN $1\\text{ cm}$.',
          'GHĐ $1\\text{ mm}$, ĐCNN $30\\text{ cm}$.',
          'GHĐ $30\\text{ cm}$, ĐCNN $1\\text{ cm}$.',
        ],
        answer: 'A',
      },
      {
        stem: 'Dụng cụ nào sau đây phù hợp nhất để đo thân nhiệt của một người đang bị sốt?',
        options: [
          'Nhiệt kế phòng thí nghiệm có giới hạn đo từ $-10^\\circ\\text{C}$ đến $110^\\circ\\text{C}$.',
          'Đồng hồ bấm giây.',
          'Nhiệt kế y tế (thuỷ ngân hoặc hồng ngoại).',
          'Cân đồng hồ.',
        ],
        answer: 'C',
      },
      {
        stem: 'Để đo thời gian một học sinh chạy hết đường chạy $100\\text{ m}$ trong giờ Giáo dục thể chất, dụng cụ phù hợp nhất là',
        options: ['đồng hồ treo tường.', 'đồng hồ bấm giây.', 'đồng hồ cát.', 'lịch để bàn.'],
        answer: 'B',
      },
      {
        stem: 'Đặc điểm nào sau đây là của chất ở thể rắn?',
        options: [
          'Có hình dạng và thể tích xác định, rất khó bị nén.',
          'Có thể tích xác định nhưng không có hình dạng xác định.',
          'Không có hình dạng và thể tích xác định, rất dễ bị nén.',
          'Chảy tràn khắp bề mặt vật chứa và lan toả khắp không gian.',
        ],
        answer: 'A',
      },
      {
        stem: 'Vào sáng sớm mùa đông, hơi nước trong không khí gặp lạnh tạo thành các giọt sương đọng trên lá cây. Đây là hiện tượng',
        options: ['nóng chảy.', 'đông đặc.', 'bay hơi.', 'ngưng tụ.'],
        answer: 'D',
      },
      {
        stem: 'Trong không khí khô và sạch, khí oxygen chiếm khoảng bao nhiêu phần trăm về thể tích?',
        options: ['$78\\%$.', '$21\\%$.', '$1\\%$.', '$50\\%$.'],
        answer: 'B',
      },
      {
        stem: 'Tính chất nào sau đây <b>không</b> phải của khí oxygen ở điều kiện thường?',
        options: [
          'Chất khí không màu, không mùi, không vị.',
          'Ít tan trong nước và nặng hơn không khí.',
          'Tan rất nhiều trong nước và làm đục nước vôi trong.',
          'Cần thiết cho sự hô hấp của sinh vật và duy trì sự cháy.',
        ],
        answer: 'C',
      },
      {
        stem: 'Đơn vị cơ bản cấu tạo nên mọi cơ thể sinh vật là',
        options: ['mô.', 'tế bào.', 'cơ quan.', 'hệ cơ quan.'],
        answer: 'B',
      },
      {
        stem: 'Ba thành phần cơ bản cấu tạo nên hầu hết mọi tế bào là',
        options: [
          'thành tế bào, lục lạp và không bào.',
          'màng tế bào, thành tế bào và lục lạp.',
          'tế bào chất, lục lạp và nhân.',
          'màng tế bào, tế bào chất và nhân (hoặc vùng nhân).',
        ],
        answer: 'D',
      },
      {
        stem: 'Thành phần nào sau đây có ở tế bào lá cây xanh nhưng <b>không</b> có ở tế bào niêm mạc miệng người?',
        options: ['Màng tế bào.', 'Tế bào chất.', 'Lục lạp và thành tế bào.', 'Nhân tế bào.'],
        answer: 'C',
      },
      {
        stem: 'Sinh vật nào sau đây là sinh vật đơn bào?',
        options: ['Trùng roi xanh.', 'Cây hoa hồng.', 'Con châu chấu.', 'Nấm rơm.'],
        answer: 'A',
      },
    ],
    tfTitle: 'PHẦN II. Câu trắc nghiệm đúng sai (2,0 điểm)',
    tfNote: 'Thí sinh trả lời từ câu 13 đến câu 14. Trong mỗi ý a), b), c), d) ở mỗi câu, thí sinh chọn đúng hoặc sai.',
    tfPointsEach: '1,0',
    tf: [
      {
        stem: 'Một nhóm học sinh làm thí nghiệm đun nóng một cốc nước tinh khiết từ $25^\\circ\\text{C}$ cho đến khi sôi ở áp suất chuẩn ($1\\text{ atm}$), dùng nhiệt kế đo nhiệt độ nước đều đặn mỗi $2$ phút một lần.',
        statements: [
          'Ở áp suất chuẩn, nước tinh khiết sôi ở $100^\\circ\\text{C}$ và đông đặc ở $0^\\circ\\text{C}$.',
          'Trong suốt thời gian nước đang sôi, nhiệt độ của nước tiếp tục tăng đều lên trên $100^\\circ\\text{C}$.',
          'Khi đọc số chỉ trên nhiệt kế, cần đặt mắt nhìn vuông góc với thân nhiệt kế tại vị trí ngang mức chất lỏng trong ống quản.',
          'Quá trình nước chuyển từ thể lỏng thành hơi nước khi đun sôi gọi là sự hoá hơi (sự sôi).',
        ],
        answer: 'ĐSĐĐ',
        explanation: 'b) Sai vì trong suốt thời gian đang sôi ở áp suất chuẩn, nhiệt độ của nước tinh khiết giữ không đổi ở $100^\\circ\\text{C}$.',
      },
      {
        stem: 'Xét các phát biểu về không khí, khí oxygen và tế bào trong tự nhiên.',
        statements: [
          'Không khí là một hỗn hợp khí gồm chủ yếu khí nitrogen và khí oxygen.',
          'Sự lớn lên và sinh sản (phân chia) của tế bào là cơ sở giúp cơ thể sinh vật lớn lên và phát triển.',
          'Khi sử dụng kính hiển vi quang học quan sát tế bào vảy hành, ta luôn chọn vật kính có độ phóng đại lớn nhất trước rồi hạ ống kính từ từ xuống khi mắt đang nhìn qua thị kính.',
          'Đốt rơm rạ bừa bãi ngoài đồng ruộng giúp làm tăng hàm lượng khí oxygen và làm sạch không khí.',
        ],
        answer: 'ĐĐSS',
        explanation: 'c) Phải chọn vật kính nhỏ nhất trước, hạ vật kính sát tiêu bản khi quan sát bên ngoài rồi mới nhìn qua thị kính và nâng lên từ từ. d) Đốt rơm rạ tiêu thụ oxygen và thải nhiều khói bụi gây ô nhiễm không khí.',
      },
    ],
    shortTitle: 'PHẦN III. Câu trắc nghiệm trả lời ngắn (2,0 điểm)',
    shortNote: 'Thí sinh trả lời từ câu 15 đến câu 18.',
    shortPointsEach: '0,5',
    short: [
      {
        stem: 'Đổi $2,5\\text{ kg}$ sang đơn vị gam ($\\text{g}$).',
        answer: '2500',
        explanation: '$2,5\\text{ kg} = 2,5 \\times 1000 = 2500\\text{ g}$',
      },
      {
        stem: 'Một tiết học kéo dài $45$ phút. Thời gian này tương ứng với bao nhiêu giây ($\\text{s}$)?',
        answer: '2700',
        explanation: '$45 \\times 60 = 2700\\text{ s}$',
      },
      {
        stem: 'Một phòng học kín có thể tích không khí là $200\\text{ m}^3$. Coi khí oxygen chiếm $21\\%$ thể tích không khí. Thể tích khí oxygen có trong phòng học bằng bao nhiêu $\\text{m}^3$?',
        answer: '42',
        explanation: '$V_{\\text{O}_2} = 200 \\times 21\\% = 42\\text{ m}^3$',
      },
      {
        stem: 'Một tế bào thực vật phân chia bình thường liên tiếp $4$ lần tạo ra bao nhiêu tế bào con?',
        answer: '16',
        explanation: '$2^4 = 16$ tế bào con',
      },
    ],
    essayTitle: 'PHẦN IV. Tự luận (3,0 điểm)',
    essayNote: 'Thí sinh trình bày lời giải chi tiết từ câu 19 đến câu 21.',
    essay: [
      {
        stem: 'Một học sinh dùng bình chia độ để đo thể tích của một hòn sỏi không thấm nước. Ban đầu mực nước trong bình chia độ ở vạch $60\\text{ mL}$. Khi thả chìm hoàn toàn hòn sỏi vào bình, mực nước dâng lên đến vạch $85\\text{ mL}$.<br/>a) Tính thể tích của hòn sỏi theo đơn vị $\\text{cm}^3$.<br/>b) Nêu $2$ lưu ý cần thực hiện để đo thể tích bằng bình chia độ được chính xác.',
        answer: 'a) V = 25 cm³. b) Đặt bình thẳng đứng, thả nhẹ không bắn nước, đặt mắt ngang mức phần lõm mặt thoáng',
        points: '1,0',
        steps: [
          {
            text: 'Tính thể tích hòn sỏi: $V = V_2 - V_1 = 85 - 60 = 25\\text{ mL} = 25\\text{ cm}^3$',
            points: '0,5',
          },
          {
            text: 'Nêu đúng $2$ lưu ý: đặt bình chia độ thẳng đứng trên mặt phẳng ngang; thả nhẹ vật không làm bắn nước; đặt mắt nhìn ngang với đáy phần lõm của mặt thoáng chất lỏng',
            points: '0,5',
          },
        ],
      },
      {
        stem: 'a) Giải thích vì sao trong bể nuôi cá cảnh, người ta thường lắp máy sục khí hoạt động liên tục?<br/>b) Nêu $2$ nguyên nhân gây ô nhiễm không khí ở khu đô thị và đề xuất $2$ biện pháp khắc phục.',
        answer: 'a) Oxygen ít tan trong nước, sục khí giúp tăng hoà tan oxygen cho cá hô hấp. b) Khí thải giao thông, công nghiệp; trồng cây xanh, dùng phương tiện xanh',
        points: '1,0',
        steps: [
          {
            text: 'Giải thích đúng: khí oxygen ít tan trong nước; máy sục khí khuấy đảo nước và tăng diện tích tiếp xúc giữa không khí với nước giúp hoà tan thêm oxygen cho cá hô hấp',
            points: '0,5',
          },
          {
            text: 'Nêu $2$ nguyên nhân đúng: khí thải từ phương tiện giao thông, khói bụi từ nhà máy/công trình xây dựng hoặc đốt rác thải',
            points: '0,25',
          },
          {
            text: 'Đề xuất $2$ biện pháp hợp lí: trồng nhiều cây xanh, sử dụng phương tiện giao thông công cộng hoặc xe điện, xử lí khí thải trước khi xả ra môi trường',
            points: '0,25',
          },
        ],
      },
      {
        stem: 'a) Nêu chức năng của $3$ thành phần cơ bản trong tế bào: màng tế bào, tế bào chất và nhân tế bào.<br/>b) Trình bày ý nghĩa của sự lớn lên và sinh sản của tế bào đối với cơ thể đa bào.',
        answer: 'Màng bảo vệ & trao đổi chất; tế bào chất diễn ra hoạt động sống; nhân điều khiển hoạt động sống; lớn lên & sinh sản giúp cơ thể sinh trưởng và thay thế tế bào già',
        points: '1,0',
        steps: [
          {
            text: 'Màng tế bào: bảo vệ tế bào và kiểm soát các chất đi vào, đi ra khỏi tế bào',
            points: '0,25',
          },
          {
            text: 'Tế bào chất: nơi diễn ra hầu hết các hoạt động sống của tế bào',
            points: '0,25',
          },
          {
            text: 'Nhân tế bào: chứa vật chất di truyền, điều khiển mọi hoạt động sống của tế bào',
            points: '0,25',
          },
          {
            text: 'Sự lớn lên và sinh sản của tế bào làm tăng kích thước và số lượng tế bào, giúp cơ thể đa bào lớn lên và thay thế các tế bào già hoặc bị tổn thương',
            points: '0,25',
          },
        ],
      },
    ],
  }),
];
