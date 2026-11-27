import { buildCommunityExam, type RawCommunityExam } from './builders';

export const TIEU_HOC_EXAMS: RawCommunityExam[] = [
  buildCommunityExam({
    slug: 'de-kiem-tra-tieng-viet-5-cuoi-hoc-ki-i-doc-hieu-va-tap-lam-van-a1111111-1111-4111-8111-111111111112',
    title: 'Đề ôn tập cuối kì I Tiếng Việt 5 — Đọc hiểu & Tập làm văn',
    subject: 'tieng-viet',
    grade: 5,
    author: 'Cô Ánh Tuyết',
    copies: 45,
    durationMinutes: 60,
    examStandard: 'Chuẩn Thông tư 27/BGDĐT',
    departmentLine: 'BỘ ĐỀ ÔN TẬP THAM KHẢO',
    schoolLine: 'BIÊN SOẠN: CÔ ÁNH TUYẾT',
    examHeading: 'ĐỀ ÔN TẬP THAM KHẢO CUỐI HỌC KÌ I',
    subjectGradeLine: 'Môn: Tiếng Việt – Lớp 5',
    code: '501',
    numbering: 'continuous',
    mcTitle: 'PHẦN I. ĐỌC HIỂU VÀ LUYỆN TỪ VÀ CÂU — TRẮC NGHIỆM (3,0 điểm)',
    mcNote:
      'Đọc kĩ bài văn sau rồi khoanh tròn vào chữ cái đặt trước câu trả lời đúng nhất (từ câu 1 đến câu 6, mỗi câu 0,5 điểm).',
    mcPointsEach: '0,5',
    mc: [
      {
        leadHtml: `<blockquote>
<p style="text-align:center"><b>MÙA THU TRÊN TRIỀN ĐÊ LÀNG EM</b></p>
<p>Mỗi độ tháng chín về, khi cơn mưa rào mùa hạ vừa dứt, triền đê làng tôi lại khoác lên mình tấm áo mới thật dịu dàng. Bầu trời mùa thu cao vút và trong veo như một tấm gương khổng lồ vừa được lau sạch. Những đám mây trắng xốp trôi lững lờ trên nền trời xanh thẳm. Từ phía đông, ông mặt trời chậm rãi vén màn sương mỏng, rải những tia nắng vàng mật xuống mặt đất còn đẫm hơi sương.</p>
<p>Dọc theo sườn đê, thảm cỏ xanh mướt trải dài tưởng như vô tận. Chị gió thu khe khẽ lướt qua, đánh thức từng bông cỏ may rung rinh trong nắng sớm và mang theo hương lúa chín thoang thoảng từ cánh đồng bên dưới. Xa xa, dòng sông quê hiền hoà uốn lượn, ôm ấp lấy bãi ngô non mơn mởn. Những chú chim sẻ ríu rít gọi nhau trên cành xoan đầu xóm, làm cho buổi sáng thêm rộn ràng, tươi vui.</p>
<p>Chiều chiều, chúng tôi thường rủ nhau ra triền đê thả diều và ngắm hoàng hôn. Tuy gió chiều hơi se lạnh nhưng đứa nào cũng vui sướng, tiếng cười giòn tan vang vọng cả một góc trời. Đối với tôi, triền đê mùa thu ấy không chỉ là nơi ghi dấu bao kỉ niệm tuổi thơ trong sáng mà còn là hình ảnh thân thương nhất của quê hương.</p>
<p style="text-align:right"><i>(Theo Minh Thảo)</i></p>
</blockquote>`,
        stem: 'Trong bài văn, khung cảnh bầu trời mùa thu trên triền đê được miêu tả như thế nào?',
        options: [
          'Đầy mây xám nặng trĩu và có những cơn mưa rào bất chợt.',
          'Cao vút, trong veo như một tấm gương khổng lồ với những đám mây trắng xốp.',
          'Rực đỏ ánh nắng chói chang cùng tiếng ve kêu râm ran.',
          'Phủ kín sương mù dày đặc suốt từ sáng sớm đến chiều tối.',
        ],
        answer: 'B',
        explanation: 'Đoạn 1 miêu tả bầu trời mùa thu cao vút, trong veo như tấm gương khổng lồ, mây trắng xốp trôi lững lờ.',
      },
      {
        stem: 'Buổi chiều trên triền đê, các bạn nhỏ thường làm gì và cảm thấy ra sao?',
        options: [
          'Ra bãi ngô giúp gia đình thu hoạch và ngắm đàn cò trắng bay về tổ.',
          'Ngồi dưới gốc xoan đọc sách và lắng nghe tiếng chim sẻ ríu rít.',
          'Rủ nhau ra triền đê thả diều, ngắm hoàng hôn và vui sướng cười nói giòn tan.',
          'Chạy dọc bờ sông nhặt những bông cỏ may và hứng những giọt sương sớm.',
        ],
        answer: 'C',
        explanation: 'Đoạn 3 nêu rõ: chiều chiều các bạn rủ nhau ra triền đê thả diều, ngắm hoàng hôn và rất vui sướng.',
      },
      {
        stem: 'Từ ngữ nào dưới đây đồng nghĩa với từ <i>"thoang thoảng"</i> trong câu <i>"...mang theo hương lúa chín thoang thoảng từ cánh đồng bên dưới"</i>?',
        options: [
          'Nhè nhẹ, dịu nhẹ.',
          'Nồng nặc, gay gắt.',
          'Chói chang, rực rỡ.',
          'Vang vọng, rộn ràng.',
        ],
        answer: 'A',
        explanation: '"Thoang thoảng" chỉ mùi hương nhẹ nhàng, bay qua dịu nhẹ.',
      },
      {
        stem: 'Trong câu <i>"Chiều chiều, chúng tôi thường rủ nhau ra triền đê thả diều và ngắm hoàng hôn."</i>, từ nào là đại từ xưng hô?',
        options: ['Chiều chiều.', 'Triền đê.', 'Thả diều.', 'Chúng tôi.'],
        answer: 'D',
        explanation: '"Chúng tôi" là đại từ xưng hô ở ngôi thứ nhất số nhiều.',
      },
      {
        stem: 'Cặp kết từ <i>"Tuy ... nhưng ..."</i> trong câu <i>"Tuy gió chiều hơi se lạnh nhưng đứa nào cũng vui sướng..."</i> biểu thị mối quan hệ nào?',
        options: [
          'Quan hệ nguyên nhân – kết quả.',
          'Quan hệ điều kiện – kết quả.',
          'Quan hệ tương phản.',
          'Quan hệ tăng tiến.',
        ],
        answer: 'C',
        explanation: 'Cặp kết từ "tuy ... nhưng ..." nối hai vế câu có quan hệ tương phản.',
      },
      {
        stem: 'Câu văn <i>"Chị gió thu khe khẽ lướt qua, đánh thức từng bông cỏ may rung rinh trong nắng sớm."</i> sử dụng biện pháp nghệ thuật nào?',
        options: ['So sánh.', 'Nhân hoá.', 'Điệp từ.', 'Liệt kê.'],
        answer: 'B',
        explanation: 'Gọi gió thu bằng từ gọi người ("Chị") và tả bằng hoạt động của con người ("đánh thức") là biện pháp nhân hoá.',
      },
    ],
    essayTitle: 'PHẦN II. TỰ LUẬN — LUYỆN TỪ VÀ CÂU & TẬP LÀM VĂN (7,0 điểm)',
    essayNote: 'Học sinh trình bày câu trả lời sạch sẽ, rõ ràng từ câu 7 đến câu 11.',
    essay: [
      {
        stem: 'Tìm cặp kết từ trong câu văn cuối cùng của bài đọc: <i>"Đối với tôi, triền đê mùa thu ấy không chỉ là nơi ghi dấu bao kỉ niệm tuổi thơ trong sáng mà còn là hình ảnh thân thương nhất của quê hương."</i> và cho biết cặp kết từ đó biểu thị mối quan hệ gì.',
        answer: 'Cặp kết từ "không chỉ ... mà còn ...", biểu thị quan hệ tăng tiến.',
        points: '0,5',
        steps: [
          { text: 'Tìm đúng cặp kết từ "không chỉ ... mà còn ..."', points: '0,25' },
          { text: 'Nêu đúng mối quan hệ tăng tiến', points: '0,25' },
        ],
      },
      {
        stem: 'Hãy ghép hai câu đơn sau thành một câu ghép có sử dụng cặp kết từ biểu thị quan hệ nguyên nhân – kết quả: <i>"Trời vào thu mát mẻ."</i> và <i>"Chúng em thích ra triền đê thả diều."</i>',
        answer: 'Vì trời vào thu mát mẻ nên chúng em thích ra triền đê thả diều.',
        points: '0,5',
        steps: [
          {
            text: 'Sử dụng đúng cặp kết từ biểu thị quan hệ nguyên nhân – kết quả (ví dụ: vì ... nên ..., do ... nên ...)',
            points: '0,25',
          },
          {
            text: 'Câu ghép đủ hai vế rõ nghĩa, diễn đạt tự nhiên, viết hoa đầu câu và có dấu chấm cuối câu',
            points: '0,25',
          },
        ],
      },
      {
        stem: 'Đặt 1 câu văn tả cảnh thiên nhiên (hàng cây, dòng sông, đám mây hoặc bông hoa...) có sử dụng biện pháp nhân hoá và gạch chân dưới từ ngữ thể hiện biện pháp nhân hoá đó.',
        answer: 'Ví dụ: Hàng phượng vĩ già dang rộng cánh tay xanh mát che nắng cho chúng em vui chơi.',
        points: '1,0',
        steps: [
          { text: 'Đặt đúng câu văn tả cảnh thiên nhiên có hình ảnh nhân hoá sinh động, đúng ngữ pháp', points: '0,5' },
          { text: 'Gạch chân (hoặc chỉ rõ) đúng từ ngữ thể hiện biện pháp nhân hoá; viết đúng chính tả, dấu câu', points: '0,5' },
        ],
      },
      {
        stem: 'Qua bài đọc <i>"Mùa thu trên triền đê làng em"</i>, em cảm nhận được tình cảm gì của tác giả đối với quê hương? Em có thể làm 1–2 việc cụ thể nào để góp phần giữ gìn vẻ đẹp quê hương mình?',
        answer:
          'Tác giả yêu mến, tự hào và gắn bó sâu sắc với quê hương; học sinh giữ vệ sinh môi trường, trồng và chăm sóc cây xanh.',
        points: '1,0',
        steps: [
          {
            text: 'Nêu đúng tình cảm của tác giả: yêu mến, gắn bó sâu sắc, trân trọng và tự hào về vẻ đẹp bình dị của quê hương',
            points: '0,5',
          },
          {
            text: 'Nêu được 1–2 việc làm thiết thực phù hợp lứa tuổi (không xả rác bừa bãi, chăm sóc cây xanh, giữ gìn cảnh quan đường làng, ngõ phố)',
            points: '0,5',
          },
        ],
      },
      {
        stem: '<b>Tập làm văn:</b> Em hãy viết một bài văn tả một cảnh đẹp thiên nhiên ở quê hương em hoặc tả ngôi trường thân yêu của em vào một buổi sáng đẹp trời.',
        answer: 'Bài văn miêu tả đầy đủ 3 phần Mở bài, Thân bài, Kết bài; giàu hình ảnh và cảm xúc chân thực.',
        points: '4,0',
        steps: [
          {
            text: 'Tiêu chí 1 — Bố cục: Đủ 3 phần rõ ràng (Mở bài giới thiệu cảnh đẹp/ngôi trường; Thân bài tả bao quát và tả chi tiết theo trình tự hợp lí; Kết bài nêu cảm nghĩ)',
            points: '1,0',
          },
          {
            text: 'Tiêu chí 2 — Nội dung miêu tả: Quan sát tinh tế, làm nổi bật màu sắc, ánh sáng, âm thanh và khung cảnh sinh động của buổi sáng',
            points: '1,5',
          },
          {
            text: 'Tiêu chí 3 — Diễn đạt và nghệ thuật: Dùng từ gợi tả, câu văn mạch lạc, vận dụng tự nhiên biện pháp so sánh hoặc nhân hoá',
            points: '1,0',
          },
          {
            text: 'Tiêu chí 4 — Chính tả và trình bày: Chữ viết rõ ràng, sạch đẹp, dùng đúng dấu câu và hạn chế lỗi chính tả',
            points: '0,5',
          },
        ],
      },
    ],
  }),

  buildCommunityExam({
    slug: 'de-kiem-tra-giua-ky-i-tieng-viet-3-doc-hieu-va-viet-doan-a1111111-1111-4111-8111-111111111119',
    title: 'Đề ôn tập giữa kì I Tiếng Việt 3 — Đọc hiểu & Viết đoạn văn',
    subject: 'tieng-viet',
    grade: 3,
    author: 'Cô Mỹ Hạnh',
    copies: 38,
    durationMinutes: 40,
    examStandard: 'Chuẩn Thông tư 27/BGDĐT',
    departmentLine: 'BỘ ĐỀ ÔN TẬP THAM KHẢO',
    schoolLine: 'BIÊN SOẠN: CÔ MỸ HẠNH',
    examHeading: 'ĐỀ ÔN TẬP THAM KHẢO GIỮA HỌC KÌ I',
    subjectGradeLine: 'Môn: Tiếng Việt – Lớp 3',
    code: '301',
    numbering: 'continuous',
    mcTitle: 'PHẦN I. ĐỌC HIỂU — TRẮC NGHIỆM (3,0 điểm)',
    mcNote:
      'Đọc thầm câu chuyện sau rồi khoanh tròn vào chữ cái đặt trước câu trả lời đúng nhất (từ câu 1 đến câu 6, mỗi câu 0,5 điểm).',
    mcPointsEach: '0,5',
    mc: [
      {
        leadHtml: `<blockquote>
<p style="text-align:center"><b>CHIẾC HỘP BÚT CỦA MINH</b></p>
<p>Đầu năm học lớp 3, bà ngoại tặng Minh một chiếc hộp bút màu xanh dương rất xinh xắn. Trên nắp hộp có vẽ hình chú phi hành gia đang bay giữa những vì sao lấp lánh. Minh nâng niu hộp bút như một báu vật. Bên trong, Minh xếp ngay ngắn chiếc bút mực tím, bút chì gỗ, cục tẩy thơm và chiếc thước kẻ trong suốt.</p>
<p>Một buổi sáng, vào tiết Tập viết, Nam ngồi cạnh Minh cứ loay hoay lục tìm trong cặp sách. Thì ra bạn để quên hộp bút ở nhà nên mặt buồn thiu. Thấy vậy, Minh liền mở hộp bút của mình, nhanh nhẹn lấy chiếc bút chì vừa gọt nhọn đưa cho bạn và cười hiền:</p>
<p>— Nam dùng tạm bút của tớ nhé! Tớ có tận hai chiếc cơ.</p>
<p>Nam reo lên sung sướng, đôi mắt bạn sáng rỡ như hai ngôi sao nhỏ. Hôm ấy, cả hai bạn đều viết được những dòng chữ thật tròn trịa, sạch đẹp. Minh cảm thấy chiếc hộp bút của mình càng trở nên quý giá hơn khi biết sẻ chia cùng bạn bè.</p>
<p style="text-align:right"><i>(Theo Hà Phương)</i></p>
</blockquote>`,
        stem: 'Ai là người đã tặng Minh chiếc hộp bút màu xanh dương?',
        options: [
          'Cô giáo chủ nhiệm.',
          'Bạn Nam ngồi cùng bàn.',
          'Bà ngoại của Minh.',
          'Bố của Minh.',
        ],
        answer: 'C',
        explanation: 'Câu mở đầu truyện nêu rõ: đầu năm học lớp 3, bà ngoại tặng Minh chiếc hộp bút màu xanh dương.',
      },
      {
        stem: 'Khi thấy bạn Nam để quên hộp bút ở nhà, Minh đã làm gì?',
        options: [
          'Lấy chiếc bút chì vừa gọt nhọn trong hộp bút của mình đưa cho Nam mượn.',
          'Nhờ cô giáo cho Nam mượn một chiếc hộp bút mới.',
          'Đưa cho Nam mượn cục tẩy thơm và chiếc thước kẻ.',
          'Xin phép cô giáo chạy về nhà lấy hộp bút hộ Nam.',
        ],
        answer: 'A',
        explanation: 'Minh mở hộp bút, nhanh nhẹn lấy chiếc bút chì vừa gọt nhọn đưa cho bạn mượn.',
      },
      {
        stem: 'Vì sao ở cuối câu chuyện, Minh cảm thấy chiếc hộp bút càng trở nên quý giá hơn?',
        options: [
          'Vì trên nắp hộp có vẽ hình chú phi hành gia đang bay rất đẹp.',
          'Vì hộp bút đựng được rất nhiều đồ dùng học tập mới tinh.',
          'Vì bà ngoại đã chọn mua chiếc hộp bút ở cửa hàng rất xa.',
          'Vì chiếc hộp bút đã giúp Minh biết sẻ chia và giúp đỡ bạn bè.',
        ],
        answer: 'D',
        explanation: 'Câu kết truyện nói Minh thấy hộp bút càng quý giá hơn khi biết sẻ chia cùng bạn bè.',
      },
      {
        stem: 'Dòng nào dưới đây chỉ gồm các từ chỉ <b>đặc điểm</b> có trong bài đọc?',
        options: [
          'Hộp bút, thước kẻ, cục tẩy.',
          'Xinh xắn, lấp lánh, tròn trịa.',
          'Nâng niu, lục tìm, sẻ chia.',
          'Bà ngoại, phi hành gia, bạn bè.',
        ],
        answer: 'B',
        explanation: '"Xinh xắn", "lấp lánh", "tròn trịa" đều là từ chỉ đặc điểm; các dòng còn lại là từ chỉ sự vật hoặc hoạt động.',
      },
      {
        stem: 'Dấu chấm than (!) cuối câu <i>"Nam dùng tạm bút của tớ nhé!"</i> dùng để làm gì?',
        options: [
          'Kết thúc câu nêu lời đề nghị, bày tỏ tình cảm thân thiện của Minh với bạn.',
          'Kết thúc câu hỏi để tìm hiểu xem Nam để quên hộp bút ở đâu.',
          'Ngăn cách các đồ dùng học tập được kể tên trong câu văn.',
          'Báo hiệu chỗ bắt đầu lời nói trực tiếp của nhân vật.',
        ],
        answer: 'A',
        explanation: 'Dấu chấm than dùng ở cuối câu khiến/câu cảm để nêu lời mời, lời đề nghị thân thiện.',
      },
      {
        stem: 'Trong câu <i>"Nam reo lên sung sướng, đôi mắt bạn sáng rỡ như hai ngôi sao nhỏ."</i>, đôi mắt của bạn Nam được so sánh với sự vật nào?',
        options: [
          'Chú phi hành gia.',
          'Chiếc hộp bút xanh dương.',
          'Một báu vật quý giá.',
          'Hai ngôi sao nhỏ.',
        ],
        answer: 'D',
        explanation: 'Từ so sánh "như" nối "đôi mắt bạn" với hình ảnh so sánh "hai ngôi sao nhỏ".',
      },
    ],
    essayTitle: 'PHẦN II. LUYỆN TỪ VÀ CÂU & VIẾT ĐOẠN VĂN (7,0 điểm)',
    essayNote: 'Học sinh viết câu trả lời sạch sẽ, cẩn thận từ câu 7 đến câu 10.',
    essay: [
      {
        stem: 'Tìm trong bài đọc <i>"Chiếc hộp bút của Minh"</i>:<br/>a) 2 từ chỉ hoạt động của Minh hoặc Nam.<br/>b) 2 từ chỉ đặc điểm của đồ dùng học tập.',
        answer:
          'a) nâng niu, xếp, lục tìm, mở, lấy, gọt, đưa, cười, reo, viết (chọn 2 từ); b) xanh dương, xinh xắn, lấp lánh, thơm, trong suốt, nhọn (chọn 2 từ).',
        points: '1,0',
        steps: [
          {
            text: 'Tìm đúng 2 từ chỉ hoạt động trong bài đọc (ví dụ: nâng niu, xếp, lục tìm, mở, lấy, đưa, cười, viết)',
            points: '0,5',
          },
          {
            text: 'Tìm đúng 2 từ chỉ đặc điểm của đồ dùng học tập (ví dụ: xanh dương, xinh xắn, thơm, trong suốt, nhọn)',
            points: '0,5',
          },
        ],
      },
      {
        stem: 'Điền dấu phẩy (,) hoặc dấu chấm than (!) thích hợp vào mỗi ô trống [ ] trong đoạn văn sau:<br/><i>"Ôi [ ] chiếc cặp sách mới của Lan đẹp quá [ ] Trong cặp có vở ô li [ ] sách giáo khoa [ ] hộp bút màu và bình nước nhỏ."</i>',
        answer:
          'Ôi, chiếc cặp sách mới của Lan đẹp quá! Trong cặp có vở ô li, sách giáo khoa, hộp bút màu và bình nước nhỏ.',
        points: '1,0',
        steps: [
          { text: 'Điền đúng dấu phẩy sau từ "Ôi" và dấu chấm than sau từ "quá" (mỗi dấu đúng 0,25đ)', points: '0,5' },
          {
            text: 'Điền đúng hai dấu phẩy ngăn cách các bộ phận liệt kê "vở ô li, sách giáo khoa, hộp bút màu" (mỗi dấu đúng 0,25đ)',
            points: '0,5',
          },
        ],
      },
      {
        stem: 'Em hãy đặt 1 câu văn có sử dụng hình ảnh so sánh để tả một đồ dùng học tập hoặc một cảnh vật ở sân trường em.',
        answer: 'Ví dụ: Cây phượng giữa sân trường xoè tán rộng như một chiếc ô xanh khổng lồ.',
        points: '1,0',
        steps: [
          {
            text: 'Câu văn có hình ảnh so sánh phù hợp, sinh động và sử dụng đúng từ so sánh (như, giống như, tựa như...)',
            points: '0,75',
          },
          { text: 'Viết hoa chữ cái đầu câu, cuối câu có dấu chấm, đúng chính tả', points: '0,25' },
        ],
      },
      {
        stem: '<b>Viết đoạn văn:</b> Em hãy viết một đoạn văn ngắn (từ 7 đến 9 câu) kể về một người bạn thân của em ở lớp hoặc một hoạt động vui mà em đã tham gia ở trường. <i>(Gợi ý: Em giới thiệu người bạn hoặc hoạt động đó là gì; kể những đặc điểm đáng mến của bạn hoặc các việc vui trong hoạt động; nêu tình cảm, suy nghĩ của em.)</i>',
        answer: 'Đoạn văn 7–9 câu mạch lạc, kể chân thực về người bạn thân hoặc hoạt động vui ở trường.',
        points: '4,0',
        steps: [
          { text: 'Viết đúng yêu cầu đề bài, đủ độ dài 7–9 câu và đúng hình thức một đoạn văn', points: '1,0' },
          { text: 'Nội dung kể rõ ràng, chân thực, có chi tiết cụ thể về người bạn thân hoặc hoạt động vui ở trường', points: '1,5' },
          { text: 'Diễn đạt tự nhiên, thể hiện tình cảm yêu quý bạn bè hoặc niềm vui gắn bó với trường lớp', points: '1,0' },
          { text: 'Viết hoa đúng quy tắc, dùng dấu câu hợp lí, chữ viết sạch đẹp và ít lỗi chính tả', points: '0,5' },
        ],
      },
    ],
  }),

  buildCommunityExam({
    slug: 'phieu-on-tap-tu-nhien-va-xa-hoi-lop-1-cuoi-hoc-ki-i-a1111111-1111-4111-8111-111111111131',
    title: 'Phiếu ôn tập tham khảo Tự nhiên & Xã hội lớp 1 — Cuối học kì I',
    subject: 'khac',
    grade: 1,
    author: 'Cô Quỳnh Anh',
    copies: 29,
    durationMinutes: 35,
    examStandard: 'Chuẩn Thông tư 27/BGDĐT',
    departmentLine: 'BỘ ĐỀ ÔN TẬP THAM KHẢO',
    schoolLine: 'BIÊN SOẠN: CÔ QUỲNH ANH',
    examHeading: 'PHIẾU ÔN TẬP THAM KHẢO CUỐI HỌC KÌ I',
    subjectGradeLine: 'Môn: Tự nhiên và Xã hội – Lớp 1',
    code: '101',
    numbering: 'continuous',
    mcTitle: 'PHẦN I. KHOANH VÀO CHỮ CÁI TRƯỚC CÂU TRẢ LỜI ĐÚNG (6,0 điểm)',
    mcNote: 'Mỗi câu trả lời đúng được 0,75 điểm (từ câu 1 đến câu 8).',
    mcPointsEach: '0,75',
    mc: [
      {
        stem: 'Việc làm nào dưới đây thể hiện em biết yêu thương và giúp đỡ người thân trong gia đình?',
        options: [
          'Vứt đồ chơi bừa bãi khắp phòng khách.',
          'Quên không chào ông bà khi đi học về.',
          'Tự cất đồ chơi gọn gàng và nhặt rau giúp mẹ.',
          'Tranh giành sách truyện với em nhỏ.',
        ],
        answer: 'C',
        explanation: 'Tự cất đồ chơi gọn gàng và làm việc nhỏ giúp mẹ thể hiện sự ngoan ngoãn, yêu thương gia đình.',
      },
      {
        stem: 'Đồ vật nào dưới đây em <b>KHÔNG</b> được tự ý nghịch để giữ an toàn khi ở nhà?',
        options: [
          'Bút sáp màu và giấy vẽ.',
          'Ổ cắm điện, bật lửa và dao sắc.',
          'Gấu bông và bóng cao su mềm.',
          'Sách truyện tranh thiếu nhi.',
        ],
        answer: 'B',
        explanation: 'Ổ cắm điện, bật lửa và dao sắc có thể gây điện giật, bỏng hoặc đứt tay rất nguy hiểm.',
      },
      {
        stem: 'Ở trường học, phòng nào có nhiều sách, truyện để thầy cô và học sinh đến đọc?',
        options: [
          'Thư viện của trường.',
          'Nhà để xe của trường.',
          'Phòng y tế của trường.',
          'Sân bóng của trường.',
        ],
        answer: 'A',
        explanation: 'Thư viện là nơi lưu giữ sách, báo, truyện phục vụ thầy cô và học sinh đọc, học tập.',
      },
      {
        stem: 'Khi qua đường tại nơi có đèn tín hiệu dành cho người đi bộ, em được sang đường khi thấy tín hiệu nào?',
        options: [
          'Đèn đỏ dành cho người đi bộ đang sáng.',
          'Đèn tín hiệu giao thông đã tắt hẳn.',
          'Khi ô tô, xe máy đang phóng nhanh qua ngã tư.',
          'Đèn xanh dành cho người đi bộ bật sáng và các xe đã dừng lại.',
        ],
        answer: 'D',
        explanation: 'Người đi bộ chỉ sang đường khi đèn xanh cho người đi bộ bật sáng và quan sát thấy xe đã dừng hẳn.',
      },
      {
        stem: 'Ở khu phố hoặc làng xóm nơi em sống, ai là người làm công việc khám bệnh và chăm sóc sức khoẻ cho mọi người?',
        options: [
          'Cô thợ may.',
          'Bác sĩ, y tá ở trạm y tế.',
          'Chú thợ mộc.',
          'Bác nông dân.',
        ],
        answer: 'B',
        explanation: 'Bác sĩ và y tá làm nhiệm vụ khám chữa bệnh, chăm sóc sức khoẻ cho nhân dân địa phương.',
      },
      {
        stem: 'Khi đi chơi ở công viên cùng bố mẹ, em nên làm gì để góp phần giữ gìn nơi công cộng sạch đẹp?',
        options: [
          'Ngắt hoa trong bồn mang về nhà.',
          'Vứt vỏ bánh kẹo xuống bãi cỏ xanh.',
          'Bỏ rác đúng vào thùng rác công cộng.',
          'Vẽ bậy lên ghế đá ở công viên.',
        ],
        answer: 'C',
        explanation: 'Bỏ rác đúng nơi quy định giúp công viên luôn sạch đẹp, văn minh.',
      },
      {
        stem: 'Khi thấy bầu trời có nhiều mây đen kéo đến, gió thổi mạnh và có sấm chớp, trời sắp có hiện tượng thời tiết nào?',
        options: [
          'Trời sắp có mưa giông.',
          'Trời nắng nóng gay gắt.',
          'Trời quang đãng, ít mây.',
          'Trời khô ráo, lặng gió.',
        ],
        answer: 'A',
        explanation: 'Mây đen, gió mạnh và sấm chớp là dấu hiệu rõ rệt của trời sắp mưa giông.',
      },
      {
        stem: 'Bộ phận nào của cây xanh thường bám sâu vào lòng đất giúp cây đứng vững và hút nước?',
        options: ['Hoa.', 'Quả.', 'Lá cây.', 'Rễ cây.'],
        answer: 'D',
        explanation: 'Rễ cây bám chặt vào đất giữ cây đứng vững và hút nước, chất dinh dưỡng nuôi cây.',
      },
    ],
    essayTitle: 'PHẦN II. TRẢ LỜI CÂU HỎI VÀ LIÊN HỆ THỰC TẾ (4,0 điểm)',
    essayNote: 'Em hãy viết câu trả lời ngắn gọn, rõ ràng từ câu 9 đến câu 12 (mỗi câu 1,0 điểm).',
    essay: [
      {
        stem: 'Gia đình em gồm những ai? Hãy kể tên 2 việc làm vừa sức mà em thường làm ở nhà để giúp đỡ bố mẹ.',
        answer:
          'Kể đủ các thành viên trong gia đình em; nêu 2 việc làm phù hợp (tự gấp quần áo, dọn bàn ăn, quét nhà, tưới cây, cất đồ chơi...).',
        points: '1,0',
        steps: [
          { text: 'Kể đúng và đầy đủ các thành viên trong gia đình của bản thân', points: '0,5' },
          { text: 'Nêu được 2 việc làm vừa sức giúp đỡ bố mẹ hằng ngày (mỗi việc đúng 0,25đ)', points: '0,5' },
        ],
      },
      {
        stem: 'Khi đi bộ trên đường cùng người lớn, em cần nhớ 2 quy tắc nào để đảm bảo an toàn giao thông?',
        answer:
          'Đi trên vỉa hè hoặc sát lề đường bên phải; sang đường đúng vạch kẻ trắng, tuân theo đèn tín hiệu và nắm tay người lớn.',
        points: '1,0',
        steps: [
          {
            text: 'Nêu được quy tắc đi bộ trên vỉa hè hoặc sát mép đường bên phải, không chạy nhảy dưới lòng đường',
            points: '0,5',
          },
          {
            text: 'Nêu được quy tắc sang đường an toàn: đi đúng vạch kẻ cho người đi bộ, nhìn đèn tín hiệu và nắm tay người lớn',
            points: '0,5',
          },
        ],
      },
      {
        stem: 'Hãy kể tên 2 loài cây xanh (hoặc cây ăn quả, loài hoa) và 2 con vật có ích quen thuộc quanh nơi em ở.',
        answer: 'Cây: cây bàng, cây phượng, cây cam, hoa hồng...; Con vật có ích: chó, mèo, gà, ong, chim sâu...',
        points: '1,0',
        steps: [
          { text: 'Kể đúng tên 2 loài cây xanh, cây ăn quả hoặc loài hoa quen thuộc (mỗi tên đúng 0,25đ)', points: '0,5' },
          {
            text: 'Kể đúng tên 2 con vật có ích quen thuộc (chó giữ nhà, mèo bắt chuột, gà đẻ trứng, ong làm mật...; mỗi tên đúng 0,25đ)',
            points: '0,5',
          },
        ],
      },
      {
        stem: 'Ở trường, em và các bạn nên làm những việc gì để giữ cho lớp học luôn sạch đẹp? (Hãy kể ít nhất 2 việc làm.)',
        answer:
          'Bỏ rác đúng nơi quy định, không vẽ bậy lên bàn ghế hay tường, trực nhật quét lớp và sắp xếp bàn ghế ngay ngắn.',
        points: '1,0',
        steps: [
          { text: 'Nêu đúng việc làm thứ nhất giúp giữ vệ sinh lớp học (ví dụ: bỏ rác vào thùng, không vứt giấy vụn ra sàn)', points: '0,5' },
          {
            text: 'Nêu đúng việc làm thứ hai (ví dụ: xếp bàn ghế ngay ngắn, lau bảng, không vẽ bậy lên tường, tưới cây xanh trước lớp)',
            points: '0,5',
          },
        ],
      },
    ],
  }),
];
