import { buildCommunityExam, type RawCommunityExam } from './builders';

export const XA_HOI_VAN_EXAMS: RawCommunityExam[] = [
  // ---------------------------------------------------------------------------
  // 1. NGỮ VĂN 12 — ĐỌC HIỂU & NGHỊ LUẬN (CHUẨN TN THPT 2025 · CV 3175/BGDĐT)
  // ---------------------------------------------------------------------------
  buildCommunityExam({
    slug: 'de-kiem-tra-cuoi-ky-i-ngu-van-12-doc-hieu-va-nghi-luan-a1111111-1111-4111-8111-111111111103',
    title: 'Đề ôn tập cuối kì I Ngữ văn 12 (Đọc hiểu & Nghị luận cấu trúc 2025)',
    subject: 'ngu-van',
    grade: 12,
    author: 'Cô Thảo Nguyên',
    copies: 74,
    durationMinutes: 120,
    examStandard: 'Chuẩn TN THPT 2025 (CV 3175/BGDĐT)',
    departmentLine: 'BỘ ĐỀ ÔN TẬP THAM KHẢO',
    schoolLine: 'BIÊN SOẠN: CÔ THẢO NGUYÊN',
    examHeading: 'ĐỀ ÔN TẬP THAM KHẢO CUỐI HỌC KÌ I',
    subjectGradeLine: 'Môn: Ngữ văn – Lớp 12',
    code: '01',
    numbering: 'continuous',
    essayTitle: 'PHẦN I. ĐỌC HIỂU (4,0 điểm)',
    essayNote: 'Đọc văn bản sau và thực hiện các yêu cầu từ Câu 1 đến Câu 5:',
    essay: [
      {
        leadHtml: `<blockquote style="border-left:3px solid #2383e2;padding:10px 14px;margin:10px 0;background:#f8fafc">
<p style="text-align:center"><b>NHỮNG NHỊP CẦU CỦA KÍ ỨC</b></p>
<p>(1) Giữa thành phố bốn mùa sáng ánh đèn màn hình, có những buổi chiều muộn tôi bỗng dừng chân bên góc phố nhỏ chỉ để nghe mùi khói bếp thoảng qua từ một gian hàng bánh đúc nóng. Chỉ một làn hương mỏng manh thế thôi mà cả một bầu trời tuổi thơ ùa về: tiếng chổi tre xào xạc quét sân gạch đỏ mỗi sớm tinh mơ, tiếng võng đay kẽo kẹt trưa hè dưới tán nhãn già, giọng bà kể chuyện cổ tích trầm ấm trong đêm mưa rào rạt trên mái ngói rêu phong. Thời gian cứ lặng lẽ trôi đi, nhưng những thanh âm giản dị ấy vẫn nằm yên ở một ngăn sâu trong tâm hồn, chỉ đợi một cơn gió nhẹ là khẽ cựa mình thức dậy.</p>
<p>(2) Người trẻ hôm nay đi rất nhanh. Chúng ta bước qua những con đường rộng thênh thang, nối kết với thế giới chỉ bằng một cú chạm tay, cập nhật hàng trăm tin tức chỉ trong vài phút ngắn ngủi. Thế nhưng, càng bị cuốn theo guồng quay vội vã của tốc độ và những tiếng ồn ào vô hình trên mạng xã hội, con người lại càng dễ bỏ quên khoảng lặng cần thiết để lắng nghe chính mình. Đôi khi ta biết rõ bầu trời ở một thành phố cách nửa vòng Trái Đất đang nắng hay mưa, nhưng lại không kịp nhận ra mái tóc cha đã thêm nhiều sợi bạc hay đôi mắt mẹ đã hằn thêm vết chân chim.</p>
<p>(3) Kí ức không phải là chiếc neo giữ ta mắc kẹt lại phía sau, mà là những nhịp cầu nâng bước con người đi về phía trước. Biết trân trọng cội nguồn, biết dừng lại giữa nhịp sống gấp gáp để nâng niu một bữa cơm sum vầy, một lời hỏi thăm chân thành hay một trang sách cũ chính là cách ta giữ cho tâm hồn mình không bị cằn cỗi. Bởi một cái cây muốn vươn tán cao rộng đón gió bốn phương bao giờ cũng phải cắm rễ thật sâu vào lòng đất mẹ.</p>
<p style="text-align:right"><i>(Ngữ liệu tản văn đương đại — Tuyển chọn theo định hướng CV 3175/BGDĐT)</i></p>
</blockquote>`,
        stem: 'Xác định ngôi kể và chỉ ra ba hình ảnh gắn với kí ức tuổi thơ được nhắc đến trong đoạn (1) của văn bản.',
        answer: 'Ngôi thứ nhất (xưng "tôi"); ba hình ảnh tuổi thơ: tiếng chổi tre quét sân gạch đỏ, tiếng võng đay trưa hè dưới tán nhãn già, giọng bà kể chuyện cổ tích trong đêm mưa trên mái ngói rêu phong.',
        points: '0,5',
        steps: [
          { text: 'Xác định đúng ngôi kể: ngôi thứ nhất (người kể xưng "tôi")', points: '0,25' },
          { text: 'Chỉ ra đúng ba hình ảnh kí ức tuổi thơ trong đoạn (1) (tiếng chổi tre quét sân gạch đỏ, tiếng võng đay dưới tán nhãn già, giọng bà kể chuyện trong đêm mưa trên mái ngói)', points: '0,25' },
        ],
      },
      {
        stem: 'Theo đoạn (2) của văn bản, điều gì khiến con người hiện đại dễ bỏ quên khoảng lặng để lắng nghe chính mình?',
        answer: 'Do bị cuốn theo guồng quay vội vã của tốc độ và những tiếng ồn ào vô hình trên mạng xã hội.',
        points: '0,5',
        steps: [
          { text: 'Nêu được nguyên nhân thứ nhất: bị cuốn theo guồng quay vội vã của tốc độ', points: '0,25' },
          { text: 'Nêu được nguyên nhân thứ hai: những tiếng ồn ào vô hình trên mạng xã hội', points: '0,25' },
        ],
      },
      {
        stem: 'Chỉ ra và phân tích tác dụng của biện pháp tu từ liệt kê và nhân hóa được sử dụng trong đoạn (1): <i>"tiếng chổi tre xào xạc quét sân gạch đỏ mỗi sớm tinh mơ, tiếng võng đay kẽo kẹt trưa hè dưới tán nhãn già, giọng bà kể chuyện cổ tích trầm ấm trong đêm mưa rào rạt trên mái ngói rêu phong. Thời gian cứ lặng lẽ trôi đi, nhưng những thanh âm giản dị ấy vẫn nằm yên ở một ngăn sâu trong tâm hồn, chỉ đợi một cơn gió nhẹ là khẽ cựa mình thức dậy."</i>',
        answer: 'Liệt kê các âm thanh, hình ảnh quê hương và nhân hóa ("nằm yên", "đợi", "khẽ cựa mình thức dậy") làm nổi bật sức sống bền bỉ của kí ức tuổi thơ và tình cảm gắn bó sâu nặng của tác giả.',
        points: '1,0',
        steps: [
          { text: 'Chỉ đúng biểu hiện liệt kê (tiếng chổi tre, tiếng võng đay, giọng bà kể chuyện...) và nhân hóa (những thanh âm "nằm yên", "đợi", "khẽ cựa mình thức dậy")', points: '0,25' },
          { text: 'Phân tích tác dụng nghệ thuật: tạo nhịp điệu êm dịu, giàu nhạc tính, tăng sức gợi hình, gợi cảm, khiến kí ức trở nên sống động, có linh hồn', points: '0,25' },
          { text: 'Phân tích tác dụng nội dung: khắc họa bức tranh tuổi thơ bình dị, thân thương và khẳng định sức sống bền bỉ của miền kí ức trong tâm hồn người viết', points: '0,5' },
        ],
      },
      {
        stem: 'Anh/chị hiểu như thế nào về câu văn: <i>"Kí ức không phải là chiếc neo giữ ta mắc kẹt lại phía sau, mà là những nhịp cầu nâng bước con người đi về phía trước"</i>?',
        answer: 'Kí ức không phải sự níu kéo khiến con người hoài cổ thụ động, mà là điểm tựa tinh thần, nguồn năng lượng yêu thương và bản sắc giúp ta vững vàng bước tới tương lai.',
        points: '1,0',
        steps: [
          { text: 'Giải thích hình ảnh ẩn dụ: "chiếc neo mắc kẹt" là sự bảo thủ, đắm chìm trong quá khứ; "những nhịp cầu" là sự kết nối, bệ phóng tinh thần hướng tới tương lai', points: '0,5' },
          { text: 'Khái quát ý nghĩa câu văn: quá khứ và kí ức đẹp nuôi dưỡng tâm hồn, bồi đắp lòng biết ơn và bản lĩnh để con người tự tin trưởng thành, vươn xa', points: '0,5' },
        ],
      },
      {
        stem: 'Thông điệp nào từ văn bản có ý nghĩa nhất đối với anh/chị? Hãy lí giải (trình bày khoảng 5 – 7 dòng).',
        answer: 'Học sinh chọn một thông điệp phù hợp (ví dụ: biết sống chậm để lắng nghe bản thân và quan tâm gia đình; hoặc trân trọng cội nguồn như điểm tựa để vươn xa) và lí giải thuyết phục.',
        points: '1,0',
        steps: [
          { text: 'Nêu rõ 01 thông điệp xác đáng, gắn chặt với tư tưởng của văn bản', points: '0,25' },
          { text: 'Lí giải sâu sắc, hợp lí, có liên hệ thực tế đời sống người trẻ hiện nay', points: '0,5' },
          { text: 'Trình bày mạch lạc, chân thành, đúng dung lượng quy định (5 – 7 dòng)', points: '0,25' },
        ],
      },
      {
        leadHtml: '<h3><b>PHẦN II. VIẾT (6,0 điểm)</b></h3>',
        stem: 'Viết đoạn văn nghị luận (khoảng 200 chữ) phân tích vẻ đẹp của mạch cảm xúc và đặc sắc nghệ thuật trong văn bản <i>Những nhịp cầu của kí ức</i> ở Phần I.',
        answer: 'Đoạn văn ~200 chữ phân tích mạch cảm xúc đi từ hoài niệm tuổi thơ ấm áp, trăn trở trước nhịp sống vội vã đến suy ngẫm sâu sắc về cội nguồn; kết hợp phân tích ngôn ngữ giàu hình ảnh, đối lập, ẩn dụ và giọng điệu lắng đọng.',
        points: '2,0',
        steps: [
          { text: 'Đảm bảo cấu trúc và dung lượng đoạn văn nghị luận (khoảng 200 chữ)', points: '0,25' },
          { text: 'Xác định đúng vấn đề nghị luận: mạch cảm xúc và đặc sắc nghệ thuật của ngữ liệu tản văn', points: '0,25' },
          { text: 'Phân tích thuyết phục diễn biến mạch cảm xúc (hoài niệm → suy tư, day dứt → chiêm nghiệm triết lí) và nghệ thuật (ngôi kể thứ nhất chân thực, hình ảnh tương phản, ẩn dụ "cái cây – rễ sâu", ngôn ngữ giàu chất thơ) kèm dẫn chứng chọn lọc', points: '1,0' },
          { text: 'Diễn đạt mạch lạc, bảo đảm chuẩn chính tả, dùng từ, ngữ pháp tiếng Việt', points: '0,25' },
          { text: 'Sáng tạo: cảm nhận tinh tế, diễn đạt giàu cảm xúc, có chiều sâu thẩm mĩ', points: '0,25' },
        ],
      },
      {
        stem: 'Viết bài văn nghị luận xã hội (khoảng 600 chữ) trình bày suy nghĩ của anh/chị về chủ đề: <b>Tuổi trẻ và bản lĩnh hội nhập trong kỉ nguyên số</b>.',
        answer: 'Bài văn ~600 chữ lập luận chặt chẽ về khái niệm, thời cơ – thách thức của kỉ nguyên số, biểu hiện bản lĩnh hội nhập của người trẻ (làm chủ công nghệ, tư duy phản biện, giữ gìn bản sắc dân tộc), phản biện lệch lạc và rút ra bài học hành động.',
        points: '4,0',
        steps: [
          { text: 'Tiêu chí 1 — Bố cục và dung lượng: đảm bảo đầy đủ 3 phần Mở bài, Thân bài, Kết bài; dung lượng khoảng 600 chữ', points: '0,25' },
          { text: 'Tiêu chí 2 — Xác định đúng vấn đề nghị luận: bản lĩnh hội nhập của thế hệ trẻ trong bối cảnh kỉ nguyên số', points: '0,5' },
          { text: 'Tiêu chí 3 — Triển khai hệ thống luận điểm thuyết phục: giải thích rõ "kỉ nguyên số" và "bản lĩnh hội nhập"; phân tích cơ hội – thách thức và các biểu hiện cụ thể (tự chủ công nghệ/AI, năng lực ngoại ngữ – tư duy phản biện, hòa nhập không hòa tan bản sắc văn hóa) kèm dẫn chứng thực tiễn xác thực; phản biện lối sống lệ thuộc công nghệ, sính ngoại hoặc bảo thủ khép kín; đề xuất bài học nhận thức và hành động thiết thực', points: '2,5' },
          { text: 'Tiêu chí 4 — Chính tả, ngữ pháp: diễn đạt mạch lạc, chuẩn xác về dùng từ, đặt câu và chính tả tiếng Việt', points: '0,25' },
          { text: 'Tiêu chí 5 — Sáng tạo: thể hiện góc nhìn mới mẻ, lập luận sắc sảo, giàu sức thuyết phục', points: '0,5' },
        ],
      },
    ],
  }),

  // ---------------------------------------------------------------------------
  // 2. NGỮ VĂN 9 — ÔN THI VÀO LỚP 10 (GDPT 2018 · CV 3175/BGDĐT)
  // ---------------------------------------------------------------------------
  buildCommunityExam({
    slug: 'de-on-thi-vao-lop-10-ngu-van-9-doc-hieu-va-nghi-luan-a1111111-1111-4111-8111-111111111118',
    title: 'Đề luyện tập vào lớp 10 môn Ngữ văn 9 (Đọc hiểu & Nghị luận)',
    subject: 'ngu-van',
    grade: 9,
    author: 'Cô Mai Phương',
    copies: 92,
    durationMinutes: 120,
    examStandard: 'Chuẩn tuyển sinh lớp 10 (GDPT 2018)',
    departmentLine: 'BỘ ĐỀ ÔN TẬP THAM KHẢO',
    schoolLine: 'BIÊN SOẠN: CÔ MAI PHƯƠNG',
    examHeading: 'ĐỀ LUYỆN TẬP THAM KHẢO ÔN THI VÀO LỚP 10',
    subjectGradeLine: 'Môn: Ngữ văn – Lớp 9',
    code: '02',
    numbering: 'continuous',
    essayTitle: 'PHẦN I. ĐỌC HIỂU (4,0 điểm)',
    essayNote: 'Đọc văn bản sau và trả lời các câu hỏi từ Câu 1 đến Câu 5:',
    essay: [
      {
        leadHtml: `<blockquote style="border-left:3px solid #0f7b6c;padding:10px 14px;margin:10px 0;background:#f8fafc">
<p style="text-align:center"><b>ÁNH ĐÈN BÀN BÊN Ô CỬA MÙA THI</b></p>
<p>(1) Mười giờ rưỡi tối, con ngõ nhỏ đã lắng dần tiếng xe cộ, chỉ còn ánh trăng non vắt ngang tán bàng ngoài cửa sổ. Trước mặt tôi, chồng đề ôn tập môn Toán và Ngữ văn cao ngất như bức tường gạch khiến đôi mắt cay xè. Mùa thi vào lớp 10 đến gần từng ngày, mỗi con số trên tờ lịch như giục giã, làm lồng ngực tôi thắt lại vì nỗi lo mình sẽ không kịp chạm tới ngôi trường mơ ước.</p>
<p>(2) Cánh cửa phòng khẽ hé mở. Mẹ đặt lên góc bàn một cốc sữa ấm rồi ngồi xuống bên cạnh, không hỏi hôm nay tôi làm được bao nhiêu đề. Mẹ chỉ nhẹ nhàng chỉnh lại chụp đèn bàn cho ánh sáng dịu hơn và nói: <i>"Con đừng biến trang vở thành gánh nặng. Ánh đèn bàn không sinh ra để soi những vết gạch xóa khiến con sợ hãi, mà để thắp sáng niềm vui mỗi khi con hiểu thêm một điều mới mẻ."</i></p>
<p>(3) Lời mẹ dịu dàng như làn gió đêm thổi tan sự ngột ngạt trong lòng tôi. Tôi hít một hơi thật sâu, mở lại bài văn viết dở với tâm thế nhẹ nhõm hơn. Dưới quầng sáng vàng ấm áp ấy, những con chữ dường như thôi không còn lạnh lẽo mà bắt đầu biết mỉm cười, trò chuyện cùng tôi. Hóa ra, đi qua mùa thi không chỉ là cuộc chạy đua điểm số, mà là hành trình học cách bình tĩnh, bền bỉ và giữ cho ngọn lửa tò mò trong tim mình luôn sáng.</p>
<p style="text-align:right"><i>(Ngữ liệu truyện ngắn đương đại — Biên soạn theo định hướng CV 3175/BGDĐT)</i></p>
</blockquote>`,
        stem: 'Xác định phương thức biểu đạt chính của văn bản và chỉ ra hai chi tiết miêu tả không gian buổi tối trong đoạn (1).',
        answer: 'Phương thức biểu đạt chính: Tự sự. Hai chi tiết không gian buổi tối: con ngõ nhỏ đã lắng dần tiếng xe cộ; ánh trăng non vắt ngang tán bàng ngoài cửa sổ.',
        points: '0,5',
        steps: [
          { text: 'Xác định đúng phương thức biểu đạt chính: Tự sự', points: '0,25' },
          { text: 'Chỉ ra đúng hai chi tiết miêu tả không gian buổi tối ở đoạn (1) (con ngõ lắng dần tiếng xe cộ; ánh trăng non vắt ngang tán bàng ngoài cửa sổ)', points: '0,25' },
        ],
      },
      {
        stem: 'Theo lời người mẹ trong đoạn (2), ánh đèn bàn sinh ra để làm gì?',
        answer: 'Ánh đèn bàn không sinh ra để soi những vết gạch xóa khiến con sợ hãi, mà để thắp sáng niềm vui mỗi khi con hiểu thêm một điều mới mẻ.',
        points: '0,5',
        steps: [
          { text: 'Nêu được vế phủ định: không phải để soi những vết gạch xóa gây sợ hãi', points: '0,25' },
          { text: 'Nêu được vế khẳng định: để thắp sáng niềm vui mỗi khi hiểu thêm điều mới mẻ', points: '0,25' },
        ],
      },
      {
        stem: 'Chỉ ra và nêu tác dụng của biện pháp tu từ so sánh trong câu văn: <i>"Trước mặt tôi, chồng đề ôn tập môn Toán và Ngữ văn cao ngất như bức tường gạch khiến đôi mắt cay xè."</i>',
        answer: 'So sánh "chồng đề ôn tập... cao ngất như bức tường gạch" giúp cụ thể hóa khối lượng bài vở nặng nề và diễn tả sinh động tâm trạng căng thẳng, ngột ngạt của nhân vật "tôi" trước mùa thi.',
        points: '1,0',
        steps: [
          { text: 'Chỉ ra đúng hình ảnh so sánh: chồng đề ôn tập cao ngất được so sánh với "bức tường gạch"', points: '0,25' },
          { text: 'Nêu tác dụng gợi hình, gợi cảm: cụ thể hóa áp lực học tập thành vật cản nặng nề, tạo ấn tượng thị giác mạnh mẽ', points: '0,25' },
          { text: 'Nêu tác dụng biểu đạt nội dung: thể hiện sâu sắc nỗi mệt mỏi, bức bối và lo âu của học sinh cuối cấp trước kì thi chuyển cấp', points: '0,5' },
        ],
      },
      {
        stem: 'Nhận xét sự chuyển biến trong tâm trạng của nhân vật "tôi" trước và sau khi nghe lời khuyên của người mẹ.',
        answer: 'Từ căng thẳng, lo âu, thấy bài vở như gánh nặng và con chữ lạnh lẽo → nhân vật "tôi" trở nên bình tĩnh, nhẹ nhõm, tìm lại niềm hứng thú và nhận ra ý nghĩa đích thực của việc học.',
        points: '1,0',
        steps: [
          { text: 'Nêu rõ tâm trạng trước khi mẹ vào: mệt mỏi, lo âu, áp lực nặng nề, sợ không đạt mục tiêu', points: '0,5' },
          { text: 'Nêu rõ tâm trạng sau lời khuyên của mẹ: nhẹ nhõm, bình tĩnh, cảm thấy trang sách gần gũi, nhận ra việc học là hành trình nuôi dưỡng niềm say mê khám phá', points: '0,5' },
        ],
      },
      {
        stem: 'Từ câu chuyện trên, em rút ra bài học nào có ý nghĩa nhất cho bản thân trên hành trình học tập? Trình bày trong khoảng 5 – 7 dòng.',
        answer: 'Học sinh nêu một bài học xác đáng (như học tập bằng niềm vui khám phá thay vì áp lực điểm số; biết trân trọng sự đồng hành của gia đình; giữ tâm thế bình tĩnh trước thử thách) và lí giải hợp lí.',
        points: '1,0',
        steps: [
          { text: 'Nêu rõ 01 bài học ý nghĩa, phù hợp với nội dung văn bản', points: '0,25' },
          { text: 'Lí giải chân thành, thuyết phục, gắn với trải nghiệm học tập của bản thân', points: '0,5' },
          { text: 'Diễn đạt trôi chảy, đúng dung lượng quy định (5 – 7 dòng)', points: '0,25' },
        ],
      },
      {
        leadHtml: '<h3><b>PHẦN II. VIẾT (6,0 điểm)</b></h3>',
        stem: 'Viết đoạn văn nghị luận (khoảng 200 chữ) phân tích ý nghĩa hình ảnh "ánh đèn bàn" và tình cảm của người mẹ dành cho con trong văn bản ở Phần I.',
        answer: 'Đoạn văn ~200 chữ làm rõ hình ảnh ánh đèn bàn (vừa là ánh sáng thực bên bàn học vừa là biểu tượng cho tri thức và tình yêu thương ấm áp), đồng thời phân tích sự tinh tế, thấu hiểu và động viên kịp thời của người mẹ.',
        points: '2,0',
        steps: [
          { text: 'Đảm bảo đúng hình thức và dung lượng đoạn văn nghị luận (khoảng 200 chữ)', points: '0,25' },
          { text: 'Xác định đúng vấn đề nghị luận: ý nghĩa hình ảnh "ánh đèn bàn" và tình mẫu tử trong văn bản', points: '0,25' },
          { text: 'Phân tích sâu sắc hai lớp nghĩa của "ánh đèn bàn" (tả thực và biểu tượng cho ánh sáng tri thức, niềm vui học tập) cùng vẻ đẹp tinh tế, dịu dàng, thấu hiểu của người mẹ qua hành động và lời nói', points: '1,0' },
          { text: 'Diễn đạt rõ ràng, chuẩn chính tả và ngữ pháp tiếng Việt', points: '0,25' },
          { text: 'Sáng tạo: liên hệ tinh tế, giàu cảm xúc về tình cảm gia đình', points: '0,25' },
        ],
      },
      {
        stem: 'Viết bài văn nghị luận xã hội (khoảng 400 chữ) bàn về <b>cách giải quyết áp lực học tập và giữ gìn niềm vui khám phá tri thức ở tuổi học trò</b>.',
        answer: 'Bài văn ~400 chữ nêu thực trạng – nguyên nhân áp lực học tập, tác hại của áp lực kéo dài, ý nghĩa của niềm vui khám phá tri thức, đề xuất các giải pháp thiết thực cho học sinh và rút ra bài học cá nhân.',
        points: '4,0',
        steps: [
          { text: 'Đảm bảo bố cục 3 phần Mở bài, Thân bài, Kết bài và dung lượng khoảng 400 chữ', points: '0,25' },
          { text: 'Xác định đúng vấn đề nghị luận: giải quyết áp lực học tập và nuôi dưỡng niềm vui khám phá tri thức ở tuổi học trò', points: '0,5' },
          { text: 'Phân tích ngắn gọn thực trạng, nguyên nhân gây áp lực học tập (kì vọng điểm số, so sánh, thiếu phương pháp học khoa học)', points: '0,5' },
          { text: 'Chỉ rõ hệ lụy của áp lực kéo dài và giá trị của việc học xuất phát từ niềm say mê, tò mò khám phá', points: '0,75' },
          { text: 'Đề xuất hệ thống giải pháp cụ thể, khả thi (lập kế hoạch học tập khoa học, đặt mục tiêu vừa sức, học chủ động gắn thực tế, cân bằng nghỉ ngơi – vận động, chia sẻ với gia đình và thầy cô) kèm dẫn chứng phù hợp', points: '1,0' },
          { text: 'Bàn luận mở rộng, phê phán thói quen học đối phó hoặc chủ quan buông thả; rút ra bài học cho bản thân', points: '0,25' },
          { text: 'Diễn đạt mạch lạc, chuẩn chính tả, ngữ pháp tiếng Việt', points: '0,25' },
          { text: 'Sáng tạo: lập luận tự nhiên, chân thành, có góc nhìn sâu sắc của tuổi học trò', points: '0,5' },
        ],
      },
    ],
  }),

  // ---------------------------------------------------------------------------
  // 3. LỊCH SỬ 12 — TRẬT TỰ THẾ GIỚI SAU 1945 & LỊCH SỬ VIỆT NAM (MOET 2025)
  // ---------------------------------------------------------------------------
  buildCommunityExam({
    slug: 'de-kiem-tra-lich-su-12-trat-tu-the-gioi-sau-1945-a1111111-1111-4111-8111-111111111109',
    title: 'Đề luyện tập Lịch sử 12 — Trật tự thế giới sau 1945 & Lịch sử Việt Nam',
    subject: 'lich-su',
    grade: 12,
    author: 'Thầy Quang Minh',
    copies: 39,
    durationMinutes: 50,
    examStandard: 'Chuẩn TN THPT 2025 (28 câu · QĐ 764/BGDĐT)',
    departmentLine: 'BỘ ĐỀ ÔN TẬP THAM KHẢO',
    schoolLine: 'BIÊN SOẠN: THẦY QUANG MINH',
    examHeading: 'ĐỀ LUYỆN TẬP THEO CẤU TRÚC TN THPT 2025',
    subjectGradeLine: 'Môn: Lịch sử – Lớp 12',
    code: '301',
    numbering: 'restart',
    mcTitle: 'PHẦN I. Câu trắc nghiệm nhiều phương án lựa chọn (6,0 điểm)',
    mcNote: 'Thí sinh trả lời từ câu 1 đến câu 24. Mỗi câu hỏi thí sinh chỉ chọn một phương án (0,25 điểm/câu).',
    mcPointsEach: '0,25',
    mc: [
      {
        stem: 'Tổ chức Liên hợp quốc chính thức được thành lập vào thời điểm nào sau đây?',
        options: ['Ngày 11/2/1945.', 'Ngày 24/10/1945.', 'Ngày 26/6/1945.', 'Ngày 2/9/1945.'],
        answer: 'B',
      },
      {
        stem: 'Hội nghị I-an-ta (tháng 2/1945) có sự tham dự của nguyên thủ ba cường quốc nào sau đây?',
        options: ['Liên Xô, Mỹ, Pháp.', 'Mỹ, Anh, Trung Quốc.', 'Liên Xô, Mỹ, Anh.', 'Liên Xô, Anh, Pháp.'],
        answer: 'C',
      },
      {
        stem: 'Việt Nam chính thức trở thành thành viên thứ 149 của tổ chức Liên hợp quốc vào năm nào?',
        options: ['Năm 1977.', 'Năm 1975.', 'Năm 1986.', 'Năm 1995.'],
        answer: 'A',
      },
      {
        stem: 'Sau khi Trật tự thế giới hai cực I-an-ta sụp đổ (1991), trật tự thế giới mới dần hình thành theo xu thế nào?',
        options: ['Đơn cực tuyệt đối.', 'Hai cực mới.', 'Đóng cửa khu vực.', 'Đa cực.'],
        answer: 'D',
      },
      {
        stem: 'Sự kiện đánh dấu Mỹ và Liên Xô chính thức cùng tuyên bố chấm dứt Chiến tranh lạnh là',
        options: [
          'Hiệp ước cắt giảm vũ khí chiến lược SALT-1 (1972).',
          'Hiệp ước về những cơ sở của quan hệ giữa Đông Đức và Tây Đức (1972).',
          'Cuộc gặp gỡ không chính thức tại đảo Man-ta (12/1989).',
          'Hội nghị cấp cao châu Âu tại Hen-xin-ki (1975).',
        ],
        answer: 'C',
      },
      {
        stem: 'Trong xu thế phát triển của thế giới sau Chiến tranh lạnh, các quốc gia đều điều chỉnh chiến lược lấy nội dung nào làm trọng tâm?',
        options: ['Phát triển kinh tế.', 'Chạy đua vũ trang hạt nhân.', 'Mở rộng liên minh quân sự.', 'Cạnh tranh ý thức hệ.'],
        answer: 'A',
      },
      {
        stem: 'Quốc gia nào sau đây <b>không</b> nằm trong nhóm năm nước sáng lập Hiệp hội các quốc gia Đông Nam Á (ASEAN) năm 1967?',
        options: ['In-đô-nê-xi-a.', 'Ma-lai-xi-a.', 'Phi-líp-pin.', 'Bru-nây.'],
        answer: 'D',
      },
      {
        stem: 'Văn kiện nào đã mở ra giai đoạn phát triển mới, thúc đẩy quan hệ hợp tác hòa bình giữa các nước ASEAN từ năm 1976?',
        options: [
          'Tuyên bố Băng Cốc (1967).',
          'Hiệp ước Thân thiện và Hợp tác ở Đông Nam Á — Hiệp ước Ba-li (1976).',
          'Hiến chương ASEAN (2007).',
          'Tầm nhìn Cộng đồng ASEAN 2025.',
        ],
        answer: 'B',
      },
      {
        stem: 'Việt Nam chính thức gia nhập ASEAN và trở thành thành viên thứ 7 của tổ chức này vào ngày nào?',
        options: ['Ngày 28/7/1995.', 'Ngày 8/8/1995.', 'Ngày 11/7/1995.', 'Ngày 31/12/1995.'],
        answer: 'A',
      },
      {
        stem: 'Cộng đồng ASEAN chính thức được thành lập vào ngày 31/12/2015 dựa trên ba trụ cột chính là',
        options: [
          'Quân sự, Kinh tế và Giáo dục.',
          'Chính trị, Quốc phòng và Khoa học công nghệ.',
          'An ninh, Thương mại và Ngoại giao.',
          'Chính trị - An ninh, Kinh tế và Văn hóa - Xã hội.',
        ],
        answer: 'D',
      },
      {
        stem: 'Điều kiện khách quan thuận lợi trực tiếp tạo nên thời cơ "ngàn năm có một" cho Cách mạng tháng Tám năm 1945 ở Việt Nam là',
        options: [
          'Quân phiệt Nhật đảo chính lật đổ Pháp ở Đông Dương (9/3/1945).',
          'Phát xít Nhật tuyên bố đầu hàng Đồng minh không điều kiện (15/8/1945).',
          'Phát xít Đức đầu hàng Đồng minh không điều kiện (9/5/1945).',
          'Quân Đồng minh bắt đầu đổ bộ vào giải giáp quân Nhật ở Đông Dương.',
        ],
        answer: 'B',
      },
      {
        stem: 'Bốn tỉnh giành chính quyền sớm nhất trong cuộc Tổng khởi nghĩa tháng Tám năm 1945 (ngày 18/8/1945) là',
        options: [
          'Hà Nội, Huế, Sài Gòn, Hải Phòng.',
          'Cao Bằng, Bắc Kạn, Lạng Sơn, Thái Nguyên.',
          'Bắc Giang, Hải Dương, Hà Tĩnh, Quảng Nam.',
          'Bắc Ninh, Nam Định, Nghệ An, Bình Định.',
        ],
        answer: 'C',
      },
      {
        stem: 'Địa danh nào được chọn làm nơi tổ chức Đại hội Quốc dân (16 – 17/8/1945) thông qua chủ trương Tổng khởi nghĩa và cử Ủy ban Dân tộc Giải phóng Việt Nam?',
        options: ['Pác Bó (Cao Bằng).', 'Định Hóa (Thái Nguyên).', 'Bắc Sơn (Lạng Sơn).', 'Tân Trào (Tuyên Quang).'],
        answer: 'D',
      },
      {
        stem: 'Thắng lợi của quân dân Việt Nam trong chiến dịch nào đã làm phá sản hoàn toàn chiến lược "đánh nhanh, thắng nhanh" của thực dân Pháp?',
        options: [
          'Chiến dịch Việt Bắc thu - đông năm 1947.',
          'Chiến dịch Biên giới thu - đông năm 1950.',
          'Chiến dịch Hòa Bình đông - xuân 1951 – 1952.',
          'Chiến dịch Tây Bắc thu - đông năm 1952.',
        ],
        answer: 'A',
      },
      {
        stem: 'Chiến dịch nào đã giúp quân đội nhân dân Việt Nam giành được thế chủ động trên chiến trường chính Bắc Bộ trong kháng chiến chống Pháp?',
        options: [
          'Chiến dịch Việt Bắc thu - đông năm 1947.',
          'Chiến dịch Thượng Lào xuân - hè năm 1953.',
          'Chiến dịch Biên giới thu - đông năm 1950.',
          'Chiến dịch Trung Du đầu năm 1951.',
        ],
        answer: 'C',
      },
      {
        stem: 'Chiến thắng Điện Biên Phủ (7/5/1954) có ý nghĩa quyết định trực tiếp đối với sự kiện lịch sử nào sau đây?',
        options: [
          'Mở đầu cuộc kháng chiến toàn quốc chống Pháp.',
          'Buộc Pháp kí Hiệp định Giơ-ne-vơ, chấm dứt chiến tranh xâm lược Đông Dương.',
          'Chấm dứt hoàn toàn sự chia cắt hai miền Nam – Bắc.',
          'Đánh dấu Mỹ trực tiếp đưa quân viễn chinh vào miền Nam.',
        ],
        answer: 'B',
      },
      {
        stem: 'Phong trào nào đã chuyển cách mạng miền Nam Việt Nam từ thế giữ gìn lực lượng sang thế tiến công (1959 – 1960)?',
        options: [
          'Phong trào "Đồng khởi".',
          'Phong trào "Thi đua Ấp Bắc, giết giặc lập công".',
          'Phong trào "Tìm Mỹ mà đánh, lùng ngụy mà diệt".',
          'Phong trào "Ba sẵn sàng".',
        ],
        answer: 'A',
      },
      {
        stem: 'Chiến thắng nào của quân dân miền Nam (1/1963) chứng tỏ khả năng đánh bại chiến lược "Chiến tranh đặc biệt" của Mỹ?',
        options: ['Chiến thắng Vạn Tường.', 'Chiến thắng Bình Giã.', 'Chiến thắng Ấp Bắc.', 'Chiến thắng Ba Gia.'],
        answer: 'C',
      },
      {
        stem: 'Sự kiện nào buộc chính quyền Mỹ phải tuyên bố "phi Mỹ hóa" chiến tranh xâm lược và chấp nhận ngồi vào bàn đàm phán ở Pa-ri (1968)?',
        options: [
          'Chiến thắng Vạn Tường (8/1965).',
          'Cuộc Tổng tiến công và nổi dậy Xuân Mậu Thân năm 1968.',
          'Cuộc Tiến công chiến lược năm 1972.',
          'Trận "Điện Biên Phủ trên không" cuối năm 1972.',
        ],
        answer: 'B',
      },
      {
        stem: 'Trận "Điện Biên Phủ trên không" kéo dài 12 ngày đêm cuối tháng 12/1972 ở miền Bắc đã buộc Mỹ phải',
        options: [
          'rút toàn bộ cố vấn quân sự khỏi miền Nam từ năm 1969.',
          'chuyển sang chiến lược "Chiến tranh cục bộ".',
          'ngừng viện trợ kinh tế cho chính quyền Sài Gòn ngay lập tức.',
          'kí Hiệp định Pa-ri (27/1/1973) về chấm dứt chiến tranh, lập lại hòa bình ở Việt Nam.',
        ],
        answer: 'D',
      },
      {
        stem: 'Cuộc Tổng tiến công và nổi dậy Xuân năm 1975 được mở màn bằng chiến dịch nào sau đây?',
        options: [
          'Chiến dịch Huế - Đà Nẵng.',
          'Chiến dịch Đường 14 - Phước Long.',
          'Chiến dịch Tây Nguyên.',
          'Chiến dịch Hồ Chí Minh.',
        ],
        answer: 'C',
      },
      {
        stem: 'Đường lối Đổi mới toàn diện đất nước ở Việt Nam được khởi xướng từ Đại hội đại biểu toàn quốc lần thứ mấy của Đảng Cộng sản Việt Nam?',
        options: [
          'Đại hội lần thứ V (3/1982).',
          'Đại hội lần thứ VI (12/1986).',
          'Đại hội lần thứ VII (6/1991).',
          'Đại hội lần thứ VIII (6/1996).',
        ],
        answer: 'B',
      },
      {
        stem: 'Trong đường lối Đổi mới từ năm 1986, Đảng Cộng sản Việt Nam xác định trọng tâm của công cuộc Đổi mới là lĩnh vực nào?',
        options: ['Đổi mới văn hóa - xã hội.', 'Đổi mới tổ chức bộ máy nhà nước.', 'Đổi mới quốc phòng - an ninh.', 'Đổi mới kinh tế.'],
        answer: 'D',
      },
      {
        stem: 'Sự kiện đối ngoại quan trọng nào đánh dấu Việt Nam hội nhập sâu rộng vào nền thương mại toàn cầu đầu thế kỉ XXI?',
        options: [
          'Gia nhập Tổ chức Thương mại Thế giới (WTO) năm 2007.',
          'Gia nhập Hội đồng Tương trợ Kinh tế (SEV) năm 1978.',
          'Thiết lập quan hệ ngoại giao với Liên Xô năm 1950.',
          'Tham gia Phong trào Không liên kết năm 1976.',
        ],
        answer: 'A',
      },
    ],
    tfTitle: 'PHẦN II. Câu trắc nghiệm đúng sai (4,0 điểm)',
    tfNote: 'Thí sinh trả lời từ câu 1 đến câu 4. Trong mỗi ý a), b), c), d) ở mỗi câu, thí sinh chọn đúng hoặc sai (1,0 điểm/câu).',
    tfPointsEach: '1,0',
    tf: [
      {
        stem: `Đọc đoạn tư liệu sau đây:<br/><i>"Mục tiêu của Liên hợp quốc là duy trì hòa bình và an ninh quốc tế; phát triển mối quan hệ hữu nghị giữa các dân tộc dựa trên sự tôn trọng nguyên tắc bình đẳng và tự quyết của các dân tộc; thực hiện sự hợp tác quốc tế trong việc giải quyết các vấn đề quốc tế về kinh tế, xã hội, văn hóa và nhân đạo..."</i> (Trích Điều 1, Hiến chương Liên hợp quốc, 1945).`,
        statements: [
          'Mục tiêu hàng đầu của Liên hợp quốc là duy trì hòa bình và an ninh quốc tế.',
          'Liên hợp quốc hoạt động dựa trên nguyên tắc bình đẳng chủ quyền giữa tất cả các quốc gia thành viên.',
          'Hội đồng Bảo an Liên hợp quốc có 5 ủy viên thường trực gồm Mỹ, Nga, Anh, Pháp và Đức.',
          'Việt Nam từng hai lần đảm nhiệm vai trò Ủy viên không thường trực Hội đồng Bảo an Liên hợp quốc (nhiệm kì 2008 – 2009 và 2020 – 2021).',
        ],
        answer: 'ĐĐSĐ',
        explanation: 'a) Đúng; b) Đúng; c) Sai (5 ủy viên thường trực là Nga, Mỹ, Anh, Pháp, Trung Quốc); d) Đúng.',
      },
      {
        stem: `Cho bảng niên biểu một số mốc phát triển của ASEAN:<br/><table border="1" style="border-collapse:collapse;width:100%;margin:6px 0"><tr><th>Thời gian</th><th>Sự kiện lịch sử</th></tr><tr><td>8/8/1967</td><td>5 nước sáng lập kí Tuyên bố Băng Cốc, thành lập ASEAN</td></tr><tr><td>24/2/1976</td><td>Kí Hiệp ước Thân thiện và Hợp tác ở Đông Nam Á (Hiệp ước Ba-li)</td></tr><tr><td>28/7/1995</td><td>Việt Nam chính thức gia nhập ASEAN</td></tr><tr><td>1999</td><td>Cam-pu-chia gia nhập, hoàn thành ý tưởng ASEAN 10</td></tr><tr><td>31/12/2015</td><td>Cộng đồng ASEAN chính thức được thành lập</td></tr></table>`,
        statements: [
          'Giai đoạn 1967 – 1976 là thời kì ASEAN khởi đầu, củng cố tổ chức và bước đầu giải quyết bất đồng khu vực.',
          'Sau khi Cộng đồng ASEAN thành lập (2015), tất cả các nước thành viên sử dụng chung một đồng tiền duy nhất.',
          'Việc Việt Nam gia nhập ASEAN (1995) đã đẩy nhanh quá trình kết nạp Lào, Mi-an-ma và Cam-pu-chia để xây dựng ASEAN 10.',
          'Sự mở rộng từ ASEAN 5 lên ASEAN 10 diễn ra thuận lợi trong bối cảnh Chiến tranh lạnh chấm dứt và vấn đề Cam-pu-chia được giải quyết.',
        ],
        answer: 'ĐSĐĐ',
        explanation: 'a) Đúng; b) Sai (ASEAN không có đồng tiền chung); c) Đúng; d) Đúng.',
      },
      {
        stem: `Đọc đoạn tư liệu sau đây:<br/><i>"Pháp chạy, Nhật hàng, vua Bảo Đại thoái vị. Dân ta đã đánh đổ các xiềng xích thực dân gần 100 năm nay để gây dựng nên nước Việt Nam độc lập. Dân ta lại đánh đổ chế độ quân chủ mấy mươi thế kỉ mà lập nên chế độ Dân chủ Cộng hòa."</i> (Hồ Chí Minh, <i>Tuyên ngôn Độc lập</i>, ngày 2/9/1945).`,
        statements: [
          'Đoạn trích khẳng định thắng lợi của Cách mạng tháng Tám năm 1945 đã chấm dứt đồng thời ách thống trị thực dân và chế độ quân chủ chuyên chế ở Việt Nam.',
          'Cách mạng tháng Tám năm 1945 giành thắng lợi chủ yếu bằng đấu tranh nghị trường, không sử dụng lực lượng vũ trang.',
          'Nước Việt Nam Dân chủ Cộng hòa ra đời là nhà nước dân chủ nhân dân đầu tiên ở khu vực Đông Nam Á.',
          'Tuyên ngôn Độc lập ngày 2/9/1945 được Chủ tịch Hồ Chí Minh đọc tại Chiến khu Việt Bắc trước khi giành chính quyền ở Hà Nội.',
        ],
        answer: 'ĐSĐS',
        explanation: 'a) Đúng; b) Sai (kết hợp đấu tranh chính trị với đấu tranh vũ trang); c) Đúng; d) Sai (đọc tại Quảng trường Ba Đình, Hà Nội sau khi giành chính quyền tại Hà Nội ngày 19/8/1945).',
      },
      {
        stem: `Đọc đoạn tư liệu sau đây:<br/><i>"Đổi mới không phải là thay đổi mục tiêu xã hội chủ nghĩa mà là làm cho mục tiêu ấy được thực hiện có hiệu quả bằng những quan niệm đúng đắn về chủ nghĩa xã hội, những hình thức, bước đi và biện pháp thích hợp... Trước hết là đổi mới tư duy kinh tế, xóa bỏ cơ chế tập trung quan liêu bao cấp, phát triển nền kinh tế nhiều thành phần."</i> (Tổng hợp từ Văn kiện Đại hội VI năm 1986 và Đại hội VII năm 1991 của Đảng).`,
        statements: [
          'Trong giai đoạn 1986 – 1995, Việt Nam vẫn phải nhập khẩu lương thực hằng năm và chưa thoát khỏi khủng hoảng kinh tế - xã hội.',
          'Công cuộc Đổi mới ở Việt Nam được tiến hành toàn diện và đồng bộ, nhưng kiên định mục tiêu độc lập dân tộc và chủ nghĩa xã hội.',
          'Xóa bỏ cơ chế tập trung quan liêu bao cấp là một bước ngoặt quan trọng để giải phóng sức sản xuất xã hội.',
          'Thành tựu của công cuộc Đổi mới từ năm 1986 đến nay đã nâng cao rõ rệt đời sống nhân dân, vị thế và uy tín quốc tế của Việt Nam.',
        ],
        answer: 'SĐĐĐ',
        explanation: 'a) Sai (từ năm 1989 Việt Nam đã xuất khẩu gạo và đến năm 1995–1996 cơ bản thoát khỏi khủng hoảng kinh tế - xã hội); b) Đúng; c) Đúng; d) Đúng.',
      },
    ],
  }),

  // ---------------------------------------------------------------------------
  // 4. ĐỊA LÍ 12 — VỊ TRÍ ĐỊA LÍ, TỰ NHIÊN & KINH TẾ VIỆT NAM (MOET 2025)
  // ---------------------------------------------------------------------------
  buildCommunityExam({
    slug: 'de-kiem-tra-dia-li-12-vi-tri-dia-li-va-tu-nhien-viet-nam-a1111111-1111-4111-8111-111111111110',
    title: 'Đề luyện tập Địa lí 12 — Vị trí địa lí, Tự nhiên & Kinh tế Việt Nam',
    subject: 'dia-li',
    grade: 12,
    author: 'Cô Yến Nhi',
    copies: 33,
    durationMinutes: 50,
    examStandard: 'Chuẩn TN THPT 2025 (28 câu · QĐ 764/BGDĐT)',
    departmentLine: 'BỘ ĐỀ ÔN TẬP THAM KHẢO',
    schoolLine: 'BIÊN SOẠN: CÔ YẾN NHI',
    examHeading: 'ĐỀ LUYỆN TẬP THEO CẤU TRÚC TN THPT 2025',
    subjectGradeLine: 'Môn: Địa lí – Lớp 12',
    code: '401',
    numbering: 'restart',
    mcTitle: 'PHẦN I. Câu trắc nghiệm nhiều phương án lựa chọn (4,5 điểm)',
    mcNote: 'Thí sinh trả lời từ câu 1 đến câu 18. Mỗi câu hỏi thí sinh chỉ chọn một phương án (0,25 điểm/câu).',
    mcPointsEach: '0,25',
    mc: [
      {
        stem: 'Phần đất liền lãnh thổ Việt Nam nằm hoàn toàn trong múi giờ nào theo giờ quốc tế GMT?',
        options: ['Múi giờ số 5.', 'Múi giờ số 6.', 'Múi giờ số 7.', 'Múi giờ số 8.'],
        answer: 'C',
      },
      {
        stem: 'Điểm cực Bắc trên đất liền của nước ta (vĩ độ 23°23\'B) thuộc địa phận tỉnh nào sau đây?',
        options: ['Hà Giang.', 'Cao Bằng.', 'Lào Cai.', 'Điện Biên.'],
        answer: 'A',
      },
      {
        stem: 'Theo Luật Biển Việt Nam năm 2012, vùng biển nước ta bao gồm 5 bộ phận là',
        options: [
          'vịnh biển, lãnh hải, vùng ven bờ, đặc quyền kinh tế và thềm lục địa.',
          'nội thủy, bãi triều, tiếp giáp lãnh hải, đặc quyền kinh tế và vùng biển quốc tế.',
          'nội thủy, lãnh hải, đảo ven bờ, quần đảo xa bờ và thềm lục địa.',
          'nội thủy, lãnh hải, vùng tiếp giáp lãnh hải, vùng đặc quyền kinh tế và thềm lục địa.',
        ],
        answer: 'D',
      },
      {
        stem: 'Nhờ nằm hoàn toàn trong vùng nội chí tuyến bán cầu Bắc nên nước ta có đặc điểm khí hậu nổi bật nào?',
        options: [
          'Có bốn mùa rõ rệt trên toàn bộ lãnh thổ từ Bắc vào Nam.',
          'Nhận được lượng bức xạ Mặt Trời lớn, cán cân bức xạ dương quanh năm và hai lần Mặt Trời lên thiên đỉnh.',
          'Lượng mưa phân bố đều quanh năm ở tất cả các vùng miền.',
          'Không chịu tác động của các cơn bão nhiệt đới từ Biển Đông.',
        ],
        answer: 'B',
      },
      {
        stem: 'Nguyên nhân chủ yếu tạo nên mùa đông lạnh ở miền Bắc nước ta là do tác động của',
        options: ['gió mùa Đông Bắc.', 'gió mùa Tây Nam.', 'Tín phong bán cầu Bắc.', 'dòng biển lạnh ven bờ.'],
        answer: 'A',
      },
      {
        stem: 'Vào đầu mùa hạ, gió Tây Nam từ Bắc Ấn Độ Dương vượt qua dãy Trường Sơn gây ra hiệu ứng phơn khô nóng rõ rệt nhất ở khu vực nào?',
        options: ['Đồng bằng sông Cửu Long.', 'Đông Nam Bộ.', 'Bắc Trung Bộ và phần nam Tây Bắc.', 'Khu vực Đông Bắc.'],
        answer: 'C',
      },
      {
        stem: 'Trong điều kiện khí hậu nhiệt đới ẩm gió mùa ở vùng đồi núi nước ta, quá trình hình thành đất đặc trưng nhất là',
        options: ['quá trình phù sa hóa.', 'quá trình mặn hóa.', 'quá trình pốt-dôn hóa.', 'quá trình fe-ra-lít hóa.'],
        answer: 'D',
      },
      {
        stem: 'Ranh giới tự nhiên chủ yếu phân chia phần lãnh thổ phía Bắc và phần lãnh thổ phía Nam nước ta về mặt khí hậu là',
        options: ['dãy Hoàng Liên Sơn.', 'dãy Bạch Mã (khoảng vĩ tuyến 16°B).', 'dãy Hoành Sơn.', 'sông Tiền và sông Hậu.'],
        answer: 'B',
      },
      {
        stem: 'Đai ôn đới gió mùa trên núi (độ cao trên 2.600 m) ở nước ta chỉ xuất hiện tại khu vực nào sau đây?',
        options: ['Dãy Hoàng Liên Sơn.', 'Dãy Trường Sơn Nam.', 'Cao nguyên Lâm Viên.', 'Dãy Bạch Mã.'],
        answer: 'A',
      },
      {
        stem: 'Sự đối lập về mùa mưa và mùa khô giữa khu vực Tây Nguyên với vùng đồng bằng ven biển Nam Trung Bộ là biểu hiện của sự phân hóa thiên nhiên theo',
        options: ['chiều Bắc – Nam.', 'độ cao địa hình.', 'chiều Đông – Tây.', 'vĩ độ địa lí.'],
        answer: 'C',
      },
      {
        stem: 'Về quy mô dân số (năm 2023 đạt khoảng 100,3 triệu người), Việt Nam đứng thứ mấy trong khu vực Đông Nam Á?',
        options: ['Thứ nhất.', 'Thứ hai.', 'Thứ tư.', 'Thứ ba.'],
        answer: 'D',
      },
      {
        stem: 'Vùng nào sau đây có mật độ dân số cao nhất cả nước ta?',
        options: ['Đông Nam Bộ.', 'Đồng bằng sông Hồng.', 'Đồng bằng sông Cửu Long.', 'Bắc Trung Bộ.'],
        answer: 'B',
      },
      {
        stem: 'Xu hướng chuyển dịch cơ cấu GDP theo ngành kinh tế của nước ta trong giai đoạn hiện nay là',
        options: [
          'giảm tỉ trọng nông nghiệp, lâm nghiệp và thủy sản; tăng tỉ trọng công nghiệp - xây dựng và dịch vụ.',
          'tăng mạnh tỉ trọng nông nghiệp, lâm nghiệp và thủy sản; giảm tỉ trọng dịch vụ.',
          'giữ nguyên tỉ trọng các khu vực kinh tế và tập trung vào khai khoáng.',
          'giảm tỉ trọng công nghiệp chế biến, chế tạo; tăng tỉ trọng khai thác tài nguyên thô.',
        ],
        answer: 'A',
      },
      {
        stem: 'Vùng sản xuất lương thực trọng điểm lớn nhất nước ta (đóng góp trên 50% sản lượng lúa cả nước) là',
        options: ['Đồng bằng sông Hồng.', 'Duyên hải Nam Trung Bộ.', 'Đồng bằng sông Cửu Long.', 'Đông Nam Bộ.'],
        answer: 'C',
      },
      {
        stem: 'Vùng chuyên canh cây cà phê có diện tích và sản lượng lớn nhất nước ta là',
        options: ['Trung du và miền núi Bắc Bộ.', 'Bắc Trung Bộ.', 'Đông Nam Bộ.', 'Tây Nguyên.'],
        answer: 'D',
      },
      {
        stem: 'Ngành công nghiệp nào sau đây có tốc độ tăng trưởng nhanh và đóng góp kim ngạch xuất khẩu dẫn đầu nước ta hiện nay?',
        options: [
          'Khai thác than đá.',
          'Sản xuất sản phẩm điện tử, máy vi tính.',
          'Sản xuất xi măng.',
          'Chế biến gỗ gia dụng.',
        ],
        answer: 'B',
      },
      {
        stem: 'Thế mạnh nổi bật hàng đầu trong phát triển nông nghiệp và năng lượng của vùng Trung du và miền núi Bắc Bộ là',
        options: [
          'lúa gạo xuất khẩu và điện gió ngoài khơi.',
          'cao su, điều và nhiệt điện khí.',
          'cây công nghiệp có nguồn gốc cận nhiệt – ôn đới (chè) và thủy điện.',
          'nuôi tôm công nghiệp và khai thác dầu khí.',
        ],
        answer: 'C',
      },
      {
        stem: 'Vùng kinh tế dẫn đầu cả nước về quy mô GRDP, giá trị sản xuất công nghiệp và thu hút vốn đầu tư trực tiếp nước ngoài (FDI) là',
        options: ['Đông Nam Bộ.', 'Đồng bằng sông Cửu Long.', 'Tây Nguyên.', 'Bắc Trung Bộ.'],
        answer: 'A',
      },
    ],
    tfTitle: 'PHẦN II. Câu trắc nghiệm đúng sai (4,0 điểm)',
    tfNote: 'Thí sinh trả lời từ câu 1 đến câu 4. Trong mỗi ý a), b), c), d) ở mỗi câu, thí sinh chọn đúng hoặc sai (1,0 điểm/câu).',
    tfPointsEach: '1,0',
    tf: [
      {
        stem: `Cho bảng số liệu khí hậu tại hai trạm khí tượng tiêu biểu của nước ta:<br/><table border="1" style="border-collapse:collapse;width:100%;margin:6px 0"><tr><th>Trạm khí tượng</th><th>Nhiệt độ TB năm (°C)</th><th>Nhiệt độ tháng lạnh nhất (°C)</th><th>Nhiệt độ tháng nóng nhất (°C)</th><th>Lượng mưa TB năm (mm)</th></tr><tr><td>Hà Nội (Láng)</td><td>23,5</td><td>16,4 (Tháng 1)</td><td>29,8 (Tháng 7)</td><td>1.676</td></tr><tr><td>TP. Hồ Chí Minh (Tân Sơn Nhất)</td><td>27,1</td><td>25,7 (Tháng 12)</td><td>28,9 (Tháng 4)</td><td>1.931</td></tr></table>`,
        statements: [
          'Nhiệt độ trung bình năm của TP. Hồ Chí Minh cao hơn Hà Nội do nằm gần Xích đạo hơn và không chịu tác động của gió mùa Đông Bắc.',
          'Biên độ nhiệt độ trung bình năm của TP. Hồ Chí Minh lớn hơn biên độ nhiệt độ năm của Hà Nội.',
          'Hà Nội có mùa đông lạnh (có tháng nhiệt độ trung bình dưới 18°C), đặc trưng của miền khí hậu phía Bắc.',
          'Cả hai trạm đều có tổng lượng mưa năm trên 1.500 mm, thể hiện rõ tính chất ẩm của khí hậu nhiệt đới ẩm gió mùa.',
        ],
        answer: 'ĐSĐĐ',
        explanation: 'a) Đúng; b) Sai (biên độ nhiệt Hà Nội 13,4°C > TP.HCM 3,2°C); c) Đúng; d) Đúng.',
      },
      {
        stem: `Cho thông tin sau về dân số nước ta năm 2023 (Tổng cục Thống kê):<br/><i>"Quy mô dân số Việt Nam đạt khoảng 100,3 triệu người; tỉ lệ dân thành thị đạt 38,1%, tăng liên tục trong hơn một thập kỉ qua. Cơ cấu dân số theo tuổi vẫn đang trong thời kì cơ cấu dân số vàng nhưng tốc độ già hóa diễn ra nhanh, tỉ trọng nhóm dân số từ 65 tuổi trở lên đã tăng lên khoảng 9,0%."</i>`,
        statements: [
          'Hiện nay, phần lớn dân số nước ta vẫn đang sinh sống ở khu vực thành thị.',
          'Thời kì cơ cấu dân số vàng tạo thuận lợi lớn về nguồn lao động dồi dào cho phát triển kinh tế.',
          'Quá trình đô thị hóa gắn liền với công nghiệp hóa làm tăng tỉ lệ dân thành thị ở nước ta.',
          'Tốc độ già hóa dân số nhanh hoàn toàn không đặt ra áp lực nào đối với hệ thống an sinh xã hội và y tế.',
        ],
        answer: 'SĐĐS',
        explanation: 'a) Sai (dân thành thị 38,1%, phần lớn ~61,9% vẫn ở nông thôn); b) Đúng; c) Đúng; d) Sai (già hóa dân số tạo áp lực lớn cho y tế, hưu trí và an sinh xã hội).',
      },
      {
        stem: `Cho bảng số liệu về sản xuất lúa của cả nước và Đồng bằng sông Cửu Long năm 2023:<br/><table border="1" style="border-collapse:collapse;width:100%;margin:6px 0"><tr><th>Khu vực</th><th>Diện tích gieo trồng (triệu ha)</th><th>Sản lượng lúa (triệu tấn)</th></tr><tr><td>Cả nước</td><td>7,12</td><td>43,5</td></tr><tr><td>Đồng bằng sông Cửu Long</td><td>3,83</td><td>24,2</td></tr></table>`,
        statements: [
          'Năm 2023, Đồng bằng sông Cửu Long chiếm trên 50% cả về diện tích gieo trồng và sản lượng lúa của cả nước.',
          'Năng suất lúa bình quân của Đồng bằng sông Cửu Long năm 2023 cao hơn mức bình quân của cả nước.',
          'Điều kiện tự nhiên thuận lợi duy nhất giúp Đồng bằng sông Cửu Long trồng lúa là đất fe-ra-lít trên đá badan.',
          'Biến đổi khí hậu, nước biển dâng và xâm nhập mặn là những thách thức lớn đối với sản xuất lúa ở Đồng bằng sông Cửu Long hiện nay.',
        ],
        answer: 'ĐĐSĐ',
        explanation: 'a) Đúng (diện tích ~53,8%, sản lượng ~55,6%); b) Đúng (ĐBSCL ~63,2 tạ/ha > cả nước 61,1 tạ/ha); c) Sai (ĐBSCL có đất phù sa ngọt màu mỡ, không phải đất feralit đá badan); d) Đúng.',
      },
      {
        stem: `Cho bảng số liệu trị giá xuất khẩu, nhập khẩu hàng hóa của nước ta giai đoạn 2018 – 2023 (đơn vị: tỉ USD):<br/><table border="1" style="border-collapse:collapse;width:100%;margin:6px 0"><tr><th>Chỉ tiêu</th><th>Năm 2018</th><th>Năm 2020</th><th>Năm 2023</th></tr><tr><td>Trị giá xuất khẩu</td><td>243,7</td><td>282,6</td><td>354,7</td></tr><tr><td>Trị giá nhập khẩu</td><td>236,9</td><td>262,7</td><td>326,4</td></tr></table>`,
        statements: [
          'Giai đoạn 2018 – 2023, nước ta liên tục duy trì trạng thái xuất siêu hàng hóa.',
          'Năm 2023, tổng trị giá xuất nhập khẩu hàng hóa của nước ta giảm xuống dưới 600 tỉ USD.',
          'Đông Nam Bộ và Đồng bằng sông Hồng là hai vùng đóng góp tỉ trọng lớn nhất vào kim ngạch xuất khẩu của cả nước.',
          'Cán cân xuất nhập khẩu của nước ta năm 2023 tăng gấp hơn 5 lần so với năm 2018.',
        ],
        answer: 'ĐSĐS',
        explanation: 'a) Đúng (2018: +6,8; 2020: +19,9; 2023: +28,3 tỉ USD); b) Sai (tổng 2023 là 681,1 tỉ USD); c) Đúng; d) Sai (28,3 / 6,8 ≈ 4,16 lần, chưa tới 5 lần).',
      },
    ],
    shortTitle: 'PHẦN III. Câu trắc nghiệm trả lời ngắn (1,5 điểm)',
    shortNote: 'Thí sinh trả lời từ câu 1 đến câu 6 (0,25 điểm/câu).',
    shortPointsEach: '0,25',
    short: [
      {
        stem: 'Tại trạm khí tượng Láng (Hà Nội), nhiệt độ trung bình tháng nóng nhất (tháng 7) là 29,8°C và nhiệt độ trung bình tháng lạnh nhất (tháng 1) là 16,4°C. Tính biên độ nhiệt độ trung bình năm của trạm khí tượng này (đơn vị: °C, làm tròn đến một chữ số thập phân).',
        answer: '13,4',
        explanation: '29,8 − 16,4 = 13,4°C',
      },
      {
        stem: 'Năm 2023, Việt Nam có diện tích tự nhiên khoảng 331.344 km² và số dân trung bình là 100.309.200 người. Tính mật độ dân số trung bình của nước ta năm 2023 (đơn vị: người/km², làm tròn kết quả đến hàng đơn vị).',
        answer: '303',
        explanation: '100.309.200 / 331.344 ≈ 302,73 → 303 người/km²',
      },
      {
        stem: 'Năm 2023, trị giá xuất khẩu hàng hóa của nước ta đạt 354,7 tỉ USD và trị giá nhập khẩu hàng hóa đạt 326,4 tỉ USD. Tính cán cân xuất nhập khẩu hàng hóa của nước ta năm 2023 (đơn vị: tỉ USD, làm tròn đến một chữ số thập phân).',
        answer: '28,3',
        explanation: '354,7 − 326,4 = 28,3 tỉ USD',
      },
      {
        stem: 'Năm 2023, tổng sản phẩm trong nước (GDP) theo giá hiện hành của nước ta đạt 10.221,8 nghìn tỉ đồng, trong đó khu vực dịch vụ đạt 4.348,4 nghìn tỉ đồng. Tính tỉ trọng của khu vực dịch vụ trong cơ cấu GDP năm 2023 (đơn vị: %, làm tròn kết quả đến một chữ số thập phân).',
        answer: '42,5',
        explanation: '(4.348,4 / 10.221,8) × 100% ≈ 42,54% → 42,5%',
      },
      {
        stem: 'Năm 2023, diện tích gieo trồng lúa của cả nước đạt 7.119,3 nghìn ha và sản lượng lúa đạt 43.497,7 nghìn tấn. Tính năng suất lúa bình quân của nước ta năm 2023 (đơn vị: tạ/ha, làm tròn kết quả đến một chữ số thập phân).',
        answer: '61,1',
        explanation: '(43.497,7 × 10) / 7.119,3 ≈ 61,098 → 61,1 tạ/ha',
      },
      {
        stem: 'Năm 2023, tỉ suất sinh thô của nước ta là 14,2‰ và tỉ suất tử thô là 5,7‰. Tính tỉ suất gia tăng dân số tự nhiên của nước ta năm 2023 (đơn vị: %, làm tròn kết quả đến hai chữ số thập phân).',
        answer: '0,85',
        explanation: '(14,2 − 5,7) / 10 = 0,85%',
      },
    ],
  }),

  // ---------------------------------------------------------------------------
  // 5. GDKT&PL 12 — TĂNG TRƯỞNG KINH TẾ, HỘI NHẬP & PHÁP LUẬT (MOET 2025)
  // ---------------------------------------------------------------------------
  buildCommunityExam({
    slug: 'de-kiem-tra-gdktpl-12-tang-truong-kinh-te-va-hoi-nhap-quoc-te-a1111111-1111-4111-8111-111111111128',
    title: 'Đề luyện tập GDKT&PL 12 — Tăng trưởng kinh tế, Hội nhập & Pháp luật',
    subject: 'gdktpl',
    grade: 12,
    author: 'Thầy Thành Đạt',
    copies: 44,
    durationMinutes: 50,
    examStandard: 'Chuẩn TN THPT 2025 (28 câu · QĐ 764/BGDĐT)',
    departmentLine: 'BỘ ĐỀ ÔN TẬP THAM KHẢO',
    schoolLine: 'BIÊN SOẠN: THẦY THÀNH ĐẠT',
    examHeading: 'ĐỀ LUYỆN TẬP THEO CẤU TRÚC TN THPT 2025',
    subjectGradeLine: 'Môn: Giáo dục kinh tế và pháp luật – Lớp 12',
    code: '501',
    numbering: 'restart',
    mcTitle: 'PHẦN I. Câu trắc nghiệm nhiều phương án lựa chọn (6,0 điểm)',
    mcNote: 'Thí sinh trả lời từ câu 1 đến câu 24. Mỗi câu hỏi thí sinh chỉ chọn một phương án (0,25 điểm/câu).',
    mcPointsEach: '0,25',
    mc: [
      {
        stem: 'Sự gia tăng về quy mô sản lượng của nền kinh tế trong một thời kì nhất định so với thời kì gốc được gọi là',
        options: ['chuyển dịch cơ cấu kinh tế.', 'hội nhập kinh tế.', 'tăng trưởng kinh tế.', 'công nghiệp hóa.'],
        answer: 'C',
      },
      {
        stem: 'Chỉ tiêu phản ánh tổng giá trị bằng tiền của tất cả các hàng hóa và dịch vụ cuối cùng được sản xuất ra trên phạm vi lãnh thổ một quốc gia trong một thời kì nhất định là',
        options: ['Tổng sản phẩm quốc nội (GDP).', 'Tổng thu nhập quốc dân (GNI).', 'Chỉ số phát triển con người (HDI).', 'Hệ số bất bình đẳng thu nhập (Gini).'],
        answer: 'A',
      },
      {
        stem: 'Nội dung nào sau đây thể hiện đúng mối quan hệ giữa tăng trưởng kinh tế và phát triển kinh tế?',
        options: [
          'Tăng trưởng kinh tế đồng nhất hoàn toàn với phát triển kinh tế.',
          'Phát triển kinh tế chỉ cần chú trọng tăng GDP, không cần quan tâm tiến bộ xã hội.',
          'Quốc gia có thể phát triển kinh tế bền vững mà không cần tăng trưởng kinh tế.',
          'Phát triển kinh tế bao hàm tăng trưởng kinh tế gắn với chuyển dịch cơ cấu kinh tế hợp lí và tiến bộ xã hội.',
        ],
        answer: 'D',
      },
      {
        stem: 'Chỉ số phát triển con người (HDI) được tổng hợp dựa trên ba tiêu chí cơ bản nào sau đây?',
        options: [
          'GDP, tỉ lệ xuất khẩu và tỉ lệ lạm phát.',
          'Sức khỏe (tuổi thọ trung bình), giáo dục (số năm đi học) và mức sống (GNI bình quân đầu người).',
          'Mật độ dân số, tỉ lệ đô thị hóa và diện tích rừng.',
          'Thu ngân sách, dự trữ ngoại hối và nợ công.',
        ],
        answer: 'B',
      },
      {
        stem: 'Quá trình một quốc gia thực hiện gắn kết nền kinh tế của mình với nền kinh tế các quốc gia khác trên cơ sở chia sẻ lợi ích và tuân thủ quy định chung gọi là',
        options: ['hội nhập kinh tế quốc tế.', 'độc quyền thị trường.', 'bảo hộ mậu dịch tuyệt đối.', 'kinh tế tự cung tự cấp.'],
        answer: 'A',
      },
      {
        stem: 'Xét theo phạm vi chủ thể tham gia, việc Việt Nam và Nhật Bản kí kết Hiệp định Đối tác Kinh tế (VJEPA) thuộc hình thức hội nhập kinh tế quốc tế nào?',
        options: ['Hội nhập toàn cầu.', 'Hội nhập đa phương khu vực.', 'Liên minh tiền tệ.', 'Hội nhập song phương.'],
        answer: 'D',
      },
      {
        stem: 'Hiệp định Thương mại tự do giữa Việt Nam và Liên minh châu Âu được viết tắt là',
        options: ['CPTPP.', 'EVFTA.', 'RCEP.', 'AFTA.'],
        answer: 'B',
      },
      {
        stem: 'Trong các cấp độ hội nhập kinh tế quốc tế, cấp độ mà các nước thành viên xóa bỏ thuế quan cho nhau nhưng vẫn giữ chính sách thuế quan riêng đối với các nước ngoài khối là',
        options: ['Liên minh kinh tế.', 'Liên minh thuế quan.', 'Khu vực mậu dịch tự do (FTA).', 'Thị trường chung.'],
        answer: 'C',
      },
      {
        stem: 'Loại hình bảo hiểm nào do Nhà nước tổ chức thực hiện nhằm bảo đảm thay thế hoặc bù đắp một phần thu nhập của người lao động khi họ bị giảm hoặc mất thu nhập do ốm đau, thai sản, tai nạn lao động, hết tuổi lao động?',
        options: ['Bảo hiểm thương mại.', 'Bảo hiểm tài sản.', 'Bảo hiểm trách nhiệm dân sự.', 'Bảo hiểm xã hội.'],
        answer: 'D',
      },
      {
        stem: 'Chính sách nào sau đây thuộc hệ thống an sinh xã hội ở nước ta nhằm hỗ trợ đột xuất hoặc thường xuyên cho những người có hoàn cảnh đặc biệt khó khăn, người khuyết tật nặng, trẻ em mồ côi?',
        options: ['Chính sách trợ giúp xã hội.', 'Chính sách bảo hiểm thương mại.', 'Chính sách thuế xuất nhập khẩu.', 'Chính sách tín dụng tiêu dùng.'],
        answer: 'A',
      },
      {
        stem: 'Loại hình bảo hiểm giúp người lao động được hưởng trợ cấp, tư vấn giới thiệu việc làm và hỗ trợ học nghề khi bị chấm dứt hợp đồng lao động là',
        options: ['Bảo hiểm y tế.', 'Bảo hiểm nhân thọ.', 'Bảo hiểm thất nghiệp.', 'Bảo hiểm tai nạn cá nhân.'],
        answer: 'C',
      },
      {
        stem: 'Bước đầu tiên cần thực hiện trong quy trình lập một bản kế hoạch kinh doanh là gì?',
        options: [
          'Đánh giá rủi ro và lập phương án dự phòng.',
          'Xác định định hướng, ý tưởng kinh doanh.',
          'Tính toán lợi nhuận ròng sau thuế.',
          'Tuyển dụng toàn bộ nhân sự và mở rộng chi nhánh.',
        ],
        answer: 'B',
      },
      {
        stem: 'Khi phân tích các điều kiện thực hiện ý tưởng kinh doanh theo mô hình SWOT, chữ "O" (Opportunities) biểu thị yếu tố nào?',
        options: ['Điểm mạnh nội tại.', 'Cơ hội từ môi trường bên ngoài.', 'Điểm yếu nội tại.', 'Thách thức từ đối thủ cạnh tranh.'],
        answer: 'B',
      },
      {
        stem: 'Trong quản lí thu, chi của gia đình, nguyên tắc quan trọng giúp bảo đảm cân đối tài chính bền vững là',
        options: [
          'chi tiêu trước rồi mới tính toán nguồn thu.',
          'dùng toàn bộ thu nhập cho các khoản chi giải trí không thiết yếu.',
          'vay nợ tiêu dùng tối đa để nâng cao mức sống tức thời.',
          'xây dựng kế hoạch chi tiêu trong khả năng nguồn thu, ưu tiên khoản thiết yếu và dành tỉ lệ tiết kiệm dự phòng.',
        ],
        answer: 'D',
      },
      {
        stem: 'Doanh nghiệp X sản xuất hàng hóa đúng chất lượng công bố, tạo việc làm ổn định cho người lao động và tạo ra lợi nhuận hợp pháp là đang thực hiện hình thức trách nhiệm xã hội nào?',
        options: ['Trách nhiệm kinh tế.', 'Trách nhiệm nhân văn.', 'Trách nhiệm bảo vệ di sản.', 'Trách nhiệm đối ngoại.'],
        answer: 'A',
      },
      {
        stem: 'Việc một doanh nghiệp chủ động trích một phần lợi nhuận xây dựng cầu dân sinh và trao học bổng cho học sinh nghèo vùng cao thể hiện hình thức trách nhiệm xã hội nào?',
        options: ['Trách nhiệm pháp lí.', 'Trách nhiệm kinh tế.', 'Trách nhiệm nhân văn (từ thiện).', 'Trách nhiệm hành chính.'],
        answer: 'C',
      },
      {
        stem: 'Việc doanh nghiệp tuân thủ nghiêm quy định về xử lí nước thải, đóng đầy đủ bảo hiểm xã hội và nộp thuế đúng hạn thuộc hình thức trách nhiệm xã hội nào?',
        options: ['Trách nhiệm nhân văn.', 'Trách nhiệm đạo đức tự nguyện.', 'Trách nhiệm văn hóa.', 'Trách nhiệm pháp lí.'],
        answer: 'D',
      },
      {
        stem: 'Theo quy định của Hiến pháp và pháp luật Việt Nam, công dân có quyền tự do kinh doanh trong những ngành, nghề mà',
        options: [
          'công dân tự ý lựa chọn không cần đăng kí.',
          'pháp luật không cấm.',
          'không phải kê khai và nộp thuế cho Nhà nước.',
          'chỉ giới hạn trong lĩnh vực nông nghiệp.',
        ],
        answer: 'B',
      },
      {
        stem: 'Theo Bộ luật Dân sự năm 2015, quyền sở hữu tài sản của công dân bao gồm ba quyền năng cụ thể nào sau đây?',
        options: [
          'Quyền mua bán, quyền cho vay và quyền thế chấp.',
          'Quyền quản lí, quyền thừa kế và quyền khiếu nại.',
          'Quyền chiếm hữu, quyền sử dụng và quyền định đoạt.',
          'Quyền khai thác, quyền định giá và quyền trưng dụng.',
        ],
        answer: 'C',
      },
      {
        stem: 'Hành vi nào sau đây thể hiện công dân thực hiện đúng nghĩa vụ về thuế?',
        options: [
          'Kê khai doanh thu trung thực và nộp đủ tiền thuế đúng thời hạn quy định.',
          'Lập hai hệ thống sổ sách kế toán để giảm số thuế thu nhập doanh nghiệp phải nộp.',
          'Không xuất hóa đơn bán hàng nhằm trốn thuế giá trị gia tăng.',
          'Cố tình chậm nộp thuế kéo dài dù đã có thông báo đôn đốc của cơ quan thuế.',
        ],
        answer: 'A',
      },
      {
        stem: 'Trong quan hệ hôn nhân và gia đình, việc vợ chồng cùng nhau bàn bạc, quyết định việc mua sắm tài sản lớn và chăm sóc, giáo dục con cái thể hiện quyền bình đẳng về',
        options: ['chính trị và bầu cử.', 'nhân thân và tài sản.', 'kinh doanh và nộp thuế.', 'khiếu nại và tố cáo.'],
        answer: 'B',
      },
      {
        stem: 'Theo quy định của pháp luật, công dân thực hiện quyền học tập <b>không</b> bao gồm nội dung nào sau đây?',
        options: [
          'Học thường xuyên, học suốt đời.',
          'Học bất cứ ngành, nghề nào phù hợp với năng lực và điều kiện của bản thân.',
          'Được đối xử bình đẳng về cơ hội học tập.',
          'Tự ý nghỉ học không lí do và làm giả bằng cấp để đi xin việc.',
        ],
        answer: 'D',
      },
      {
        stem: 'Theo Công ước Liên hợp quốc về Luật Biển năm 1982 (UNCLOS 1982), chiều rộng vùng đặc quyền kinh tế của quốc gia ven biển được tính từ đường cơ sở ra phía biển là',
        options: ['200 hải lí.', '12 hải lí.', '24 hải lí.', '350 hải lí.'],
        answer: 'A',
      },
      {
        stem: 'Nguyên tắc cơ bản nào của pháp luật quốc tế yêu cầu các quốc gia không được dùng vũ lực hoặc đe dọa dùng vũ lực để giải quyết tranh chấp mà phải giải quyết bằng biện pháp hòa bình?',
        options: [
          'Nguyên tắc bảo hộ thương mại.',
          'Nguyên tắc ưu đãi thuế quan phổ cập.',
          'Nguyên tắc hòa bình giải quyết các tranh chấp quốc tế.',
          'Nguyên tắc tự do lưu chuyển lao động.',
        ],
        answer: 'C',
      },
    ],
    tfTitle: 'PHẦN II. Câu trắc nghiệm đúng sai (4,0 điểm)',
    tfNote: 'Thí sinh trả lời từ câu 1 đến câu 4. Trong mỗi ý a), b), c), d) ở mỗi câu, thí sinh chọn đúng hoặc sai (1,0 điểm/câu).',
    tfPointsEach: '1,0',
    tf: [
      {
        stem: `Đọc thông tin sau:<br/><i>"Giai đoạn 2021 – 2025, tỉnh K đạt tốc độ tăng trưởng GRDP bình quân 8,5%/năm. Cơ cấu kinh tế chuyển dịch mạnh theo hướng tăng tỉ trọng công nghiệp công nghệ cao và du lịch xanh. Cùng với tăng trưởng, tỉnh trích ngân sách xây dựng 12 trường học đạt chuẩn ở vùng sâu, hỗ trợ thẻ bảo hiểm y tế miễn phí cho 100% hộ nghèo và cận nghèo, giúp tỉ lệ hộ nghèo đa chiều giảm từ 6,2% xuống còn 1,8%."</i>`,
        statements: [
          'Tốc độ tăng trưởng GRDP 8,5%/năm của tỉnh K là một chỉ tiêu phản ánh tăng trưởng kinh tế.',
          'Chính sách đầu tư trường học vùng sâu và hỗ trợ bảo hiểm y tế cho hộ nghèo thể hiện tăng trưởng kinh tế gắn với tiến bộ xã hội và an sinh xã hội.',
          'Việc chuyển dịch sang công nghiệp công nghệ cao và du lịch xanh chứng tỏ tỉnh K đang đẩy mạnh mô hình tăng trưởng chỉ dựa vào khai thác tài nguyên thô.',
          'Giảm tỉ lệ hộ nghèo đa chiều từ 6,2% xuống 1,8% góp phần nâng cao chất lượng phát triển kinh tế bền vững của tỉnh K.',
        ],
        answer: 'ĐĐSĐ',
        explanation: 'a) Đúng; b) Đúng; c) Sai (công nghệ cao và du lịch xanh là chuyển dịch theo chiều sâu, bền vững); d) Đúng.',
      },
      {
        stem: `Đọc tình huống sau:<br/><i>"Công ty chế biến cà phê M tại Đắk Lắk tận dụng ưu đãi thuế suất 0% từ Hiệp định EVFTA để đẩy mạnh xuất khẩu sang thị trường Đức và Pháp. Để đáp ứng tiêu chuẩn khắt khe của châu Âu, công ty đầu tư dây chuyền truy xuất nguồn gốc, áp dụng quy trình canh tác hữu cơ không gây mất rừng và kí hợp đồng bao tiêu ổn định cho 300 hộ nông dân. Tuy nhiên, một xưởng gia công nhỏ liên kết với công ty lại bị phát hiện xả nước rửa cà phê chưa qua xử lí ra suối."</i>`,
        statements: [
          'Việc công ty M xuất khẩu cà phê hưởng thuế suất 0% theo EVFTA là biểu hiện của hội nhập kinh tế quốc tế.',
          'Hội nhập kinh tế quốc tế chỉ mang lại thuận lợi về thuế suất mà không đặt ra bất kì tiêu chuẩn kĩ thuật hay môi trường nào cho doanh nghiệp.',
          'Đầu tư sản xuất hữu cơ và bao tiêu nông sản cho nông dân thể hiện công ty M thực hiện tốt trách nhiệm kinh tế và trách nhiệm đạo đức của doanh nghiệp.',
          'Hành vi xả nước thải chưa qua xử lí ra suối của xưởng gia công nhỏ chỉ vi phạm đạo đức kinh doanh chứ không vi phạm trách nhiệm pháp lí.',
        ],
        answer: 'ĐSĐS',
        explanation: 'a) Đúng; b) Sai (EVFTA có các tiêu chuẩn rất cao về xuất xứ, môi trường, phát triển bền vững); c) Đúng; d) Sai (xả thải chưa qua xử lí vi phạm trực tiếp Luật Bảo vệ môi trường — trách nhiệm pháp lí).',
      },
      {
        stem: `Đọc tình huống sau:<br/><i>"Chị H làm nhân viên kế toán có hợp đồng lao động không xác định thời hạn tại công ty T và đã tham gia đầy đủ BHXH, BHYT, BHTN được 4 năm. Đầu năm 2025, công ty thu hẹp quy mô khiến chị H bị chấm dứt hợp đồng lao động. Sau đó chị H đến trung tâm dịch vụ việc làm nộp hồ sơ hưởng trợ cấp thất nghiệp, đồng thời tiếp tục tham gia BHYT hộ gia đình và BHXH tự nguyện trong thời gian tìm việc mới."</i>`,
        statements: [
          'Trong thời gian làm việc theo hợp đồng lao động không xác định thời hạn tại công ty T, chị H không thuộc diện phải tham gia BHXH bắt buộc.',
          'Chị H có quyền nộp hồ sơ đề nghị hưởng trợ cấp thất nghiệp và được tư vấn, giới thiệu việc làm từ quỹ Bảo hiểm thất nghiệp.',
          'Việc chị H chủ động tham gia BHYT hộ gia đình và BHXH tự nguyện giúp bảo vệ quyền lợi chăm sóc sức khỏe và tích lũy thời gian hưởng lương hưu sau này.',
          'Hệ thống bảo hiểm xã hội và bảo hiểm y tế do Nhà nước tổ chức hoạt động không vì mục đích lợi nhuận.',
        ],
        answer: 'SĐĐĐ',
        explanation: 'a) Sai (hợp đồng không xác định thời hạn thuộc đối tượng tham gia BHXH bắt buộc); b) Đúng; c) Đúng; d) Đúng.',
      },
      {
        stem: `Đọc tình huống sau:<br/><i>"Anh P dự định mở cửa hàng kinh doanh đặc sản vùng miền kết hợp bán trực tuyến. Trước khi khai trương, anh P lập bản kế hoạch kinh doanh chi tiết gồm phân tích thị trường, vốn đầu tư, dự báo doanh thu và phương án phòng ngừa rủi ro vận chuyển. Anh P đã đăng kí hộ kinh doanh tại cơ quan có thẩm quyền nhưng lại dự định không khai báo doanh thu bán hàng trên sàn thương mại điện tử để giảm tiền thuế phải nộp."</i>`,
        statements: [
          'Việc anh P lập kế hoạch kinh doanh và đăng kí hộ kinh doanh hợp pháp là thể hiện quyền tự do kinh doanh đúng quy định pháp luật.',
          'Doanh thu bán hàng qua sàn thương mại điện tử được miễn hoàn toàn nghĩa vụ kê khai thuế nên ý định của anh P là hợp pháp.',
          'Nghĩa vụ nộp thuế chỉ áp dụng đối với doanh nghiệp nhà nước, không áp dụng đối với hộ kinh doanh cá thể.',
          'Nếu anh P cố tình che giấu doanh thu để không nộp thuế thì sẽ vi phạm nghĩa vụ nộp thuế và phải chịu trách nhiệm pháp lí.',
        ],
        answer: 'ĐSSĐ',
        explanation: 'a) Đúng; b) Sai (doanh thu thương mại điện tử phải kê khai, nộp thuế theo quy định); c) Sai (hộ kinh doanh có doanh thu vượt ngưỡng quy định đều phải nộp thuế); d) Đúng.',
      },
    ],
  }),

  // ---------------------------------------------------------------------------
  // 6. TIN HỌC 12 — AI, MẠNG MÁY TÍNH, HTML5 & CSS (MOET 2025 · 28 CÂU)
  // ---------------------------------------------------------------------------
  buildCommunityExam({
    slug: 'de-kiem-tra-tin-hoc-12-tri-tue-nhan-tao-mang-may-tinh-html-a1111111-1111-4111-8111-111111111129',
    title: 'Đề luyện tập Tin học 12 — AI, Mạng máy tính, HTML5 & CSS',
    subject: 'tin-hoc',
    grade: 12,
    author: 'Thầy Duy Khánh',
    copies: 62,
    durationMinutes: 50,
    examStandard: 'Chuẩn TN THPT 2025 (28 câu · QĐ 764/BGDĐT)',
    departmentLine: 'BỘ ĐỀ ÔN TẬP THAM KHẢO',
    schoolLine: 'BIÊN SOẠN: THẦY DUY KHÁNH',
    examHeading: 'ĐỀ LUYỆN TẬP THEO CẤU TRÚC TN THPT 2025',
    subjectGradeLine: 'Môn: Tin học – Lớp 12',
    code: '601',
    numbering: 'restart',
    mcTitle: 'PHẦN I. Câu trắc nghiệm nhiều phương án lựa chọn (6,0 điểm)',
    mcNote: 'Thí sinh trả lời từ câu 1 đến câu 24. Mỗi câu hỏi thí sinh chỉ chọn một phương án (0,25 điểm/câu).',
    mcPointsEach: '0,25',
    mc: [
      {
        stem: 'Khả năng nào sau đây <b>không</b> thuộc nhóm năm đặc trưng cơ bản của Trí tuệ nhân tạo (AI)?',
        options: [
          'Khả năng học từ dữ liệu.',
          'Khả năng suy luận và giải quyết vấn đề.',
          'Khả năng hiểu ngôn ngữ tự nhiên.',
          'Khả năng tự tổng hợp năng lượng sinh học như cơ thể sống.',
        ],
        answer: 'D',
      },
      {
        stem: 'Hệ thống nhận dạng khuôn mặt mở khóa điện thoại hay hệ thống gợi ý phim ảnh trên nền tảng trực tuyến thuộc loại Trí tuệ nhân tạo nào?',
        options: [
          'Trí tuệ nhân tạo tổng quát (AGI).',
          'Trí tuệ nhân tạo hẹp (AI yếu — Narrow AI).',
          'Siêu trí tuệ nhân tạo (ASI).',
          'Trí tuệ sinh học tự nhiên.',
        ],
        answer: 'B',
      },
      {
        stem: 'Ứng dụng nào sau đây thể hiện rõ vai trò của Trí tuệ nhân tạo trong lĩnh vực y tế?',
        options: [
          'Hỗ trợ phân tích ảnh chụp X-quang, MRI để phát hiện sớm dấu hiệu khối u.',
          'Thay thế hoàn toàn trách nhiệm pháp lí của bác sĩ điều trị.',
          'Lưu trữ hồ sơ giấy trong kho bệnh viện.',
          'Kéo cáp mạng LAN giữa các phòng khám.',
        ],
        answer: 'A',
      },
      {
        stem: 'Nguy cơ nào sau đây là một cảnh báo đáng lo ngại khi công nghệ AI tạo sinh (Generative AI) phát triển nhanh mà thiếu kiểm soát?',
        options: [
          'Làm giảm tốc độ truyền tín hiệu cáp quang.',
          'Khiến trình duyệt web không thể đọc được mã HTML5.',
          'Tạo ra nội dung giả mạo (deepfake), tin giả và xâm phạm quyền riêng tư, bản quyền.',
          'Làm tăng dung lượng vật lí của ổ cứng SSD.',
        ],
        answer: 'C',
      },
      {
        stem: 'Thiết bị mạng nào hoạt động ở tầng liên kết dữ liệu, sử dụng địa chỉ MAC để chuyển tiếp khung dữ liệu đúng tới cổng đích trong mạng LAN, giúp giảm xung đột tín hiệu?',
        options: ['Hub.', 'Switch (Bộ chuyển mạch).', 'Modem.', 'Repeater.'],
        answer: 'B',
      },
      {
        stem: 'Chức năng chính của thiết bị Router (Bộ định tuyến) trong hệ thống mạng là gì?',
        options: [
          'Chỉ khuếch đại tín hiệu điện trên một đoạn cáp xoắn đôi.',
          'Chuyển đổi trực tiếp mã HTML thành giao diện đồ họa.',
          'Phát tán tín hiệu giống nhau tới tất cả các cổng kết nối.',
          'Kết nối các mạng khác nhau và tìm đường dẫn tối ưu để chuyển gói tin dựa trên địa chỉ IP.',
        ],
        answer: 'D',
      },
      {
        stem: 'Thiết bị nào cho phép các thiết bị di động như điện thoại thông minh, máy tính xách tay kết nối không dây (Wi-Fi) vào mạng cục bộ LAN?',
        options: ['Card mạng có dây NIC.', 'Cáp xoắn đôi UTP.', 'Access Point (Điểm truy cập không dây).', 'Cổng RJ45.'],
        answer: 'C',
      },
      {
        stem: 'Trong bộ giao thức TCP/IP, nhiệm vụ chính của giao thức TCP là gì?',
        options: [
          'Đảm bảo truyền dữ liệu tin cậy theo thứ tự, kiểm tra lỗi và yêu cầu truyền lại gói tin bị mất.',
          'Gán địa chỉ vật lí MAC cố định cho card mạng tại nhà máy.',
          'Phân giải tên miền thành địa chỉ IP tương ứng.',
          'Định dạng màu sắc và phông chữ cho trang web.',
        ],
        answer: 'A',
      },
      {
        stem: 'Địa chỉ nào sau đây là một địa chỉ IPv4 hợp lệ?',
        options: ['<code>192.168.300.1</code>', '<code>192.168.1.25</code>', '<code>256.10.0.5</code>', '<code>172.16.4</code>'],
        answer: 'B',
      },
      {
        stem: 'Hệ thống nào trên Internet đảm nhiệm việc chuyển đổi tên miền dễ nhớ (ví dụ <code>moet.gov.vn</code>) thành địa chỉ IP số để máy tính kết nối?',
        options: ['FTP.', 'SMTP.', 'DNS.', 'DHCP.'],
        answer: 'C',
      },
      {
        stem: 'Hành vi nào sau đây thể hiện ứng xử nhân văn và tuân thủ đạo đức trong không gian mạng?',
        options: [
          'Chia sẻ tin đồn chưa kiểm chứng để thu hút lượt tương tác.',
          'Đăng tải hình ảnh riêng tư của bạn học khi chưa được sự đồng ý.',
          'Sao chép toàn bộ bài viết của người khác và ghi tên mình làm tác giả.',
          'Kiểm chứng nguồn tin, trích dẫn rõ tác giả và giao tiếp lịch sự, tôn trọng người khác.',
        ],
        answer: 'D',
      },
      {
        stem: 'Giao tiếp qua không gian mạng có ưu điểm nổi bật nào sau đây so với giao tiếp trực tiếp truyền thống?',
        options: [
          'Xóa bỏ rào cản khoảng cách địa lí, tiết kiệm thời gian và dễ dàng lưu trữ lịch sử trao đổi.',
          'Luôn truyền tải trọn vẹn sắc thái giọng nói và ngôn ngữ cơ thể ở mọi hình thức nhắn tin.',
          'Không bao giờ xảy ra rủi ro lộ lọt thông tin cá nhân.',
          'Không cần sử dụng thiết bị điện tử hay hạ tầng viễn thông.',
        ],
        answer: 'A',
      },
      {
        stem: 'Trong tài liệu HTML5, khai báo nào được đặt ở dòng đầu tiên để trình duyệt nhận biết trang web tuân theo chuẩn HTML5?',
        options: [
          '<code>&lt;html5&gt;</code>',
          '<code>&lt;meta charset="HTML5"&gt;</code>',
          '<code>&lt;!DOCTYPE html&gt;</code>',
          '<code>&lt;head version="5"&gt;</code>',
        ],
        answer: 'C',
      },
      {
        stem: 'Thẻ HTML nào dùng để tạo một siêu liên kết (hyperlink) dẫn tới trang web khác?',
        options: [
          '<code>&lt;a href="https://example.com"&gt;Truy cập&lt;/a&gt;</code>',
          '<code>&lt;link src="https://example.com"&gt;Truy cập&lt;/link&gt;</code>',
          '<code>&lt;url href="https://example.com"&gt;Truy cập&lt;/url&gt;</code>',
          '<code>&lt;nav src="https://example.com"&gt;Truy cập&lt;/nav&gt;</code>',
        ],
        answer: 'A',
      },
      {
        stem: 'Để chèn hình ảnh <code>logo.png</code> vào trang web kèm văn bản thay thế khi ảnh không tải được, cú pháp HTML5 đúng là',
        options: [
          '<code>&lt;image href="logo.png" title="Logo trường"&gt;</code>',
          '<code>&lt;img link="logo.png" text="Logo trường"&gt;</code>',
          '<code>&lt;pic src="logo.png" alt="Logo trường"&gt;</code>',
          '<code>&lt;img src="logo.png" alt="Logo trường"&gt;</code>',
        ],
        answer: 'D',
      },
      {
        stem: 'Trong bảng HTML (<code>&lt;table&gt;</code>), để gộp 3 ô liên tiếp trên cùng một hàng thành một ô duy nhất, ta sử dụng thuộc tính nào cho thẻ <code>&lt;td&gt;</code> hoặc <code>&lt;th&gt;</code>?',
        options: ['<code>rowspan="3"</code>', '<code>colspan="3"</code>', '<code>merge="3"</code>', '<code>span="3"</code>'],
        answer: 'B',
      },
      {
        stem: 'Để tạo danh sách có thứ tự đánh số tự động (1, 2, 3...) trong HTML5, ta sử dụng cặp thẻ bao ngoài nào?',
        options: ['<code>&lt;ol&gt;...&lt;/ol&gt;</code>', '<code>&lt;ul&gt;...&lt;/ul&gt;</code>', '<code>&lt;dl&gt;...&lt;/dl&gt;</code>', '<code>&lt;list&gt;...&lt;/list&gt;</code>'],
        answer: 'A',
      },
      {
        stem: 'Trong biểu mẫu HTML (<code>&lt;form&gt;</code>), để tạo nhóm nút chọn tròn mà người dùng chỉ được chọn duy nhất một phương án (ví dụ giới tính Nam/Nữ), các thẻ <code>&lt;input&gt;</code> cần có',
        options: [
          '<code>type="checkbox"</code> và giá trị thuộc tính <code>id</code> giống nhau.',
          '<code>type="radio"</code> và giá trị thuộc tính <code>name</code> khác nhau.',
          '<code>type="radio"</code> và cùng một giá trị thuộc tính <code>name</code>.',
          '<code>type="text"</code> và cùng một thuộc tính <code>value</code>.',
        ],
        answer: 'C',
      },
      {
        stem: 'Nhóm thẻ ngữ nghĩa (semantic tags) nào sau đây trong HTML5 giúp mô tả rõ cấu trúc phần đầu trang, thanh điều hướng và chân trang?',
        options: [
          '<code>&lt;div&gt;</code>, <code>&lt;span&gt;</code>, <code>&lt;b&gt;</code>',
          '<code>&lt;top&gt;</code>, <code>&lt;menu-bar&gt;</code>, <code>&lt;bottom&gt;</code>',
          '<code>&lt;h1&gt;</code>, <code>&lt;br&gt;</code>, <code>&lt;hr&gt;</code>',
          '<code>&lt;header&gt;</code>, <code>&lt;nav&gt;</code>, <code>&lt;footer&gt;</code>',
        ],
        answer: 'D',
      },
      {
        stem: 'Để liên kết tệp định kiểu CSS ngoài mang tên <code>style.css</code> vào trang HTML bên trong phần tử <code>&lt;head&gt;</code>, câu lệnh nào sau đây là đúng?',
        options: [
          '<code>&lt;style src="style.css"&gt;&lt;/style&gt;</code>',
          '<code>&lt;link rel="stylesheet" href="style.css"&gt;</code>',
          '<code>&lt;css href="style.css"&gt;</code>',
          '<code>&lt;script rel="stylesheet" src="style.css"&gt;&lt;/script&gt;</code>',
        ],
        answer: 'B',
      },
      {
        stem: 'Trong CSS, bộ chọn nào dùng để áp dụng định dạng cho tất cả các phần tử có thuộc tính <code>class="highlight"</code>?',
        options: ['<code>.highlight</code>', '<code>#highlight</code>', '<code>highlight</code>', '<code>*highlight</code>'],
        answer: 'A',
      },
      {
        stem: 'Xét thứ tự ưu tiên của các bộ chọn CSS áp dụng lên cùng một phần tử HTML (không dùng <code>!important</code>), thứ tự giảm dần độ ưu tiên đúng là',
        options: [
          'Bộ chọn phần tử &gt; Bộ chọn lớp (<code>.class</code>) &gt; Bộ chọn định danh (<code>#id</code>) &gt; CSS nội tuyến (<code>style</code>).',
          'Bộ chọn lớp (<code>.class</code>) &gt; CSS nội tuyến &gt; Bộ chọn định danh (<code>#id</code>) &gt; Bộ chọn phần tử.',
          'Bộ chọn định danh (<code>#id</code>) &gt; CSS nội tuyến &gt; Bộ chọn phần tử &gt; Bộ chọn lớp (<code>.class</code>).',
          'CSS nội tuyến (<code>style</code>) &gt; Bộ chọn định danh (<code>#id</code>) &gt; Bộ chọn lớp (<code>.class</code>) &gt; Bộ chọn phần tử.',
        ],
        answer: 'D',
      },
      {
        stem: 'Trong CSS, quy tắc <code>a:hover { color: green; }</code> có tác dụng gì?',
        options: [
          'Đổi màu chữ tất cả liên kết đã từng được nhấp chuột thành màu xanh lá.',
          'Đổi màu chữ siêu liên kết thành màu xanh lá khi người dùng di chuyển con trỏ chuột lên trên nó.',
          'Ẩn siêu liên kết khi người dùng nhấn phím Enter.',
          'Chuyển nền toàn bộ trang web thành màu xanh lá.',
        ],
        answer: 'B',
      },
      {
        stem: 'Trong mô hình hộp CSS (Box Model), thứ tự các lớp đi từ bên trong ra bên ngoài của một phần tử là',
        options: [
          '<code>margin</code> → <code>border</code> → <code>padding</code> → <code>content</code>.',
          '<code>content</code> → <code>margin</code> → <code>border</code> → <code>padding</code>.',
          '<code>content</code> → <code>padding</code> → <code>border</code> → <code>margin</code>.',
          '<code>padding</code> → <code>content</code> → <code>margin</code> → <code>border</code>.',
        ],
        answer: 'C',
      },
    ],
    tfTitle: 'PHẦN II. Câu trắc nghiệm đúng sai (4,0 điểm)',
    tfNote: 'Thí sinh trả lời từ câu 1 đến câu 4. Trong mỗi ý a), b), c), d) ở mỗi câu, thí sinh chọn đúng hoặc sai (1,0 điểm/câu).',
    tfPointsEach: '1,0',
    tf: [
      {
        stem: `Một trường THPT thiết lập mạng LAN cho phòng thực hành gồm 30 máy tính để bàn nối dây qua một Switch 48 cổng, một máy in mạng dùng chung, một Access Point phát Wi-Fi cho giáo viên và một Router kết nối đường truyền cáp quang tới nhà cung cấp dịch vụ Internet (ISP). Các máy trong phòng được cấp địa chỉ IP thuộc dải <code>192.168.10.2</code> đến <code>192.168.10.50</code>.`,
        statements: [
          'Switch cho phép 30 máy tính bàn giao tiếp hiệu quả trong mạng LAN và giảm thiểu xung đột gói tin so với việc dùng Hub.',
          'Trong cùng một mạng LAN trên, có thể gán đồng thời địa chỉ <code>192.168.10.15</code> cho cả máy giáo viên và máy in mạng để dễ nhớ.',
          'Router đóng vai trò định tuyến lưu lượng giữa mạng LAN nội bộ của phòng thực hành với mạng Internet bên ngoài.',
          'Giáo viên có thể chia sẻ thư mục bài tập trên máy chủ phòng máy để 30 máy học sinh truy cập tải tài liệu mà không cần dùng USB.',
        ],
        answer: 'ĐSĐĐ',
        explanation: 'a) Đúng; b) Sai (hai thiết bị trong cùng mạng LAN không được trùng địa chỉ IP); c) Đúng; d) Đúng.',
      },
      {
        stem: `Cho đoạn mã HTML5 xây dựng biểu mẫu đăng kí Câu lạc bộ Tin học:<br/><pre style="background:#f4f4f5;padding:8px 10px;border-radius:4px;font-size:12px"><code>&lt;form action="/register" method="post"&gt;
  &lt;label for="hoten"&gt;Họ và tên:&lt;/label&gt;
  &lt;input type="text" id="hoten" name="hoten" required&gt;&lt;br&gt;
  &lt;input type="radio" id="web" name="ban" value="web"&gt;
  &lt;label for="web"&gt;Thiết kế Web&lt;/label&gt;
  &lt;input type="radio" id="ai" name="ban" value="ai"&gt;
  &lt;label for="ai"&gt;Trí tuệ nhân tạo&lt;/label&gt;&lt;br&gt;
  &lt;button type="submit"&gt;Gửi đăng kí&lt;/button&gt;
&lt;/form&gt;</code></pre>`,
        statements: [
          'Thuộc tính <code>required</code> ở ô nhập Họ và tên yêu cầu người dùng bắt buộc phải điền dữ liệu trước khi gửi biểu mẫu.',
          'Do hai nút chọn <code>radio</code> có cùng thuộc tính <code>name="ban"</code>, người dùng chỉ có thể chọn một trong hai ban là "Thiết kế Web" hoặc "Trí tuệ nhân tạo".',
          'Với <code>method="post"</code>, toàn bộ dữ liệu người dùng nhập sẽ luôn được nối trực tiếp công khai sau dấu <code>?</code> trên thanh địa chỉ URL.',
          'Khi người dùng nhấp chuột vào chữ "Thiết kế Web" trong thẻ <code>&lt;label for="web"&gt;</code>, nút radio có <code>id="web"</code> sẽ tự động được chọn.',
        ],
        answer: 'ĐĐSĐ',
        explanation: 'a) Đúng; b) Đúng; c) Sai (gắn lên URL sau dấu ? là hành vi của method="get", còn POST gửi trong thân gói tin HTTP); d) Đúng.',
      },
      {
        stem: `Cho đoạn mã HTML và CSS sau đây:<br/><pre style="background:#f4f4f5;padding:8px 10px;border-radius:4px;font-size:12px"><code>&lt;style&gt;
  #box { width: 200px; padding: 10px; border: 2px solid #333; margin: 15px; }
  .card { color: blue; }
  p { color: red; }
&lt;/style&gt;
&lt;div id="box"&gt;&lt;p class="card"&gt;Tin học 12&lt;/p&gt;&lt;/div&gt;</code></pre>`,
        statements: [
          'Dòng chữ "Tin học 12" sẽ hiển thị màu đỏ (<code>red</code>) vì quy tắc cho bộ chọn <code>p</code> được viết sau quy tắc <code>.card</code>.',
          'Với giá trị mặc định <code>box-sizing: content-box</code>, chiều rộng phần hộp nhìn thấy (gồm nội dung, <code>padding</code> và <code>border</code>) của <code>#box</code> bằng <code>224px</code>.',
          'Nếu bổ sung khai báo <code>box-sizing: border-box;</code> vào quy tắc <code>#box</code>, chiều rộng tính cả nội dung, <code>padding</code> và <code>border</code> sẽ cố định bằng <code>200px</code>.',
          'Thuộc tính <code>margin: 15px</code> tạo vùng đệm nằm bên trong đường viền <code>border</code> để ngăn cách viền với nội dung văn bản.',
        ],
        answer: 'SĐĐS',
        explanation: 'a) Sai (bộ chọn lớp .card có độ ưu tiên cao hơn phần tử p nên chữ màu xanh blue); b) Đúng (200 + 2×10 + 2×2 = 224px); c) Đúng; d) Sai (margin là khoảng lề bên ngoài đường viền border).',
      },
      {
        stem: `Một cơ sở dữ liệu quản lí kết quả học tập gồm hai bảng:<br/><code>HOCSINH(<u>MaHS</u>, HoTen, Lop)</code> và <code>DIEM(<u>MaHS, MonHoc</u>, DiemTB)</code>.<br/>Xét câu truy vấn SQL:<br/><pre style="background:#f4f4f5;padding:8px 10px;border-radius:4px;font-size:12px"><code>SELECT HOCSINH.HoTen, DIEM.DiemTB
FROM HOCSINH INNER JOIN DIEM ON HOCSINH.MaHS = DIEM.MaHS
WHERE DIEM.MonHoc = 'Tin học' AND DIEM.DiemTB &gt;= 8.0
ORDER BY DIEM.DiemTB DESC;</code></pre>`,
        statements: [
          'Thuộc tính <code>MaHS</code> trong bảng <code>DIEM</code> là khóa ngoài (Foreign Key) liên kết tới khóa chính <code>MaHS</code> của bảng <code>HOCSINH</code>.',
          'Bảng <code>DIEM</code> chỉ cần chọn duy nhất thuộc tính <code>MaHS</code> làm khóa chính thì vẫn lưu được điểm của nhiều môn học khác nhau cho cùng một học sinh.',
          'Câu truy vấn trên liệt kê họ tên và điểm trung bình môn Tin học của những học sinh đạt từ 8,0 điểm trở lên theo thứ tự điểm giảm dần.',
          'Nếu thay mệnh đề <code>ORDER BY DIEM.DiemTB DESC</code> bằng <code>GROUP BY DIEM.DiemTB</code> thì câu lệnh vẫn giữ nguyên kết quả sắp xếp giảm dần từng học sinh.',
        ],
        answer: 'ĐSĐS',
        explanation: 'a) Đúng; b) Sai (nếu chỉ có MaHS làm khóa chính thì không thể lặp MaHS cho nhiều môn, cần khóa chính tổ hợp (MaHS, MonHoc)); c) Đúng; d) Sai (GROUP BY dùng để gom nhóm tổng hợp, không thay thế ORDER BY DESC).',
      },
    ],
  }),

  // ---------------------------------------------------------------------------
  // 7. TIN HỌC 10 — BIỂU DIỄN THÔNG TIN & THUẬT TOÁN PYTHON (CV 7991 · 19 CÂU)
  // ---------------------------------------------------------------------------
  buildCommunityExam({
    slug: 'de-kiem-tra-tin-hoc-10-bieu-dien-thong-tin-va-thuat-toan-a1111111-1111-4111-8111-111111111111',
    title: 'Đề ôn tập Tin học 10 — Biểu diễn thông tin & Thuật toán Python',
    subject: 'tin-hoc',
    grade: 10,
    author: 'Thầy Việt Anh',
    copies: 67,
    durationMinutes: 45,
    examStandard: 'Chuẩn Công văn 7991/BGDĐT',
    departmentLine: 'BỘ ĐỀ ÔN TẬP THAM KHẢO',
    schoolLine: 'BIÊN SOẠN: THẦY VIỆT ANH',
    examHeading: 'ĐỀ ÔN TẬP THAM KHẢO HỌC KÌ II',
    subjectGradeLine: 'Môn: Tin học – Lớp 10',
    code: '102',
    numbering: 'continuous',
    mcTitle: 'PHẦN I. Câu trắc nghiệm nhiều phương án lựa chọn (3,0 điểm)',
    mcNote: 'Thí sinh trả lời từ câu 1 đến câu 12. Mỗi câu hỏi thí sinh chỉ chọn một phương án (0,25 điểm/câu).',
    mcPointsEach: '0,25',
    mc: [
      {
        stem: 'Trong hệ thống đơn vị đo dung lượng thông tin của máy tính, 1 byte tương ứng với bao nhiêu bit?',
        options: ['4 bit.', '8 bit.', '16 bit.', '10 bit.'],
        answer: 'B',
      },
      {
        stem: 'Số nhị phân <code>10110<sub>2</sub></code> có giá trị bằng bao nhiêu trong hệ thập phân?',
        options: ['18.', '20.', '24.', '22.'],
        answer: 'D',
      },
      {
        stem: 'Biểu diễn nhị phân của số nguyên dương <code>45<sub>10</sub></code> là',
        options: ['<code>101101<sub>2</sub></code>.', '<code>101011<sub>2</sub></code>.', '<code>110101<sub>2</sub></code>.', '<code>100111<sub>2</sub></code>.'],
        answer: 'A',
      },
      {
        stem: 'Bộ mã kí tự nào hiện nay được sử dụng phổ biến trên toàn cầu để biểu diễn văn bản tiếng Việt có dấu cũng như hầu hết các ngôn ngữ khác?',
        options: ['ASCII 7 bit.', 'BCD.', 'Unicode (UTF-8).', 'EBCDIC.'],
        answer: 'C',
      },
      {
        stem: 'Kết quả của phép cộng hai số nhị phân <code>1011<sub>2</sub> + 110<sub>2</sub></code> là',
        options: ['<code>10011<sub>2</sub></code>.', '<code>11001<sub>2</sub></code>.', '<code>10101<sub>2</sub></code>.', '<code>10001<sub>2</sub></code>.'],
        answer: 'D',
      },
      {
        stem: 'Dịch vụ cho phép người dùng lưu trữ tài liệu, chạy phần mềm trực tuyến thông qua Internet mà không cần đầu tư máy chủ riêng được gọi là',
        options: ['điện toán đám mây (Cloud Computing).', 'mạng ngang hàng cục bộ.', 'hệ điều hành thời gian thực.', 'bộ nhớ chỉ đọc ROM.'],
        answer: 'A',
      },
      {
        stem: 'Trong ngôn ngữ lập trình Python, tên biến nào sau đây là <b>hợp lệ</b>?',
        options: ['<code>10a_lop</code>', '<code>diem_tb</code>', '<code>for</code>', '<code>ho-ten</code>'],
        answer: 'B',
      },
      {
        stem: 'Trong Python, giá trị của hai biểu thức <code>17 // 5</code> và <code>17 % 5</code> lần lượt là',
        options: ['<code>3.4</code> và <code>2</code>.', '<code>2</code> và <code>3</code>.', '<code>3</code> và <code>2</code>.', '<code>3</code> và <code>0</code>.'],
        answer: 'C',
      },
      {
        stem: 'Trong Python, hàm <code>input()</code> luôn trả về dữ liệu thuộc kiểu nào sau đây?',
        options: ['Kiểu xâu kí tự (<code>str</code>).', 'Kiểu số nguyên (<code>int</code>).', 'Kiểu số thực (<code>float</code>).', 'Kiểu lôgic (<code>bool</code>).'],
        answer: 'A',
      },
      {
        stem: 'Trong Python, biểu thức <code>sum(range(2, 10, 3))</code> trả về giá trị bằng bao nhiêu?',
        options: ['10.', '12.', '18.', '15.'],
        answer: 'D',
      },
      {
        stem: 'Cho danh sách <code>a = [10, 20, 30, 40]</code>. Sau khi thực hiện lệnh <code>a.append(50)</code>, giá trị của <code>len(a)</code> và <code>a[2]</code> lần lượt là',
        options: ['<code>4</code> và <code>20</code>.', '<code>5</code> và <code>30</code>.', '<code>5</code> và <code>20</code>.', '<code>4</code> và <code>30</code>.'],
        answer: 'B',
      },
      {
        stem: 'Trong Python, từ khóa nào được sử dụng để bắt đầu phần định nghĩa một hàm mới?',
        options: ['<code>function</code>.', '<code>func</code>.', '<code>def</code>.', '<code>proc</code>.'],
        answer: 'C',
      },
    ],
    tfTitle: 'PHẦN II. Câu trắc nghiệm đúng sai (4,0 điểm)',
    tfNote: 'Thí sinh trả lời từ câu 13 đến câu 16. Trong mỗi ý a), b), c), d) ở mỗi câu, thí sinh chọn đúng hoặc sai (1,0 điểm/câu).',
    tfPointsEach: '1,0',
    tf: [
      {
        stem: 'Xét các khẳng định về biểu diễn thông tin trong máy tính điện tử:',
        statements: [
          'Số <code>25</code> trong hệ thập phân được biểu diễn ở hệ nhị phân là <code>11001<sub>2</sub></code>.',
          'Một ảnh màu hệ RGB chưa nén có kích thước <code>100 × 80</code> điểm ảnh, mỗi điểm ảnh dùng 24 bit (3 byte) sẽ có dung lượng lưu trữ là 24.000 byte.',
          'Bảng mã ASCII chuẩn 7 bit có thể biểu diễn trực tiếp đầy đủ tất cả các chữ cái tiếng Việt có dấu.',
          'Số hóa thông tin thành dãy bit giúp máy tính xử lí thống nhất, lưu trữ gọn nhẹ và sao chép nguyên vẹn dữ liệu.',
        ],
        answer: 'ĐĐSĐ',
        explanation: 'a) Đúng (16+8+1=25); b) Đúng (100×80×3 = 24.000 byte); c) Sai (ASCII 7 bit chỉ có 128 kí tự cơ bản không chứa tiếng Việt có dấu); d) Đúng.',
      },
      {
        stem: 'Xét các nhận định về an toàn thông tin và bản quyền trong môi trường số:',
        statements: [
          'Bật xác thực hai yếu tố (2FA) giúp tăng đáng kể mức độ bảo vệ tài khoản ngay cả khi mật khẩu bị lộ.',
          'Nhấp vào các đường liên kết lạ từ tin nhắn trúng thưởng để đăng nhập tài khoản ngân hàng là thói quen an toàn.',
          'Với mọi phần mềm nguồn mở, người dùng luôn có quyền xóa tên tác giả ban đầu và đăng kí bản quyền độc quyền cho riêng mình.',
          'Sao lưu dữ liệu định kì và cập nhật bản vá bảo mật hệ điều hành giúp giảm thiểu rủi ro mất dữ liệu do mã độc tống tiền (ransomware).',
        ],
        answer: 'ĐSSĐ',
        explanation: 'a) Đúng; b) Sai (đây là bẫy lừa đảo phishing); c) Sai (phần mềm nguồn mở vẫn có giấy phép như GPL yêu cầu ghi nhận tác giả và tuân thủ điều khoản phân phối); d) Đúng.',
      },
      {
        stem: `Cho đoạn chương trình Python sau:<br/><pre style="background:#f4f4f5;padding:8px 10px;border-radius:4px;font-size:12px"><code>a = [4, 7, 2, 9, 6]
s = 0
cnt = 0
for x in a:
    if x % 2 == 0:
        s += x
        cnt += 1
print(cnt, s)</code></pre>`,
        statements: [
          'Danh sách <code>a</code> có 5 phần tử và phần tử ở chỉ số <code>a[3]</code> mang giá trị <code>2</code>.',
          'Câu lệnh <code>if x % 2 == 0:</code> kiểm tra xem phần tử <code>x</code> có phải là số chẵn hay không.',
          'Khi chạy đoạn chương trình trên, màn hình in ra kết quả là <code>3 12</code>.',
          'Nếu thay điều kiện thành <code>if x % 2 != 0:</code> thì kết quả in ra màn hình sẽ là <code>2 16</code>.',
        ],
        answer: 'SĐĐĐ',
        explanation: 'a) Sai (a[0]=4, a[1]=7, a[2]=2, a[3]=9); b) Đúng; c) Đúng (các số chẵn 4, 2, 6 có tổng 12); d) Đúng (các số lẻ 7, 9 có tổng 16).',
      },
      {
        stem: `Cho định nghĩa hàm Python sau:<br/><pre style="background:#f4f4f5;padding:8px 10px;border-radius:4px;font-size:12px"><code>def f(n):
    t = 0
    while n &gt; 0:
        t += n % 10
        n //= 10
    return t</code></pre>`,
        statements: [
          'Hàm <code>f(n)</code> thực hiện tính tổng các chữ số của số nguyên dương <code>n</code>.',
          'Lời gọi <code>f(2025)</code> trả về kết quả bằng <code>9</code>.',
          'Khi gọi <code>f(2025)</code>, thân vòng lặp <code>while</code> được thực hiện đúng 5 lần.',
          'Nếu thay lệnh <code>n //= 10</code> bằng <code>n /= 10</code> thì lời gọi <code>f(2025)</code> vẫn dừng sau 4 lần lặp và trả về <code>9</code>.',
        ],
        answer: 'ĐĐSS',
        explanation: 'a) Đúng; b) Đúng (2+0+2+5=9); c) Sai (2025 có 4 chữ số nên lặp đúng 4 lần: 2025→202→20→2→0); d) Sai (phép chia thực / không làm n về 0 sau 4 bước và làm sai lệch phần dư).',
      },
    ],
    essayTitle: 'PHẦN III. Tự luận (3,0 điểm)',
    essayNote: 'Thí sinh trả lời từ câu 17 đến câu 19 (1,0 điểm/câu).',
    essay: [
      {
        stem: 'Chuyển đổi số nguyên dương <code>53<sub>10</sub></code> sang hệ nhị phân (trình bày các bước chia liên tiếp cho 2) và thực hiện phép cộng nhị phân <code>10110<sub>2</sub> + 1101<sub>2</sub></code>, kiểm tra lại kết quả trong hệ thập phân.',
        answer: '53₁₀ = 110101₂; 10110₂ + 1101₂ = 100011₂ (= 22 + 13 = 35₁₀).',
        points: '1,0',
        steps: [
          { text: 'Chia liên tiếp 53 cho 2 (53=26×2+1; 26=13×2+0; 13=6×2+1; 6=3×2+0; 3=1×2+1; 1=0×2+1), đọc ngược các số dư thu được 53₁₀ = 110101₂', points: '0,5' },
          { text: 'Đặt tính cộng nhị phân 10110₂ + 01101₂ = 100011₂ và kiểm chứng 22 + 13 = 35₁₀ = 32 + 2 + 1 = 100011₂', points: '0,5' },
        ],
      },
      {
        stem: 'Viết chương trình Python nhập vào một số nguyên dương <code>n</code> từ bàn phím, tính và in ra tổng các số nguyên trong đoạn <code>[1; n]</code> chia hết cho 3 nhưng không chia hết cho 5. Cho biết kết quả chạy thử khi <code>n = 15</code>.',
        answer: 'Đọc n = int(input()), duyệt i trong range(1, n + 1), nếu i % 3 == 0 and i % 5 != 0 thì cộng vào tổng s; với n = 15 kết quả bằng 30.',
        points: '1,0',
        steps: [
          { text: 'Nhập đúng dữ liệu số nguyên n = int(input()) và khởi tạo biến tổng s = 0', points: '0,25' },
          { text: 'Viết đúng vòng lặp for i in range(1, n + 1): kèm điều kiện if i % 3 == 0 and i % 5 != 0: s += i và in kết quả print(s)', points: '0,5' },
          { text: 'Xác định đúng kết quả kiểm thử với n = 15: các số thỏa mãn là 3, 6, 9, 12 nên tổng bằng 30', points: '0,25' },
        ],
      },
      {
        stem: 'Viết hàm Python <code>dem_nguyen_am(s)</code> nhận vào một xâu kí tự tiếng Anh <code>s</code> và trả về số lượng nguyên âm (<code>a, e, i, o, u</code>, không phân biệt chữ hoa hay chữ thường) xuất hiện trong xâu, sau đó viết lệnh nhập xâu từ bàn phím và gọi hàm in kết quả.',
        answer: 'Định nghĩa def dem_nguyen_am(s): đếm kí tự ch trong s.lower() thỏa mãn ch in "aeiou", trả về biến đếm; nhập xâu và in dem_nguyen_am(s).',
        points: '1,0',
        steps: [
          { text: 'Khai báo đúng tên hàm và tham số def dem_nguyen_am(s): với biến đếm khởi tạo bằng 0', points: '0,25' },
          { text: 'Duyệt từng kí tự trong xâu, chuẩn hóa hoa/thường (ch.lower() in "aeiou") để tăng biến đếm và trả về bằng lệnh return', points: '0,5' },
          { text: 'Viết đúng câu lệnh nhập xâu s = input() và gọi hàm print(dem_nguyen_am(s))', points: '0,25' },
        ],
      },
    ],
  }),

  // ---------------------------------------------------------------------------
  // 8. LỊCH SỬ VÀ ĐỊA LÍ 7 — PHÁT KIẾN ĐỊA LÍ & CHÂU ÂU (CV 7991 · 19 CÂU)
  // ---------------------------------------------------------------------------
  buildCommunityExam({
    slug: 'de-kiem-tra-lich-su-va-dia-li-7-phat-kien-dia-li-va-chau-au-a1111111-1111-4111-8111-111111111126',
    title: 'Đề ôn tập giữa kì I Lịch sử và Địa lí 7 — Phát kiến địa lí & Châu Âu',
    subject: 'lich-su-dia-li',
    grade: 7,
    author: 'Cô Kim Chi',
    copies: 47,
    durationMinutes: 60,
    examStandard: 'Chuẩn Công văn 7991/BGDĐT',
    departmentLine: 'BỘ ĐỀ ÔN TẬP THAM KHẢO',
    schoolLine: 'BIÊN SOẠN: CÔ KIM CHI',
    examHeading: 'ĐỀ ÔN TẬP THAM KHẢO GIỮA HỌC KÌ I',
    subjectGradeLine: 'Môn: Lịch sử và Địa lí – Lớp 7',
    code: '701',
    numbering: 'continuous',
    mcTitle: 'PHẦN I. Câu trắc nghiệm nhiều phương án lựa chọn (3,0 điểm)',
    mcNote: 'Thí sinh trả lời từ câu 1 đến câu 12 (6 câu Lịch sử, 6 câu Địa lí). Mỗi câu chọn một phương án (0,25 điểm/câu).',
    mcPointsEach: '0,25',
    mc: [
      {
        stem: 'Hai giai cấp cơ bản trong xã hội phong kiến Tây Âu thời trung đại là',
        options: [
          'chủ nô và nô lệ.',
          'tư sản và vô sản.',
          'lãnh chúa phong kiến và nông nô.',
          'địa chủ và tá điền.',
        ],
        answer: 'C',
      },
      {
        stem: 'Cư dân chủ yếu sinh sống và làm việc trong các thành thị trung đại Tây Âu (từ thế kỉ XI) là',
        options: [
          'thợ thủ công và thương nhân.',
          'lãnh chúa và hiệp sĩ.',
          'nông nô làm ruộng trong lãnh địa.',
          'quý tộc giáo hội.',
        ],
        answer: 'A',
      },
      {
        stem: 'Hai quốc gia đi tiên phong trong các cuộc phát kiến địa lí lớn cuối thế kỉ XV – đầu thế kỉ XVI là',
        options: [
          'Anh và Pháp.',
          'Đức và I-ta-li-a.',
          'Hà Lan và Nga.',
          'Bồ Đào Nha và Tây Ban Nha.',
        ],
        answer: 'D',
      },
      {
        stem: 'Nhà thám hiểm nào đã dẫn đầu đoàn thám hiểm vượt Đại Tây Dương và tìm ra châu Mỹ vào năm 1492?',
        options: ['B. Đi-a-xơ.', 'C. Cô-lôm-bô.', 'Va-xcô đơ Ga-ma.', 'Ph. Ma-gien-lăng.'],
        answer: 'B',
      },
      {
        stem: 'Phong trào Văn hóa Phục hưng ở Tây Âu (thế kỉ XIV – XVII) khởi nguồn từ quốc gia nào sau đây?',
        options: ['I-ta-li-a.', 'Tây Ban Nha.', 'Anh.', 'Pháp.'],
        answer: 'A',
      },
      {
        stem: 'Nhân vật lịch sử nào đã khởi xướng phong trào Cải cách tôn giáo ở Đức vào năm 1517?',
        options: ['Lê-ô-na đơ Vanh-xi.', 'U. Sếch-xpia.', 'N. Cô-péc-ních.', 'Mác-tin Lu-thơ.'],
        answer: 'D',
      },
      {
        stem: 'Ranh giới tự nhiên chủ yếu ngăn cách châu Âu với châu Á ở phía đông là dãy núi nào sau đây?',
        options: ['Dãy An-pơ.', 'Dãy U-ran.', 'Dãy Xcan-đi-na-vi.', 'Dãy Các-pát.'],
        answer: 'B',
      },
      {
        stem: 'Đồng bằng có diện tích rộng lớn nhất châu Âu (chiếm hơn 50% diện tích châu lục) là',
        options: ['đồng bằng Pháp.', 'đồng bằng hạ lưu Đa-nuýp.', 'đồng bằng Đông Âu.', 'đồng bằng Bắc Âu.'],
        answer: 'C',
      },
      {
        stem: 'Nhân tố tự nhiên nào làm cho khu vực ven biển Tây Âu có mùa đông ấm áp và lượng mưa dồi dào quanh năm?',
        options: [
          'Dòng biển nóng Bắc Đại Tây Dương và gió Tây ôn đới.',
          'Dòng biển lạnh và gió mùa Đông Bắc.',
          'Áp cao Xi-bia và gió Đông cực.',
          'Địa hình núi cao chắn gió từ phía nam.',
        ],
        answer: 'A',
      },
      {
        stem: 'Con sông dài nhất châu Âu (dài khoảng 3.530 km), chảy hoàn toàn trong lãnh thổ Nga và đổ ra biển Ca-xpi là',
        options: ['sông Rai-nơ.', 'sông Đa-nuýp.', 'sông Xen.', 'sông Von-ga.'],
        answer: 'D',
      },
      {
        stem: 'Đặc điểm nổi bật về cơ cấu dân số và đô thị hóa của châu Âu hiện nay là',
        options: [
          'dân số trẻ, tỉ lệ tăng tự nhiên cao, tỉ lệ dân thành thị dưới 30%.',
          'cơ cấu dân số già, tỉ suất gia tăng tự nhiên rất thấp và mức độ đô thị hóa cao (khoảng 75%).',
          'tỉ lệ người dưới 15 tuổi chiếm hơn 40% tổng số dân.',
          'phần lớn dân cư sinh sống phân tán ở khu vực miền núi.',
        ],
        answer: 'B',
      },
      {
        stem: 'Đồng tiền chung được sử dụng bởi nhiều quốc gia thành viên trong Liên minh châu Âu (EU) là',
        options: ['Đô la Mỹ (USD).', 'Bảng Anh (GBP).', 'Ơ-rô (Euro).', 'Yên Nhật (JPY).'],
        answer: 'C',
      },
    ],
    tfTitle: 'PHẦN II. Câu trắc nghiệm đúng sai (4,0 điểm)',
    tfNote: 'Thí sinh trả lời từ câu 13 đến câu 16 (2 câu Lịch sử, 2 câu Địa lí). Trong mỗi ý a), b), c), d), thí sinh chọn đúng hoặc sai (1,0 điểm/câu).',
    tfPointsEach: '1,0',
    tf: [
      {
        stem: `Cho bảng thông tin về các cuộc phát kiến địa lí lớn cuối thế kỉ XV – đầu thế kỉ XVI:<br/><table border="1" style="border-collapse:collapse;width:100%;margin:6px 0"><tr><th>Thời gian</th><th>Nhà thám hiểm</th><th>Kết quả tiêu biểu</th></tr><tr><td>1487</td><td>B. Đi-a-xơ</td><td>Đi vòng qua điểm cực nam châu Phi (mũi Hảo Vọng)</td></tr><tr><td>1492</td><td>C. Cô-lôm-bô</td><td>Vượt Đại Tây Dương, tìm ra châu Mỹ</td></tr><tr><td>1498</td><td>Va-xcô đơ Ga-ma</td><td>Cập bến Ca-li-cút (Ấn Độ) bằng đường biển</td></tr><tr><td>1519 – 1522</td><td>Đoàn Ph. Ma-gien-lăng</td><td>Thực hiện chuyến đi vòng quanh thế giới bằng đường biển đầu tiên</td></tr></table>`,
        statements: [
          'Va-xcô đơ Ga-ma là người tìm ra tuyến đường biển nối trực tiếp từ Tây Âu vòng qua châu Phi sang Ấn Độ.',
          'Chuyến thám hiểm của đoàn Ph. Ma-gien-lăng đã chứng minh bằng thực tiễn rằng Trái Đất có dạng hình cầu.',
          'Các cuộc phát kiến địa lí chỉ đem lại lợi ích hòa bình mà không gây ra hậu quả tiêu cực nào cho cư dân bản địa châu Mỹ và châu Phi.',
          'Phát kiến địa lí đã mở rộng giao lưu kinh tế, văn hóa giữa các châu lục và thúc đẩy thương mại thế giới phát triển mạnh mẽ.',
        ],
        answer: 'ĐĐSĐ',
        explanation: 'a) Đúng; b) Đúng; c) Sai (làm nảy sinh chủ nghĩa thực dân, cướp bóc thuộc địa và nạn buôn bán nô lệ da đen); d) Đúng.',
      },
      {
        stem: `Đọc đoạn tư liệu sau về Phong trào Văn hóa Phục hưng:<br/><i>"Các nhà văn hóa Phục hưng đã khôi phục những giá trị tinh hoa của nền văn hóa Hy Lạp – La Mã cổ đại, đồng thời sáng tạo nền văn hóa mới đề cao giá trị con người, quyền tự do cá nhân, tinh thần khoa học và phê phán sự khắt khe, bảo thủ của Giáo hội Ki-tô thời trung đại."</i>`,
        statements: [
          'Phong trào Văn hóa Phục hưng chỉ đơn thuần sao chép nguyên vẹn nghệ thuật cổ đại mà không có sáng tạo mới.',
          'Chủ nghĩa nhân văn — đề cao con người và quyền tự do cá nhân — là tư tưởng cốt lõi của Văn hóa Phục hưng.',
          'Lê-ô-na đơ Vanh-xi, Mi-ken-lăng-giơ và U. Sếch-xpia là những danh nhân tiêu biểu của thời kì Phục hưng.',
          'Phong trào Văn hóa Phục hưng hoàn toàn ủng hộ và bảo vệ mọi giáo lí bảo thủ của chế độ phong kiến trung đại.',
        ],
        answer: 'SĐĐS',
        explanation: 'a) Sai (sáng tạo nền văn hóa mới của giai cấp tư sản đang lên); b) Đúng; c) Đúng; d) Sai (phê phán chế độ phong kiến và giáo hội bảo thủ).',
      },
      {
        stem: `Cho bảng số liệu khí hậu của hai trạm tiêu biểu ở châu Âu:<br/><table border="1" style="border-collapse:collapse;width:100%;margin:6px 0"><tr><th>Trạm khí tượng</th><th>Vị trí</th><th>Nhiệt độ tháng 1 (°C)</th><th>Nhiệt độ tháng 7 (°C)</th><th>Lượng mưa TB năm (mm)</th></tr><tr><td>Bơ-rét (Pháp)</td><td>Ven biển Tây Âu</td><td>6,5</td><td>16,6</td><td>1.150</td></tr><tr><td>Ca-dan (Nga)</td><td>Nội địa Đông Âu</td><td>−10,4</td><td>20,2</td><td>558</td></tr></table>`,
        statements: [
          'Trạm Bơ-rét mang đặc trưng khí hậu ôn đới hải dương với mùa đông ấm áp (trên 0°C) và lượng mưa năm lớn.',
          'Biên độ nhiệt độ năm của trạm Bơ-rét (10,1°C) lớn hơn biên độ nhiệt độ năm của trạm Ca-dan (30,6°C).',
          'Trạm Ca-dan nằm sâu trong lục địa nên có mùa đông rất lạnh (dưới −10°C) và lượng mưa ít hơn nhiều so với Bơ-rét.',
          'Sự chênh lệch giữa hai trạm cho thấy khí hậu châu Âu phân hóa rõ rệt theo chiều từ tây sang đông.',
        ],
        answer: 'ĐSĐĐ',
        explanation: 'a) Đúng; b) Sai (Bơ-rét 10,1°C < Ca-dan 30,6°C); c) Đúng; d) Đúng.',
      },
      {
        stem: `Đọc thông tin sau về Liên minh châu Âu (EU):<br/><i>"EU hiện là một trong bốn trung tâm kinh tế lớn nhất thế giới, đi đầu trong chuyển đổi sang năng lượng tái tạo (điện gió, điện mặt trời), kiểm soát chặt chẽ khí thải giao thông và đầu tư xử lí nguồn nước nhằm thực hiện mục tiêu trung hòa các-bon vào năm 2050. Tuy nhiên, nhiều quốc gia thành viên EU đang đối mặt tình trạng thiếu hụt lao động trẻ do tỉ suất sinh thấp và già hóa dân số."</i>`,
        statements: [
          'EU là một trong bốn trung tâm kinh tế hàng đầu thế giới và tích cực triển khai các chính sách bảo vệ môi trường.',
          'Để giảm phát thải khí nhà kính, các nước EU đang đẩy mạnh tăng tỉ trọng nhà máy nhiệt điện đốt than đá.',
          'Già hóa dân số khiến nhiều nước châu Âu đối mặt với nguy cơ thiếu hụt lực lượng lao động trong tương lai.',
          'Châu Âu không cần hợp tác liên quốc gia để bảo vệ nguồn nước sông vì mỗi con sông lớn đều chỉ chảy trong một nước duy nhất.',
        ],
        answer: 'ĐSĐS',
        explanation: 'a) Đúng; b) Sai (EU cắt giảm nhiệt điện than và phát triển năng lượng tái tạo); c) Đúng; d) Sai (nhiều sông lớn như Đa-nuýp, Rai-nơ chảy qua nhiều quốc gia).',
      },
    ],
    essayTitle: 'PHẦN III. Tự luận (3,0 điểm)',
    essayNote: 'Thí sinh trả lời từ câu 17 đến câu 19 (1,0 điểm/câu).',
    essay: [
      {
        stem: 'Trình bày nguyên nhân dẫn đến các cuộc phát kiến địa lí cuối thế kỉ XV – đầu thế kỉ XVI và nêu tác động (tích cực, tiêu cực) của các cuộc phát kiến này đối với lịch sử thế giới.',
        answer: 'Nguyên nhân: nhu cầu vàng bạc, hương liệu, thị trường; con đường tơ lụa qua Tây Á bị ách tắc; tiến bộ khoa học kĩ thuật hàng hải (la bàn, tàu ca-ra-ven, hải đồ). Tác động tích cực: mở rộng thị trường, giao lưu văn hóa, thúc đẩy kinh tế hàng hóa; tiêu cực: nảy sinh thực dân xâm lược và buôn bán nô lệ.',
        points: '1,0',
        steps: [
          { text: 'Nêu đúng 2 nhóm nguyên nhân chính: nhu cầu kinh tế – thương mại (tìm đường mới sang phương Đông do con đường cũ bị cản trở) và tiến bộ kĩ thuật hàng hải (la bàn, tàu buồm lớn, kiến thức Trái Đất tròn)', points: '0,5' },
          { text: 'Phân tích được cả tác động tích cực (khám phá vùng đất mới, thúc đẩy thương mại – giao lưu văn hóa) và tác động tiêu cực (xâm chiếm thuộc địa, tàn sát cư dân bản địa, buôn bán nô lệ da đen)', points: '0,5' },
        ],
      },
      {
        stem: 'Giải thích vì sao khu vực ven biển Tây Âu có khí hậu ôn đới hải dương (mùa đông ấm, mùa hạ mát, mưa nhiều quanh năm), trong khi khu vực Đông Âu lại có khí hậu ôn đới lục địa (mùa đông lạnh giá, lượng mưa giảm dần).',
        answer: 'Ven biển Tây Âu giáp Đại Tây Dương, chịu ảnh hưởng trực tiếp của dòng biển nóng Bắc Đại Tây Dương và gió Tây ôn đới thổi từ biển vào; càng vào sâu nội địa Đông Âu, ảnh hưởng của biển và gió Tây ôn đới giảm dần, tăng tính chất lục địa và chịu ảnh hưởng khối khí lạnh từ Bắc Băng Dương/Xi-bia.',
        points: '1,0',
        steps: [
          { text: 'Giải thích khí hậu ven biển Tây Âu: vị trí giáp Đại Tây Dương, chịu tác động trực tiếp của dòng biển nóng Bắc Đại Tây Dương và gió Tây ôn đới mang hơi ẩm vào đất liền quanh năm', points: '0,5' },
          { text: 'Giải thích khí hậu Đông Âu: nằm sâu trong lục địa nên ảnh hưởng điều hòa của biển và gió Tây ôn đới suy yếu dần, mùa đông chịu ảnh hưởng mạnh của khối khí lạnh phương Bắc làm nhiệt độ hạ thấp và lượng mưa giảm', points: '0,5' },
        ],
      },
      {
        stem: 'Nêu các giải pháp chủ yếu mà các nước châu Âu đang thực hiện để bảo vệ môi trường không khí và ứng phó biến đổi khí hậu; từ đó đề xuất 2 hành động thiết thực mà học sinh có thể thực hiện ngay tại trường học hoặc gia đình.',
        answer: 'Giải pháp ở châu Âu: phát triển năng lượng tái tạo, kiểm soát khí thải công nghiệp và giao thông, khuyến khích phương tiện công cộng/xe điện, trồng rừng và đánh thuế các-bon. Học sinh: tiết kiệm điện nước, đi xe đạp/phương tiện công cộng, phân loại rác và trồng cây xanh.',
        points: '1,0',
        steps: [
          { text: 'Trình bày được ít nhất 3 giải pháp chủ yếu ở châu Âu (phát triển năng lượng tái tạo, sử dụng phương tiện giao thông xanh, kiểm soát chặt khí thải công nghiệp, bảo vệ và trồng mới rừng)', points: '0,5' },
          { text: 'Liên hệ đề xuất 2 hành động cụ thể, thiết thực, phù hợp lứa tuổi học sinh lớp 7 (tắt thiết bị điện khi không dùng, hạn chế đồ nhựa dùng một lần, phân loại rác, trồng chăm sóc cây xanh)', points: '0,5' },
        ],
      },
    ],
  }),

  // ---------------------------------------------------------------------------
  // 9. GIÁO DỤC CÔNG DÂN 8 — TRUYỀN THỐNG DÂN TỘC & BẢO VỆ MÔI TRƯỜNG (CV 7991)
  // ---------------------------------------------------------------------------
  buildCommunityExam({
    slug: 'de-kiem-tra-gdcd-8-truyen-thong-dan-toc-va-bao-ve-moi-truong-a1111111-1111-4111-8111-111111111127',
    title: 'Đề ôn tập cuối kì I GDCD 8 — Truyền thống dân tộc & Bảo vệ môi trường',
    subject: 'gdcd',
    grade: 8,
    author: 'Thầy Trung Hiếu',
    copies: 35,
    durationMinutes: 45,
    examStandard: 'Chuẩn Công văn 7991/BGDĐT',
    departmentLine: 'BỘ ĐỀ ÔN TẬP THAM KHẢO',
    schoolLine: 'BIÊN SOẠN: THẦY TRUNG HIẾU',
    examHeading: 'ĐỀ ÔN TẬP THAM KHẢO CUỐI HỌC KÌ I',
    subjectGradeLine: 'Môn: Giáo dục công dân – Lớp 8',
    code: '801',
    numbering: 'continuous',
    mcTitle: 'PHẦN I. Câu trắc nghiệm nhiều phương án lựa chọn (3,0 điểm)',
    mcNote: 'Thí sinh trả lời từ câu 1 đến câu 12. Mỗi câu hỏi thí sinh chỉ chọn một phương án (0,25 điểm/câu).',
    mcPointsEach: '0,25',
    mc: [
      {
        stem: 'Truyền thống tốt đẹp của dân tộc Việt Nam được hiểu là',
        options: [
          'những thói quen sinh hoạt mới xuất hiện trong vài năm gần đây.',
          'mọi tập tục cũ trong quá khứ không cần chọn lọc.',
          'những trào lưu giải trí phổ biến trên mạng xã hội.',
          'những giá trị vật chất và tinh thần tốt đẹp hình thành trong quá trình lịch sử lâu dài và được lưu truyền qua nhiều thế hệ.',
        ],
        answer: 'D',
      },
      {
        stem: 'Câu tục ngữ <i>"Không thầy đố mày làm nên"</i> thể hiện truyền thống tốt đẹp nào của dân tộc Việt Nam?',
        options: ['Truyền thống đấu tranh chống giặc ngoại xâm.', 'Truyền thống tôn sư trọng đạo.', 'Truyền thống nghệ thuật sân khấu.', 'Truyền thống làm nghề thủ công.'],
        answer: 'B',
      },
      {
        stem: 'Thái độ và việc làm nào sau đây thể hiện đúng tinh thần tôn trọng sự đa dạng của các dân tộc và các nền văn hóa?',
        options: [
          'Tìm hiểu, tôn trọng phong tục, ngôn ngữ của các dân tộc khác và tiếp thu có chọn lọc tinh hoa văn hóa nhân loại.',
          'Bắt chước toàn bộ lối sống nước ngoài và xem nhẹ phong tục truyền thống của dân tộc mình.',
          'Đóng cửa, từ chối mọi hoạt động giao lưu văn hóa với các quốc gia khác.',
          'Chỉ tôn trọng văn hóa của các quốc gia có nền kinh tế phát triển.',
        ],
        answer: 'A',
      },
      {
        stem: 'Hành vi chế giễu giọng nói hoặc trang phục truyền thống của bạn học người dân tộc thiểu số là biểu hiện của',
        options: [
          'tinh thần tự hào dân tộc lành mạnh.',
          'sự thẳng thắn trong giao tiếp.',
          'sự kì thị, thiếu tôn trọng đa dạng văn hóa cần bị phê phán.',
          'quyền tự do ngôn luận chính đáng.',
        ],
        answer: 'C',
      },
      {
        stem: 'Biểu hiện nào sau đây thể hiện rõ phẩm chất lao động cần cù, sáng tạo của học sinh?',
        options: [
          'Học thuộc lòng máy móc mọi bài văn mẫu trên mạng để đối phó kiểm tra.',
          'Kiên trì rèn luyện hằng ngày và chủ động tìm tòi sơ đồ tư duy, cách giải bài tập mới hiệu quả hơn.',
          'Chỉ làm bài tập khi thầy cô nhắc nhở hoặc sắp đến ngày thi.',
          'Ỷ lại cho các bạn trong nhóm làm toàn bộ sản phẩm dự án.',
        ],
        answer: 'B',
      },
      {
        stem: 'Bảo vệ lẽ phải là việc mỗi người biết',
        options: [
          'luôn bênh vực người thân và bạn bè trong mọi hoàn cảnh bất kể đúng sai.',
          'im lặng đứng ngoài trước mọi sai phạm để tránh rắc rối cho bản thân.',
          'làm theo số đông ngay cả khi số đông vi phạm nội quy.',
          'công nhận, ủng hộ, tuân theo và bảo vệ những điều đúng đắn, phù hợp với đạo lí và pháp luật.',
        ],
        answer: 'D',
      },
      {
        stem: 'Tình huống nào sau đây thể hiện học sinh biết bảo vệ lẽ phải?',
        options: [
          'Dũng cảm lên tiếng minh oan khi thấy một bạn trong lớp bị đổ lỗi oan.',
          'Che giấu hành vi chép bài của bạn thân trong giờ kiểm tra.',
          'Hùa theo đám đông trêu chọc một bạn học sinh mới chuyển trường.',
          'Biết bạn làm hỏng tài sản chung của lớp nhưng giả vờ không thấy.',
        ],
        answer: 'A',
      },
      {
        stem: 'Theo Luật Bảo vệ môi trường năm 2020, hành vi nào sau đây bị <b>nghiêm cấm</b>?',
        options: [
          'Phân loại chất thải rắn sinh hoạt tại nguồn.',
          'Sử dụng năng lượng mặt trời trong sinh hoạt gia đình.',
          'Xả nước thải sản xuất chưa qua xử lí đạt quy chuẩn kĩ thuật trực tiếp ra sông, hồ.',
          'Tham gia chiến dịch thu gom rác thải nhựa tái chế.',
        ],
        answer: 'C',
      },
      {
        stem: 'Lợi ích thiết thực nhất của việc phân loại rác thải sinh hoạt tại nguồn (rác tái chế, rác hữu cơ, rác còn lại) là gì?',
        options: [
          'Làm tăng khối lượng rác phải chôn lấp mỗi ngày.',
          'Tạo thuận lợi cho tái chế tài nguyên, giảm ô nhiễm đất – nước và tiết kiệm chi phí xử lí rác.',
          'Giúp các hộ gia đình không cần bỏ rác đúng nơi quy định.',
          'Thay thế hoàn toàn vai trò của công nhân vệ sinh môi trường.',
        ],
        answer: 'B',
      },
      {
        stem: 'Nhóm tài nguyên thiên nhiên nào sau đây thuộc loại tài nguyên <b>không tái tạo</b> (sẽ cạn kiệt nếu khai thác quá mức)?',
        options: [
          'Năng lượng Mặt Trời và năng lượng gió.',
          'Nước mưa và thủy triều.',
          'Rừng trồng và thủy sản nuôi.',
          'Than đá, dầu mỏ và khí tự nhiên.',
        ],
        answer: 'D',
      },
      {
        stem: 'Khi xây dựng mục tiêu cá nhân trong học tập, yếu tố nào giúp mục tiêu trở nên khả thi và dễ thực hiện nhất?',
        options: [
          'Mục tiêu cụ thể, đo lường được, phù hợp năng lực bản thân và có thời hạn hoàn thành rõ ràng.',
          'Đặt mục tiêu thật chung chung để dễ thay đổi bất cứ lúc nào.',
          'Sao chép nguyên xi mục tiêu của người khác bất chấp điều kiện bản thân.',
          'Chỉ ghi ra mong muốn mà không cần lập kế hoạch hành động.',
        ],
        answer: 'A',
      },
      {
        stem: 'Theo Luật Phòng, chống bạo lực gia đình năm 2022, hành vi thường xuyên lăng mạ, chì chiết, xúc phạm danh dự, nhân phẩm thành viên gia đình thuộc hình thức bạo lực nào?',
        options: ['Bạo lực thể chất.', 'Bạo lực kinh tế.', 'Bạo lực tinh thần.', 'Bạo lực học đường.'],
        answer: 'C',
      },
    ],
    tfTitle: 'PHẦN II. Câu trắc nghiệm đúng sai (4,0 điểm)',
    tfNote: 'Thí sinh trả lời từ câu 13 đến câu 16. Trong mỗi ý a), b), c), d) ở mỗi câu, thí sinh chọn đúng hoặc sai (1,0 điểm/câu).',
    tfPointsEach: '1,0',
    tf: [
      {
        stem: 'Trong ngày hội Văn hóa các dân tộc tại trường THCS X, lớp 8A chuẩn bị gian hàng giới thiệu bánh chưng, áo dài truyền thống và điệu múa xòe Thái. Một số bạn cho rằng hoạt động này lạc hậu, chỉ nên mở nhạc hiện đại nước ngoài.',
        statements: [
          'Tổ chức giới thiệu ẩm thực, trang phục và điệu múa dân gian là cách làm thiết thực để giữ gìn, phát huy truyền thống dân tộc.',
          'Quan điểm cho rằng văn hóa truyền thống lạc hậu và chỉ nên dùng văn hóa ngoại nhập là biểu hiện đúng đắn của hội nhập quốc tế.',
          'Tìm hiểu và trân trọng điệu múa xòe Thái của đồng bào dân tộc Thái thể hiện sự tôn trọng đa dạng văn hóa các dân tộc Việt Nam.',
          'Học sinh THCS còn nhỏ tuổi nên chưa có trách nhiệm giữ gìn truyền thống dân tộc.',
        ],
        answer: 'ĐSĐS',
        explanation: 'a) Đúng; b) Sai (hòa nhập nhưng không hòa tan, tránh sính ngoại mù quáng); c) Đúng; d) Sai (mỗi học sinh đều có trách nhiệm giữ gìn, phát huy truyền thống dân tộc bằng những việc làm phù hợp).',
      },
      {
        stem: 'Trong cuộc thi vẽ tranh cấp trường, bạn K phát hiện bạn M (lớp trưởng lớp mình) đã nhờ anh trai vẽ hộ toàn bộ bức tranh rồi nộp dự thi để lấy giải thưởng cho lớp. Khi K góp ý, M đề nghị K giữ bí mật vì "lợi ích chung của tập thể".',
        statements: [
          'Việc M nhờ người khác vẽ hộ tranh dự thi là hành động gian lận nhưng có thể chấp nhận vì mang lại thành tích cho lớp.',
          'Lợi ích tập thể chân chính phải dựa trên sự trung thực, công bằng chứ không thể xây dựng từ hành vi gian dối.',
          'Nếu K kiên quyết khuyên M rút bài thi hoặc báo với giáo viên phụ trách thì K đã thể hiện tinh thần bảo vệ lẽ phải.',
          'Bảo vệ lẽ phải đòi hỏi mỗi người có thái độ khách quan, trung thực và dũng cảm đấu tranh với cái sai.',
        ],
        answer: 'SĐĐĐ',
        explanation: 'a) Sai (gian lận trong thi cử trái đạo đức và nội quy, không thể biện minh bằng thành tích); b) Đúng; c) Đúng; d) Đúng.',
      },
      {
        stem: 'Hưởng ứng "Ngày Chủ nhật xanh", học sinh khối 8 trường THCS Y tổ chức thu gom pin cũ đúng điểm tiếp nhận, dọn rác ven hồ và tuyên truyền hạn chế túi nilon. Trong khi đó, một cơ sở nhuộm vải gần khu dân cư vẫn lén xả nước thải có màu và mùi hóa chất ra mương chung vào ban đêm.',
        statements: [
          'Thu gom pin cũ đúng nơi quy định giúp ngăn chặn kim loại nặng độc hại ngấm vào đất và nguồn nước ngầm.',
          'Hành vi lén xả nước thải hóa chất chưa qua xử lí ra mương chung của cơ sở nhuộm vải là vi phạm pháp luật về bảo vệ môi trường.',
          'Người dân và học sinh không có quyền phản ánh hay kiến nghị với chính quyền địa phương khi phát hiện hành vi gây ô nhiễm môi trường.',
          'Bảo vệ môi trường là trách nhiệm chung của Nhà nước, doanh nghiệp và mọi công dân.',
        ],
        answer: 'ĐĐSĐ',
        explanation: 'a) Đúng; b) Đúng; c) Sai (công dân có quyền và nghĩa vụ phản ánh, tố giác hành vi vi phạm pháp luật bảo vệ môi trường tới cơ quan chức năng); d) Đúng.',
      },
      {
        stem: 'Bạn Lan đặt mục tiêu cuối học kì I đạt học sinh Giỏi môn Tiếng Anh. Lan lập thời gian biểu học 20 từ vựng mỗi tuần kết hợp nghe đoạn hội thoại ngắn, dùng thẻ ghi nhớ (flashcard) tự thiết kế và cuối tuần tự kiểm tra tiến độ. Trong khi đó, bạn Hùng cũng muốn đạt điểm cao nhưng chỉ để sát ngày thi mới thức trắng một đêm học dồn.',
        statements: [
          'Cách làm của Lan thể hiện cả sự cần cù, kiên trì lẫn tính sáng tạo trong phương pháp học tập.',
          'Mục tiêu của Lan là thiếu tính thực tế vì không thể đo lường kết quả theo từng tuần.',
          'Thói quen thức trắng một đêm học dồn trước ngày thi của Hùng là cách học khoa học, giúp ghi nhớ kiến thức bền vững.',
          'Việc tự đánh giá tiến độ hằng tuần giúp Lan kịp thời điều chỉnh phương pháp để đạt được mục tiêu cá nhân đã đề ra.',
        ],
        answer: 'ĐSSĐ',
        explanation: 'a) Đúng; b) Sai (mục tiêu 20 từ/tuần rất cụ thể và đo lường được); c) Sai (học dồn hại sức khỏe và không hiệu quả bền vững); d) Đúng.',
      },
    ],
    essayTitle: 'PHẦN III. Tự luận — Xử lí tình huống (3,0 điểm)',
    essayNote: 'Thí sinh trả lời từ câu 17 đến câu 19 (1,0 điểm/câu).',
    essay: [
      {
        stem: '<b>Tình huống 1:</b> Trong buổi giao lưu văn nghệ của trường, bạn Nam thấy bạn Mai mặc trang phục thổ cẩm truyền thống của dân tộc Dao nên cười cợt và nói: <i>"Thời đại 4.0 rồi mà còn mặc đồ cũ kĩ thế, mặc đồ Âu Mỹ mới sành điệu!"</i>. Nếu chứng kiến sự việc đó, em hãy nhận xét thái độ của bạn Nam và nêu cách ứng xử phù hợp của em.',
        answer: 'Phê bình thái độ thiếu tôn trọng đa dạng văn hóa và sính ngoại của Nam; ứng xử lịch sự bằng cách động viên Mai, giải thích giá trị bản sắc trang phục dân tộc Dao và khuyên Nam xin lỗi bạn.',
        points: '1,0',
        steps: [
          { text: 'Nhận xét chính xác: thái độ của Nam là sai, thể hiện sự thiếu tôn trọng bản sắc văn hóa các dân tộc và tâm lí sính ngoại phiến diện', points: '0,5' },
          { text: 'Đưa ra cách ứng xử văn minh: kịp thời bênh vực, động viên bạn Mai; giải thích nhẹ nhàng cho Nam hiểu giá trị thẩm mĩ, truyền thống của trang phục thổ cẩm và khuyên Nam tôn trọng, xin lỗi bạn', points: '0,5' },
        ],
      },
      {
        stem: '<b>Tình huống 2:</b> Gần khu dân cư nơi em sinh sống, một quán ăn thường xuyên đổ dầu mỡ thừa và vứt túi rác sinh hoạt trực tiếp xuống mương thoát nước gây bốc mùi hôi thối và tắc nghẽn mỗi khi trời mưa. Em hãy nhận xét hành vi trên và đề xuất cách giải quyết phù hợp với lứa tuổi học sinh.',
        answer: 'Hành vi vi phạm pháp luật bảo vệ môi trường, gây ô nhiễm nguồn nước và ảnh hưởng sức khỏe cộng đồng; đề xuất báo cho bố mẹ/tổ dân phố, cùng người lớn nhắc nhở chủ quán xử lí rác đúng quy định và kiến nghị UBND phường nếu tiếp tục tái diễn.',
        points: '1,0',
        steps: [
          { text: 'Nhận xét hành vi: ích kỉ, thiếu ý thức cộng đồng, vi phạm Luật Bảo vệ môi trường, gây ô nhiễm nguồn nước, mất mĩ quan và nguy cơ ngập úng, dịch bệnh', points: '0,5' },
          { text: 'Nêu hướng giải quyết phù hợp lứa tuổi: trao đổi với bố mẹ, tổ trưởng dân phố để góp ý văn minh với chủ quán thu gom rác/dầu mỡ đúng nơi quy định; nếu cố tình tái phạm thì phản ánh tới cơ quan chức năng địa phương xử lí theo quy định', points: '0,5' },
        ],
      },
      {
        stem: '<b>Tình huống 3:</b> Trong giờ thực hành Khoa học tự nhiên, bạn Minh (bạn thân của em) sơ ý làm rơi vỡ một ống nghiệm thủy tinh. Sợ bị trừ điểm thi đua, Minh vội giấu mảnh vỡ vào góc tủ và rủ em giữ im lặng, định đổ lỗi cho nhóm trực nhật buổi chiều. Em sẽ nói gì và làm gì để bảo vệ lẽ phải mà vẫn giữ được tình bạn chân thành?',
        answer: 'Khuyên Minh trung thực nhận lỗi với giáo viên, không đổ oan cho nhóm trực nhật; đồng thời đề nghị cùng Minh thu dọn mảnh vỡ an toàn và trình bày thành khẩn với thầy cô.',
        points: '1,0',
        steps: [
          { text: 'Phân tích cho Minh thấy việc giấu mảnh vỡ gây nguy hiểm cho người khác và đổ lỗi oan cho nhóm trực nhật là hành vi sai trái, trái với lẽ phải', points: '0,5' },
          { text: 'Đưa ra cách hành xử thấu tình đạt lí: kiên quyết không bao che, động viên và cùng Minh dọn sạch mảnh thủy tinh an toàn rồi chủ động báo cáo trung thực với giáo viên để khắc phục hậu quả', points: '0,5' },
        ],
      },
    ],
  }),

  // ---------------------------------------------------------------------------
  // 10. CÔNG NGHỆ 11 — CÔNG NGHỆ CƠ KHÍ & VẼ KỸ THUẬT (CV 7991 · 19 CÂU)
  // ---------------------------------------------------------------------------
  buildCommunityExam({
    slug: 'de-kiem-tra-cong-nghe-11-cong-nghe-co-khi-va-ve-ky-thuat-a1111111-1111-4111-8111-111111111130',
    title: 'Đề ôn tập Công nghệ 11 — Công nghệ cơ khí & Vẽ kỹ thuật',
    subject: 'cong-nghe',
    grade: 11,
    author: 'Thầy Trọng Nhân',
    copies: 31,
    durationMinutes: 45,
    examStandard: 'Chuẩn Công văn 7991/BGDĐT',
    departmentLine: 'BỘ ĐỀ ÔN TẬP THAM KHẢO',
    schoolLine: 'BIÊN SOẠN: THẦY TRỌNG NHÂN',
    examHeading: 'ĐỀ ÔN TẬP THAM KHẢO HỌC KÌ I',
    subjectGradeLine: 'Môn: Công nghệ – Lớp 11 (Công nghệ cơ khí)',
    code: '111',
    numbering: 'continuous',
    mcTitle: 'PHẦN I. Câu trắc nghiệm nhiều phương án lựa chọn (3,0 điểm)',
    mcNote: 'Thí sinh trả lời từ câu 1 đến câu 12. Mỗi câu hỏi thí sinh chỉ chọn một phương án (0,25 điểm/câu).',
    mcPointsEach: '0,25',
    mc: [
      {
        stem: 'Trình tự đúng của các bước cơ bản trong quy trình chế tạo cơ khí là',
        options: [
          'Chế tạo phôi → Gia công cắt gọt → Xử lí và bảo vệ bề mặt → Lắp ráp và kiểm tra chất lượng.',
          'Gia công cắt gọt → Chế tạo phôi → Lắp ráp → Xử lí bề mặt.',
          'Lắp ráp → Chế tạo phôi → Xử lí bề mặt → Gia công cắt gọt.',
          'Xử lí bề mặt → Kiểm tra chất lượng → Chế tạo phôi → Gia công cắt gọt.',
        ],
        answer: 'A',
      },
      {
        stem: 'Căn cứ vào hàm lượng cacbon (C) trong hợp kim sắt – cacbon, nhận định nào sau đây phân biệt đúng giữa thép và gang?',
        options: [
          'Thép có hàm lượng cacbon lớn hơn 4,3%; gang có hàm lượng cacbon nhỏ hơn 2,14%.',
          'Thép hoàn toàn không chứa cacbon; gang chứa 100% cacbon.',
          'Thép có hàm lượng cacbon ≤ 2,14%; gang có hàm lượng cacbon &gt; 2,14%.',
          'Gang thuộc nhóm kim loại màu còn thép thuộc nhóm vật liệu phi kim loại.',
        ],
        answer: 'C',
      },
      {
        stem: 'Vật liệu composite (vật liệu tổ hợp) có cấu tạo gồm hai thành phần cơ bản nào sau đây?',
        options: [
          'Kim loại đen và kim loại màu.',
          'Vật liệu nền và vật liệu cốt.',
          'Gang xám và thép không gỉ.',
          'Nhựa nhiệt dẻo và không khí nén.',
        ],
        answer: 'B',
      },
      {
        stem: 'Nhóm phương pháp nào sau đây thuộc <b>gia công cơ khí không phoi</b>?',
        options: [
          'Tiện, phay, bào.',
          'Khoan, doa, mài.',
          'Tiện ren, phay rãnh, xọc.',
          'Đúc, hàn, rèn, dập.',
        ],
        answer: 'D',
      },
      {
        stem: 'Trong phương pháp gia công tiện trên máy tiện vạn năng, chuyển động chính (chuyển động cắt) là chuyển động nào?',
        options: [
          'Chuyển động quay tròn của dao tiện.',
          'Chuyển động tịnh tiến lên xuống của bàn máy.',
          'Chuyển động quay tròn của phôi quanh trục chính.',
          'Chuyển động rung động của ụ động.',
        ],
        answer: 'C',
      },
      {
        stem: 'Phương pháp gia công tạo ra mối ghép cố định giữa hai hay nhiều chi tiết kim loại bằng cách nung nóng cục bộ vùng tiếp xúc đến trạng thái nóng chảy (hoặc dẻo) rồi để kết tinh gọi là',
        options: ['phương pháp hàn.', 'phương pháp tiện.', 'phương pháp phay.', 'phương pháp khoan.'],
        answer: 'A',
      },
      {
        stem: 'Ưu điểm nổi bật của máy công cụ điều khiển số (CNC) so với máy cắt gọt cơ khí truyền thống là',
        options: [
          'chỉ gia công được duy nhất một hình dạng trụ thẳng đứng.',
          'không cần sử dụng điện năng hay chương trình gia công.',
          'chỉ chế tạo được vật liệu bằng gỗ và cao su.',
          'độ chính xác cao, năng suất lớn và dễ gia công các bề mặt biên dạng phức tạp tự động theo chương trình.',
        ],
        answer: 'D',
      },
      {
        stem: 'Trên khung tên của một bản vẽ kỹ thuật cơ khí ghi tỉ lệ <code>1:2</code>. Đây là loại tỉ lệ nào?',
        options: ['Tỉ lệ phóng to.', 'Tỉ lệ thu nhỏ.', 'Tỉ lệ nguyên hình.', 'Tỉ lệ góc chiếu.'],
        answer: 'B',
      },
      {
        stem: 'Theo tiêu chuẩn Việt Nam (TCVN 8-24:2002) về các loại nét vẽ trên bản vẽ kỹ thuật, <b>nét gạch chấm mảnh</b> được dùng để vẽ yếu tố nào?',
        options: [
          'Đường bao thấy, cạnh thấy của vật thể.',
          'Đường bao khuất, cạnh khuất của vật thể.',
          'Đường tâm, đường trục đối xứng.',
          'Đường gióng và đường kích thước.',
        ],
        answer: 'C',
      },
      {
        stem: 'Theo phương pháp chiếu góc thứ nhất (TCVN), vị trí đúng của các hình chiếu vuông góc trên bản vẽ kỹ thuật là',
        options: [
          'hình chiếu bằng đặt ngay dưới hình chiếu đứng; hình chiếu cạnh đặt bên phải hình chiếu đứng.',
          'hình chiếu bằng đặt phía trên hình chiếu đứng; hình chiếu cạnh đặt bên trái hình chiếu đứng.',
          'hình chiếu cạnh đặt dưới hình chiếu đứng; hình chiếu bằng đặt bên phải hình chiếu đứng.',
          'ba hình chiếu được đặt tùy ý miễn vừa khổ giấy.',
        ],
        answer: 'A',
      },
      {
        stem: 'Công dụng chính của <b>hình cắt</b> trên bản vẽ kỹ thuật cơ khí là gì?',
        options: [
          'Chỉ dùng để tính khối lượng riêng của vật liệu chế tạo.',
          'Thay thế hoàn toàn khung tên và yêu cầu kỹ thuật.',
          'Trang trí bản vẽ cho sinh động hơn.',
          'Biểu diễn rõ ràng hình dạng và cấu tạo các phần rỗng, lỗ khuất bên trong của vật thể.',
        ],
        answer: 'D',
      },
      {
        stem: 'Kí hiệu kích thước <code>Ø30</code> ghi trên bản vẽ chi tiết trục thép có ý nghĩa là gì?',
        options: [
          'Bán kính cung tròn bằng 30 cm.',
          'Đường kính thực của phần mặt trụ tròn bằng 30 mm.',
          'Chiều dài toàn bộ chi tiết bằng 30 mm.',
          'Góc vát mép ở đầu trục bằng 30 độ.',
        ],
        answer: 'B',
      },
    ],
    tfTitle: 'PHẦN II. Câu trắc nghiệm đúng sai (4,0 điểm)',
    tfNote: 'Thí sinh trả lời từ câu 13 đến câu 16. Trong mỗi ý a), b), c), d) ở mỗi câu, thí sinh chọn đúng hoặc sai (1,0 điểm/câu).',
    tfPointsEach: '1,0',
    tf: [
      {
        stem: 'Một phân xưởng cơ khí cần lựa chọn vật liệu để chế tạo các bộ phận sau: thân vỏ máy bơm nước có hình dáng phức tạp cần chịu nén và giảm rung; trục truyền động chịu xoắn và va đập; khung xe đạp thể thao cần khối lượng nhẹ và bền.',
        statements: [
          'Gang xám có tính đúc tốt và khả năng giảm rung động cao nên rất thích hợp để đúc thân, vỏ máy bơm nước.',
          'Thép kết cấu (hàm lượng cacbon ≤ 2,14%) có độ bền kéo và độ dẻo cao hơn gang nên phù hợp chế tạo trục truyền động.',
          'Hợp kim nhôm thuộc nhóm vật liệu phi kim loại nên không dẫn điện và không dẫn nhiệt.',
          'Vật liệu composite cốt sợi cacbon nhẹ và có độ bền cơ học cao, thường được ứng dụng làm khung xe đạp thể thao cao cấp.',
        ],
        answer: 'ĐĐSĐ',
        explanation: 'a) Đúng; b) Đúng; c) Sai (hợp kim nhôm thuộc nhóm kim loại màu, dẫn điện và dẫn nhiệt tốt); d) Đúng.',
      },
      {
        stem: 'Trong quy trình sản xuất hộp giảm tốc tại nhà máy cơ khí, kĩ sư lựa chọn các phương pháp gia công khác nhau cho từng chi tiết: vỏ hộp bằng gang, trục răng bằng thép, khung bệ đỡ bằng thép hình và các lỗ bắt bu lông trên mặt bích.',
        statements: [
          'Phương pháp tiện là cách duy nhất để chế tạo phôi vỏ hộp giảm tốc có hình dáng rỗng phức tạp bằng gang.',
          'Phương pháp đúc trong khuôn cát hoặc khuôn kim loại phù hợp để tạo phôi vỏ hộp giảm tốc có kết cấu phức tạp.',
          'Phương pháp khoan được sử dụng để gia công các lỗ tròn bắt bu lông trên mặt bích của vỏ hộp.',
          'Khi gia công phay mặt phẳng trên máy phay, phôi quay tròn với tốc độ cao còn dao phay đứng yên tuyệt đối.',
        ],
        answer: 'SĐĐS',
        explanation: 'a) Sai (vỏ hộp rỗng phức tạp chế tạo phôi bằng phương pháp đúc, không phải tiện); b) Đúng; c) Đúng; d) Sai (khi phay, dao phay quay tròn còn phôi chuyển động tịnh tiến).',
      },
      {
        stem: 'Cho bản vẽ chi tiết một gối đỡ có lỗ trụ tròn ở giữa, được vẽ theo phương pháp chiếu góc thứ nhất với tỉ lệ <code>1:2</code>; trên bản vẽ ghi kích thước đường kính lỗ là <code>Ø20</code> và chiều dài đế là <code>100</code>.',
        statements: [
          'Kích thước thực tế của chiều dài đế gối đỡ là 100 mm, không phụ thuộc vào việc bản vẽ đang dùng tỉ lệ thu nhỏ <code>1:2</code>.',
          'Trên tờ giấy vẽ theo tỉ lệ <code>1:2</code>, độ dài đoạn thẳng biểu diễn chiều dài đế 100 mm sẽ được vẽ dài đúng 200 mm.',
          'Các cạnh khuất của lỗ trụ bên trong (nếu không dùng hình cắt) phải được vẽ bằng nét đứt mảnh.',
          'Bản vẽ chi tiết đầy đủ cần thể hiện hình biểu diễn, kích thước, yêu cầu kỹ thuật và khung tên.',
        ],
        answer: 'ĐSĐĐ',
        explanation: 'a) Đúng (con số kích thước luôn ghi kích thước thực tính theo mm); b) Sai (tỉ lệ thu nhỏ 1:2 nên vẽ trên giấy dài 100 / 2 = 50 mm); c) Đúng; d) Đúng.',
      },
      {
        stem: 'Một doanh nghiệp sản xuất linh kiện ô tô đầu tư hệ thống dây chuyền tự động hóa tích hợp máy phay CNC 5 trục, cánh tay robot công nghiệp gắp phôi tự động và cảm biến kiểm tra kích thước bằng thị giác máy tính (AI).',
        statements: [
          'Robot công nghiệp giúp thực hiện các thao tác cấp phôi, hàn và lắp ráp lặp đi lặp lại với độ đồng đều cao và giảm nguy cơ tai nạn lao động cho con người.',
          'Khi đã lắp đặt máy CNC và robot công nghiệp, nhà máy hoàn toàn không cần kĩ sư lập trình, vận hành và bảo trì hệ thống.',
          'Tích hợp cảm biến thông minh và thị giác máy tính trong kiểm tra chất lượng là ứng dụng tiêu biểu của Cách mạng công nghiệp 4.0 trong cơ khí.',
          'Tự động hóa sản xuất cơ khí luôn làm giảm chất lượng sản phẩm và tăng tỉ lệ phế phẩm so với gia công thủ công.',
        ],
        answer: 'ĐSĐS',
        explanation: 'a) Đúng; b) Sai (vẫn rất cần đội ngũ kĩ sư lập trình CNC, giám sát, bảo dưỡng); c) Đúng; d) Sai (tự động hóa giúp nâng cao độ chính xác và giảm tỉ lệ phế phẩm).',
      },
    ],
    essayTitle: 'PHẦN III. Tự luận (3,0 điểm)',
    essayNote: 'Thí sinh trả lời từ câu 17 đến câu 19 (1,0 điểm/câu).',
    essay: [
      {
        stem: 'So sánh đặc điểm cơ bản, ưu điểm và phạm vi ứng dụng của hai nhóm phương pháp gia công cơ khí: <b>gia công không phoi</b> (đúc, hàn) và <b>gia công cắt gọt có phoi</b> (tiện, phay); nêu 01 ví dụ sản phẩm thực tế cho mỗi nhóm.',
        answer: 'Gia công không phoi: tạo hình bằng nấu chảy/biến dạng/liên kết không tách phoi, tiết kiệm vật liệu, tạo được chi tiết phức tạp hoặc kết cấu lớn (VD: thân máy bơm đúc, khung giàn thép hàn) nhưng độ nhẵn và chính xác chưa cao. Gia công cắt gọt: bóc tách lớp kim loại thừa thành phoi, đạt độ chính xác và độ bóng bề mặt cao (VD: trục khuỷu, bánh răng, chốt trụ).',
        points: '1,0',
        steps: [
          { text: 'Nêu đúng đặc điểm, ưu – nhược điểm của gia công không phoi (không sinh phoi, ít hao hụt vật liệu, chế tạo chi tiết phức tạp/kích thước lớn nhưng độ chính xác bề mặt thấp hơn) và lấy đúng 1 ví dụ (thân động cơ đúc, khung cầu thép hàn...)', points: '0,5' },
          { text: 'Nêu đúng đặc điểm, ưu – nhược điểm của gia công cắt gọt có phoi (bóc tách lớp kim loại thừa bằng dụng cụ cắt, đạt độ chính xác kích thước và độ nhẵn bề mặt cao) và lấy đúng 1 ví dụ (trục bậc, bu lông, bánh răng...)', points: '0,5' },
        ],
      },
      {
        stem: 'Một bản vẽ chi tiết trục bậc bằng thép C45 được vẽ theo tỉ lệ <code>1:2</code> (phương pháp chiếu góc thứ nhất), trên bản vẽ ghi đường kính đoạn trục lớn là <code>Ø40</code> và tổng chiều dài trục là <code>120</code>.<br/>a) Xác định kích thước thực tế của chi tiết và chiều dài các đoạn thẳng tương ứng đo được trên bản vẽ giấy.<br/>b) Nêu tên loại nét vẽ theo tiêu chuẩn Việt Nam (TCVN) dùng để biểu diễn: đường trục đối xứng, đường bao thấy và lỗ khuất bên trong chi tiết.',
        answer: 'a) Thực tế: đường kính D = 40 mm, tổng chiều dài L = 120 mm; trên bản vẽ tỉ lệ 1:2: đường kính vẽ 20 mm, chiều dài vẽ 60 mm. b) Đường trục đối xứng: nét gạch chấm mảnh; đường bao thấy: nét liền đậm; lỗ khuất: nét đứt mảnh.',
        points: '1,0',
        steps: [
          { text: 'Xác định đúng kích thước thực tế (D = 40 mm, L = 120 mm) và tính đúng kích thước biểu diễn trên giấy với tỉ lệ thu nhỏ 1:2 (D vẽ = 20 mm, L vẽ = 60 mm)', points: '0,5' },
          { text: 'Gọi tên chính xác cả 3 loại nét vẽ theo TCVN: đường trục đối xứng (nét gạch chấm mảnh), đường bao thấy (nét liền đậm), lỗ khuất bên trong (nét đứt mảnh)', points: '0,5' },
        ],
      },
      {
        stem: 'Trình bày các bước chính trong quy trình công nghệ gia công một chi tiết chốt trụ trơn bằng thép tròn (từ phôi đường kính 24 mm, tiện xuống kích thước <code>Ø20</code>, chiều dài 60 mm, vát mép 2×45° ở hai đầu) trên máy tiện và nêu 2 quy tắc an toàn lao động quan trọng khi vận hành máy tiện.',
        answer: 'Các bước: chọn và kiểm tra phôi → gá phôi lên mâm cặp và gá dao tiện → tiện mặt đầu và khoan tâm (nếu cần) → tiện trụ ngoài đạt Ø20 → vát mép 2×45° hai đầu → cắt đứt/tiện mặt đầu còn lại đủ chiều dài 60 mm → kiểm tra kích thước bằng thước cặp. An toàn: mặc bảo hộ gọn gàng, đeo kính bảo hộ, không dùng tay trần gỡ phoi, kiểm tra siết chặt mâm cặp và rút chìa khóa mâm cặp trước khi khởi động.',
        points: '1,0',
        steps: [
          { text: 'Trình bày hợp lí trình tự các bước gia công tiện chốt trụ (chuẩn bị & gá phôi/dao → tiện mặt đầu → tiện trụ ngoài từ Ø24 xuống Ø20 → vát mép 2×45° và đảm bảo chiều dài 60 mm → kiểm tra kích thước bằng thước cặp)', points: '0,5' },
          { text: 'Nêu được ít nhất 2 quy tắc an toàn lao động cốt lõi khi tiện (đeo kính bảo hộ & trang phục gọn gàng; tháo chìa khóa mâm cặp trước khi bật máy; không dùng tay trần kéo phoi nóng sắc; tắt máy trước khi đo kiểm)', points: '0,5' },
        ],
      },
    ],
  }),
];
