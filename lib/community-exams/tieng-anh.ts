import { buildCommunityExam, type RawCommunityExam } from './builders';

export const TIENG_ANH_EXAMS: RawCommunityExam[] = [
  // =========================================================================
  // 1. TIẾNG ANH 12 — ĐỀ THI THỬ TN THPT 2025 (40 CÂU CHUẨN QĐ 764/BGDĐT)
  //    40 câu TN × 0,25đ = 10,0 điểm · Thời gian: 50 phút
  // =========================================================================
  buildCommunityExam({
    slug: 'de-kiem-tra-giua-ky-i-tieng-anh-12-reading-grammar-a1111111-1111-4111-8111-111111111104',
    title: 'Đề luyện tập Tiếng Anh 12 — Theo cấu trúc TN THPT 2025 (40 câu)',
    subject: 'tieng-anh',
    grade: 12,
    author: 'Cô Lan Anh',
    copies: 112,
    durationMinutes: 50,
    examStandard: 'Chuẩn TN THPT 2025 (40 câu · QĐ 764/BGDĐT)',
    departmentLine: 'BỘ ĐỀ ÔN TẬP THAM KHẢO',
    schoolLine: 'BIÊN SOẠN: CÔ LAN ANH',
    examHeading: 'ĐỀ LUYỆN TẬP THEO CẤU TRÚC TN THPT 2025',
    subjectGradeLine: 'Môn thi: TIẾNG ANH — Lớp 12',
    code: '1104',
    numbering: 'continuous',
    mcTitle: 'PHẦN TRẮC NGHIỆM KHÁCH QUAN (40 câu · 10,0 điểm)',
    mcNote: 'Thí sinh trả lời từ câu 1 đến câu 40. Mỗi câu hỏi thí sinh chỉ chọn một phương án (0,25 điểm/câu).',
    mcPointsEach: '0,25',
    mc: [
      // --- Questions 1–6: Advertisement Cloze ---
      {
        leadHtml: `<p><b><i>Read the following advertisement and mark the letter A, B, C, or D on your answer sheet to indicate the option that best fits each of the numbered blanks from 1 to 6.</i></b></p>
<blockquote><p style="text-align:center"><b>LEARN SMART WITH LINGOBRIDGE PRO!</b></p>
<p>Are you struggling to communicate confidently in English during international presentations or job interviews? LingoBridge Pro is an <b>(1) _______</b> learning tool designed specifically for busy high school and university learners. Unlike traditional textbooks, our platform offers <b>(2) _______</b> that adapt to your personal learning pace and vocabulary level. Each five-minute lesson focuses on authentic dialogues <b>(3) _______</b> by native speakers from across the English-speaking world. Learners can also receive instant pronunciation feedback and connect <b>(4) _______</b> study partners from over forty countries. Many students who previously felt shy about speaking English have <b>(5) _______</b> remarkable progress after just six weeks of daily practice. Don't hesitate <b>(6) _______</b> our free fourteen-day trial today and unlock a world of global opportunities!</p></blockquote>`,
        stem: 'Choose the option that best fits blank <b>(1)</b>:',
        options: ['innovate', 'innovation', 'innovative', 'innovatively'],
        answer: 'C',
      },
      {
        stem: 'Choose the option that best fits blank <b>(2)</b>:',
        options: [
          'speaking interactive lessons',
          'lessons interactive speaking',
          'interactive lessons speaking',
          'interactive speaking lessons',
        ],
        answer: 'D',
      },
      {
        stem: 'Choose the option that best fits blank <b>(3)</b>:',
        options: ['recording', 'recorded', 'are recorded', 'which recorded'],
        answer: 'B',
      },
      {
        stem: 'Choose the option that best fits blank <b>(4)</b>:',
        options: ['with', 'for', 'at', 'on'],
        answer: 'A',
      },
      {
        stem: 'Choose the option that best fits blank <b>(5)</b>:',
        options: ['done', 'taken', 'made', 'put'],
        answer: 'C',
      },
      {
        stem: 'Choose the option that best fits blank <b>(6)</b>:',
        options: ['trying', 'to try', 'try', 'tried'],
        answer: 'B',
      },

      // --- Questions 7–12: Leaflet Cloze ---
      {
        leadHtml: `<p><b><i>Read the following leaflet and mark the letter A, B, C, or D on your answer sheet to indicate the option that best fits each of the numbered blanks from 7 to 12.</i></b></p>
<blockquote><p style="text-align:center"><b>GREEN CAMPUS, BRIGHTER FUTURE!</b></p>
<p>Every day, our school community generates kilograms of avoidable waste. Small daily adjustments, however, can build lasting environmental habits for students and <b>(7) _______</b> members of the local neighbourhood.</p>
<p><b>Simple actions you can start this week:</b></p>
<p>• <b>Rethink single-use plastics:</b> Try to <b>(8) _______</b> disposable cups, straws, and food containers by bringing a reusable bottle and lunchbox from home.</p>
<p>• <b>Sort your rubbish properly:</b> Place paper, glass, and clean metal cans in the blue <b>(9) _______</b> bins located on every floor rather than throwing everything into general waste.</p>
<p>• <b>Save classroom electricity:</b> <b>(10) _______</b> leaving lights and fans running during break time, assign a weekly eco-monitor in your class to switch them off before leaving the room.</p>
<p>• <b>Reduce food waste at the canteen:</b> Taking only what you can finish helps lower the <b>(11) _______</b> of leftover food sent to landfills each month.</p>
<p>• <b>Donate and share:</b> At the end of each term, pass on gently used textbooks, uniforms, and other useful <b>(12) _______</b> to younger students through our Green Exchange corner.</p></blockquote>`,
        stem: 'Choose the option that best fits blank <b>(7)</b>:',
        options: ['another', 'other', 'others', 'the others'],
        answer: 'B',
      },
      {
        stem: 'Choose the option that best fits blank <b>(8)</b>:',
        options: ['cut down on', 'keep up with', 'get along with', 'look forward to'],
        answer: 'A',
      },
      {
        stem: 'Choose the option that best fits blank <b>(9)</b>:',
        options: ['pollution', 'conservation', 'recycling', 'deforestation'],
        answer: 'C',
      },
      {
        stem: 'Choose the option that best fits blank <b>(10)</b>:',
        options: ['In spite of', 'Because of', 'On behalf of', 'Instead of'],
        answer: 'D',
      },
      {
        stem: 'Choose the option that best fits blank <b>(11)</b>:',
        options: ['number', 'amount', 'variety', 'range'],
        answer: 'B',
      },
      {
        stem: 'Choose the option that best fits blank <b>(12)</b>:',
        options: ['items', 'ingredients', 'qualities', 'species'],
        answer: 'A',
      },

      // --- Questions 13–17: Utterance / Letter / Paragraph Arrangement ---
      {
        leadHtml: `<p><b><i>Mark the letter A, B, C, or D on your answer sheet to indicate the best arrangement of utterances or sentences to make a meaningful exchange or text in each of the following questions from 13 to 17.</i></b></p>`,
        stem: `a. Linh: That's right! I've been cycling around the lake every morning before school, and it helps me focus much better in class.<br/>b. Nam: That sounds awesome. Maybe I should join you this weekend!<br/>c. Nam: Hi, Linh! You look really energetic today. Have you started a new fitness routine?`,
        options: ['a – c – b', 'b – a – c', 'c – b – a', 'c – a – b'],
        answer: 'D',
      },
      {
        stem: `a. Hoa: It is, especially the chemistry and physics modules, but I want to work on clean water solutions for rural communities.<br/>b. Minh: Have you decided which university major you are going to apply for next year?<br/>c. Minh: Why environmental engineering? Isn't it quite challenging?<br/>d. Minh: That's such a meaningful goal. I'm sure your passion will help you succeed!<br/>e. Hoa: I'm thinking of studying environmental engineering.`,
        options: [
          'b – e – c – a – d',
          'b – c – e – a – d',
          'e – b – c – a – d',
          'b – e – a – c – d',
        ],
        answer: 'A',
      },
      {
        stem: `Hi David,<br/>a. During the morning, we helped guide international visitors and explained the history of the ancient stone stelae in English.<br/>b. I'd love to hear about any community activities you've taken part in recently—write back soon!<br/>c. Thanks so much for your last email and for sending those photos from your school's cultural festival.<br/>d. Although I felt nervous at first, talking with tourists from different countries really boosted my speaking confidence.<br/>e. I'm writing to tell you about an exciting heritage volunteer programme that my class joined last Saturday at the Temple of Literature.<br/>Best wishes,<br/>Tuan`,
        options: [
          'e – c – a – d – b',
          'c – e – d – a – b',
          'c – e – a – d – b',
          'c – a – e – d – b',
        ],
        answer: 'C',
      },
      {
        stem: `a. Today, spending two quiet hours in the studio every Sunday leaves me feeling refreshed and far better prepared for the week ahead.<br/>b. Gradually, however, careful practice taught me patience and showed me that mistakes are simply part of mastering any craft.<br/>c. At the beginning of grade 12, I signed up for a weekend pottery workshop near my neighbourhood to take a break from exam preparation.<br/>d. Over the past year, I have discovered that picking up a practical skill outside the classroom can completely transform how I manage stress.<br/>e. At first, shaping wet clay on a spinning wheel proved far more difficult than I had expected, and my early bowls kept collapsing.`,
        options: [
          'd – c – e – b – a',
          'd – e – c – b – a',
          'c – d – e – b – a',
          'd – c – b – e – a',
        ],
        answer: 'A',
      },
      {
        stem: `a. In addition to controlling floods, rooftop plants provide natural insulation that cools buildings and lowers summer air-conditioning costs.<br/>b. Consequently, rooftop gardening is no longer viewed merely as an architectural trend, but as a practical investment in climate-resilient cities.<br/>c. These elevated spaces absorb rainwater during heavy storms, helping reduce the burden on ageing city drainage systems.<br/>d. Local residents also benefit socially because shared rooftop plots allow neighbours to grow fresh vegetables together and strengthen community ties.<br/>e. As major cities expand rapidly, many urban planners are turning unused concrete rooftops into vibrant green gardens.`,
        options: [
          'e – a – c – d – b',
          'c – e – a – d – b',
          'e – c – d – a – b',
          'e – c – a – d – b',
        ],
        answer: 'D',
      },

      // --- Questions 18–22: Sentence / Clause Insertion Cloze ---
      {
        leadHtml: `<p><b><i>Read the following passage and mark the letter A, B, C, or D on your answer sheet to indicate the option that best fits each of the numbered blanks from 18 to 22.</i></b></p>
<blockquote><p>Artificial intelligence (AI), once associated mainly with entertainment and consumer apps, <b>(18) _______</b>. Across the world, scientists and engineers are deploying machine-learning models to tackle urgent environmental problems, from forecasting extreme weather to cutting industrial carbon emissions.</p>
<p>One of the most promising applications lies in renewable energy management. Because sunlight and wind speeds fluctuate throughout the day, balancing electricity supply and demand has long challenged power companies. Modern smart grids now rely on predictive software, <b>(19) _______</b>. As a result, clean energy is wasted far less frequently, and reliance on backup coal plants steadily declines.</p>
<p>Beyond the power sector, AI is also reshaping sustainable agriculture. <b>(20) _______</b>. By combining drone photographs with soil-sensor data, farmers can identify plant diseases early and apply water or fertiliser only where crops genuinely need it.</p>
<p><b>(21) _______</b>, researchers warn that training large AI models consumes substantial amounts of electricity and cooling water. To ensure that digital progress truly supports the planet, technology companies must power their data centres with renewable energy and design more energy-efficient chips. Only when innovation goes hand in hand with environmental responsibility <b>(22) _______</b>.</p></blockquote>`,
        stem: 'Choose the option that best fits blank <b>(18)</b>:',
        options: [
          'has rapidly become a powerful tool for green innovation',
          'becoming a powerful tool for green innovation rapidly',
          'which has rapidly become a powerful tool for green innovation',
          'that it has rapidly become a powerful tool for green innovation',
        ],
        answer: 'A',
      },
      {
        stem: 'Choose the option that best fits blank <b>(19)</b>:',
        options: [
          'that estimates hourly energy output and adjusts distribution automatically',
          'which estimates hourly energy output and adjusts distribution automatically',
          'it estimates hourly energy output and adjusts distribution automatically',
          'whose hourly energy output estimates and adjusts distribution automatically',
        ],
        answer: 'B',
      },
      {
        stem: 'Choose the option that best fits blank <b>(20)</b>:',
        options: [
          'Traditional farming methods have completely disappeared in every developing country',
          'Consequently, most agricultural workers have stopped using water and natural fertilisers altogether',
          'In particular, intelligent monitoring tools help growers make precise, data-driven decisions in the field',
          'However, solar panels are rarely installed near rural farms due to high transport fees',
        ],
        answer: 'C',
      },
      {
        stem: 'Choose the option that best fits blank <b>(21)</b>:',
        options: [
          'Although these encouraging environmental breakthroughs',
          'Because of these encouraging environmental breakthroughs',
          'Despite AI offers many encouraging environmental breakthroughs',
          'Despite these encouraging environmental breakthroughs',
        ],
        answer: 'D',
      },
      {
        stem: 'Choose the option that best fits blank <b>(22)</b>:',
        options: [
          'AI can fulfil its promise as a force for sustainability',
          'can AI fulfil its promise as a force for sustainability',
          'AI will have fulfilled its promise as a force for sustainability',
          'does AI fulfilling its promise as a force for sustainability',
        ],
        answer: 'B',
      },

      // --- Questions 23–30: Reading Comprehension Passage 1 (8 questions) ---
      {
        leadHtml: `<p><b><i>Read the following passage and mark the letter A, B, C, or D on your answer sheet to indicate the best answer to each of the following questions from 23 to 30.</i></b></p>
<blockquote><p>Rapid urbanisation has reshaped skylines across Asia, bringing modern transit networks, high-rise housing, and bustling commercial districts. Yet as cities expand outward and upward, historic neighbourhoods often face mounting pressure to give way to concrete towers. Urban planners increasingly recognise that true progress cannot be measured solely by economic output; a city's character also depends on the living heritage preserved within its older streets.</p>
<p>In several Vietnamese cities, local authorities and community groups are adopting adaptive reuse rather than demolition. Century-old tube houses, colonial villas, and traditional craft workshops are carefully <b>restored</b> and converted into public libraries, boutique museums, or creative studios. By giving ageing structures fresh functions, communities protect architectural memory while generating steady revenue for ongoing maintenance.</p>
<p>Preserving heritage districts also brings unexpected social and environmental advantages. <u>Refurbishing existing buildings requires far less energy and raw material than constructing brand-new complexes from scratch.</u> Moreover, historic neighbourhoods are typically walkable and shaded, which encourages daily interaction and lowers car use. Equally important, <b>they</b> serve as open-air classrooms where younger generations can experience local festivals, folk crafts, and traditional cuisine first-hand.</p>
<p>Achieving a delicate balance between growth and conservation remains challenging. Rising land prices can still push long-time residents out of historic centres if protective policies are weak. Nevertheless, cities that combine heritage preservation with thoughtful public transport and affordable housing prove that tradition and modernity can <b>thrive</b> side by side.</p></blockquote>`,
        stem: 'Which of the following is <b>NOT</b> mentioned in paragraph 1 as a feature brought by rapid urbanisation?',
        options: [
          'modern transit networks',
          'bustling commercial districts',
          'expanded coastal farmlands',
          'high-rise housing',
        ],
        answer: 'C',
      },
      {
        stem: 'The word "<b>thrive</b>" in paragraph 4 is <b>OPPOSITE</b> in meaning to _______.',
        options: ['decline', 'flourish', 'expand', 'prosper'],
        answer: 'A',
      },
      {
        stem: 'The word "<b>they</b>" in paragraph 3 refers to _______.',
        options: [
          'brand-new complexes',
          'historic neighbourhoods',
          'local festivals',
          'younger generations',
        ],
        answer: 'B',
      },
      {
        stem: 'The word "<b>restored</b>" in paragraph 2 could be best replaced by _______.',
        options: ['abandoned', 'demolished', 'replaced', 'renovated'],
        answer: 'D',
      },
      {
        stem: 'Which of the following best paraphrases the underlined sentence in paragraph 3?',
        options: [
          'Upgrading existing buildings uses roughly the same amount of energy as constructing new complexes.',
          'Brand-new complexes require no raw material when they are built inside historic districts.',
          'Constructing completely new complexes consumes significantly more energy and raw material than upgrading old structures.',
          'Refurbishing old structures is more wasteful in energy terms than building from scratch.',
        ],
        answer: 'C',
      },
      {
        stem: 'Which of the following is <b>TRUE</b> according to the passage?',
        options: [
          'Converting old structures into new venues can help fund their continued upkeep.',
          'Adaptive reuse involves tearing down historic workshops to widen city streets.',
          'Rising property prices help long-time residents stay comfortably in historic centres.',
          'Urban planners believe economic output is the sole measure of a city\'s success.',
        ],
        answer: 'A',
      },
      {
        stem: 'In which paragraph does the writer explain how heritage neighbourhoods help young people learn about local traditions?',
        options: ['Paragraph 1', 'Paragraph 2', 'Paragraph 3', 'Paragraph 4'],
        answer: 'C',
      },
      {
        stem: 'In which paragraph does the writer warn about the threat of rising land prices to long-time residents?',
        options: ['Paragraph 1', 'Paragraph 2', 'Paragraph 3', 'Paragraph 4'],
        answer: 'D',
      },

      // --- Questions 31–40: Reading Comprehension Passage 2 (10 questions) ---
      {
        leadHtml: `<p><b><i>Read the following passage and mark the letter A, B, C, or D on your answer sheet to indicate the best answer to each of the following questions from 31 to 40.</i></b></p>
<blockquote><p><b>[I]</b> For many teenagers today, waking up begins not with sunlight, but with the glow of a smartphone screen. <b>[II]</b> Constant notifications from messaging apps, short-video feeds, and study groups keep young minds in a state of near-continuous alert from dawn until midnight. <b>[III]</b> While digital platforms offer undeniable conveniences for learning and friendship, growing evidence links unchecked screen time to shallow sleep, shortened attention spans, and heightened anxiety. <b>[IV]</b></p>
<p>In response, an increasing number of students and schools are experimenting with a "digital detox"—a deliberate period of stepping away from non-essential devices. Rather than quitting technology permanently, most participants adopt practical boundaries, such as keeping phones out of bedrooms at night, turning off social media alerts during homework hours, or declaring screen-free Sundays. Initially, many teenagers experience uneasy feelings about <b>missing out on</b> jokes and updates in group chats. However, follow-up surveys after two-week detox trials show that <b>they</b> usually fade within a few days, giving way to deeper sleep and calmer moods.</p>
<p>Schools that pilot phone-free lunchtimes and outdoor clubs have observed equally <b>notable</b> shifts. Without screens competing for their focus, students spend more time chatting face to face, playing team sports, and engaging in hands-on hobbies such as sketching or cooking. Teachers also note that adolescents who take regular breaks from scrolling demonstrate stronger concentration during complex reading tasks. <u>A temporary pause from online noise allows the developing brain to rest, reflect, and rebuild sustained attention.</u></p>
<p>Still, psychologists emphasise that digital detoxes work best when young people design the rules themselves rather than having strict bans imposed from above. When teenagers understand how algorithms capture their attention and willingly set realistic limits, healthier habits are far more likely to endure long after a short challenge ends. Ultimately, a successful digital detox is not about rejecting the modern world, but about reclaiming conscious control over how time and attention are spent.</p></blockquote>`,
        stem: 'Where in paragraph 1 does the following sentence best fit?<br/><i>"Faced with these mounting pressures, both educators and teenagers have started searching for healthier ways to live alongside technology."</i>',
        options: ['[I]', '[II]', '[III]', '[IV]'],
        answer: 'D',
      },
      {
        stem: 'The phrase "<b>missing out on</b>" in paragraph 2 could be best replaced by _______.',
        options: [
          'taking control of',
          'failing to experience',
          'growing tired of',
          'keeping track of',
        ],
        answer: 'B',
      },
      {
        stem: 'The word "<b>they</b>" in paragraph 2 refers to _______.',
        options: [
          'uneasy feelings',
          'group chats',
          'follow-up surveys',
          'practical boundaries',
        ],
        answer: 'A',
      },
      {
        stem: 'According to paragraph 2, which of the following is <b>NOT</b> mentioned as a practical boundary used in a digital detox?',
        options: [
          'leaving smartphones outside bedrooms overnight',
          'silencing social media notifications while studying',
          'deleting all personal and school accounts permanently',
          'setting aside Sundays as screen-free days',
        ],
        answer: 'C',
      },
      {
        stem: 'Which of the following best summarises paragraph 3?',
        options: [
          'Phone-free lunchtimes have led students to neglect academic reading in favour of cooking and sketching.',
          'Regular breaks from screens foster face-to-face engagement and boost adolescents\' concentration.',
          'Schools have replaced all digital homework platforms with outdoor team sports and art clubs.',
          'Teachers report that adolescents rarely notice any change in focus after stepping away from phones.',
        ],
        answer: 'B',
      },
      {
        stem: 'The word "<b>notable</b>" in paragraph 3 is <b>OPPOSITE</b> in meaning to _______.',
        options: ['remarkable', 'significant', 'obvious', 'insignificant'],
        answer: 'D',
      },
      {
        stem: 'Which of the following is <b>TRUE</b> according to the passage?',
        options: [
          'A digital detox requires teenagers to abandon smartphones and the internet forever.',
          'Digital platforms bring no benefits whatsoever to teenagers\' education or friendships.',
          'Teenagers\' initial discomfort during a digital detox typically disappears within a few days.',
          'Strict bans imposed by adults are the most effective way to build lasting digital habits.',
        ],
        answer: 'C',
      },
      {
        stem: 'Which of the following best paraphrases the underlined sentence in paragraph 3?',
        options: [
          'Taking a brief break from digital distractions gives young minds the space to recover and restore deep focus.',
          'Permanently disconnecting from the internet is the only way a teenage brain can avoid fatigue.',
          'Online noise prevents teenagers from developing any ability to reflect on their studies.',
          'Sustained attention can be maintained without resting as long as teenagers mute their notifications.',
        ],
        answer: 'A',
      },
      {
        stem: 'Which of the following can be inferred from the passage?',
        options: [
          'Short-video feeds have already been outlawed in most secondary schools worldwide.',
          'Involving teenagers in setting their own screen limits leads to more lasting habits than rigid adult-imposed bans.',
          'Teenagers who complete a two-week digital detox never experience exam stress again.',
          'Social media algorithms are built primarily to encourage longer, uninterrupted sleep.',
        ],
        answer: 'B',
      },
      {
        stem: 'Which of the following best summarises the passage?',
        options: [
          'Smartphones have ruined teenagers\' academic performance and must be banned from both homes and schools.',
          'Because online platforms cause constant anxiety, teenagers should replace all digital learning tools with outdoor sports.',
          'Two-week digital detox trials show that adolescents cannot overcome their fear of missing out on group chats.',
          'Purposeful, self-guided breaks from excessive screen use can improve teenagers\' sleep, focus, and social well-being while helping them build lasting control over technology.',
        ],
        answer: 'D',
      },
    ],
  }),

  // =========================================================================
  // 2. TIẾNG ANH 10 — GIỮA HỌC KÌ I (GLOBAL SUCCESS · UNITS 1–3)
  //    28 câu TN × 0,25đ (7,0đ) + 6 câu Tự luận × 0,5đ (3,0đ) = 10,0 điểm
  // =========================================================================
  buildCommunityExam({
    slug: 'de-kiem-tra-giua-ky-i-tieng-anh-10-global-success-family-life-a1111111-1111-4111-8111-111111111120',
    title: 'Đề ôn tập giữa kì I Tiếng Anh 10 (Global Success · Units 1–3)',
    subject: 'tieng-anh',
    grade: 10,
    author: 'Cô Phương Thảo',
    copies: 71,
    durationMinutes: 60,
    examStandard: 'Chuẩn Global Success · CV 7991 (7đ TN + 3đ TL)',
    departmentLine: 'BỘ ĐỀ ÔN TẬP THAM KHẢO',
    schoolLine: 'BIÊN SOẠN: CÔ PHƯƠNG THẢO',
    examHeading: 'ĐỀ ÔN TẬP THAM KHẢO GIỮA HỌC KÌ I',
    subjectGradeLine: 'Môn: TIẾNG ANH — Lớp 10 (Global Success)',
    code: '1001',
    numbering: 'continuous',
    mcTitle: 'PHẦN I. TRẮC NGHIỆM KHÁCH QUAN (28 câu · 7,0 điểm)',
    mcNote: 'Thí sinh trả lời từ câu 1 đến câu 28. Mỗi câu đúng được 0,25 điểm.',
    mcPointsEach: '0,25',
    mc: [
      // --- Q1–Q2: Pronunciation ---
      {
        leadHtml: `<p><b><i>Mark the letter A, B, C, or D to indicate the word whose underlined part differs from the other three in pronunciation in each of the following questions.</i></b></p>`,
        stem: 'Choose the word with a different underlined sound:',
        options: ['<u>ch</u>ore', '<u>ch</u>arity', '<u>ch</u>aracter', '<u>ch</u>eck'],
        answer: 'C',
      },
      {
        stem: 'Choose the word with a different underlined sound:',
        options: ['r<u>u</u>bbish', 'm<u>u</u>sic', 'tr<u>u</u>mpet', 'j<u>u</u>dge'],
        answer: 'B',
      },

      // --- Q3–Q4: Primary Stress ---
      {
        leadHtml: `<p><b><i>Mark the letter A, B, C, or D to indicate the word that differs from the other three in the position of primary stress in each of the following questions.</i></b></p>`,
        stem: 'Choose the word with a different primary stress pattern:',
        options: ['perform', 'trumpet', 'talent', 'singer'],
        answer: 'A',
      },
      {
        stem: 'Choose the word with a different primary stress pattern:',
        options: ['character', 'gratitude', 'instrument', 'organic'],
        answer: 'D',
      },

      // --- Q5–Q14: Vocabulary & Grammar (Units 1–3) ---
      {
        leadHtml: `<p><b><i>Mark the letter A, B, C, or D to indicate the correct answer to each of the following questions.</i></b></p>`,
        stem: 'My brother usually _______ the washing-up after dinner, but today he is studying for his biology test.',
        options: ['do', 'does', 'is doing', 'did'],
        answer: 'B',
      },
      {
        stem: 'In many modern families, both parents share the household _______ equally so that nobody feels exhausted.',
        options: ['hobbies', 'groceries', 'chores', 'talents'],
        answer: 'C',
      },
      {
        stem: 'My father is the _______ of our family, while my mother manages the household finances and works part-time.',
        options: ['breadwinner', 'audience', 'competitor', 'volunteer'],
        answer: 'A',
      },
      {
        stem: 'Look at those dark clouds gathering over the stadium! It _______ very soon.',
        options: ['rains', 'will rain', 'has rained', 'is going to rain'],
        answer: 'D',
      },
      {
        stem: 'Over three hundred young trees _______ around the school playground by the Youth Union last Sunday.',
        options: ['planted', 'were planted', 'are planted', 'have planted'],
        answer: 'B',
      },
      {
        stem: 'Walking or cycling to school instead of going by motorbike is a simple way to reduce your _______.',
        options: [
          'carbon footprint',
          'natural resource',
          'musical instrument',
          'household appliance',
        ],
        answer: 'A',
      },
      {
        stem: 'Remember to unplug electrical _______ when they are not in use to save energy at home.',
        options: ['emissions', 'habits', 'appliances', 'footprints'],
        answer: 'C',
      },
      {
        stem: 'Lan practised the piano tirelessly for months, _______ she won first prize at the regional music contest.',
        options: ['but', 'or', 'yet', 'so'],
        answer: 'D',
      },
      {
        stem: 'The strict music teacher made all the choir members _______ the chorus three times before the rehearsal ended.',
        options: ['repeat', 'to repeat', 'repeating', 'repeated'],
        answer: 'A',
      },
      {
        stem: 'After receiving positive feedback from the judges, the young band decided _______ their debut single online.',
        options: ['upload', 'uploading', 'to upload', 'uploaded'],
        answer: 'C',
      },

      // --- Q15–Q16: Closest & Opposite Meaning ---
      {
        leadHtml: `<p><b><i>Mark the letter A, B, C, or D to indicate the word(s) CLOSEST in meaning to the underlined word(s) in the following question.</i></b></p>`,
        stem: 'The judges were amazed by how <u>talented</u> the fifteen-year-old pianist was during the live round.',
        options: ['careless', 'gifted', 'ordinary', 'nervous'],
        answer: 'B',
      },
      {
        leadHtml: `<p><b><i>Mark the letter A, B, C, or D to indicate the word(s) OPPOSITE in meaning to the underlined word(s) in the following question.</i></b></p>`,
        stem: 'We should <u>cut down on</u> plastic packaging if we want to keep our oceans clean.',
        options: ['reduce', 'limit', 'decrease', 'increase'],
        answer: 'D',
      },

      // --- Q17–Q22: Cloze Passage (~150 words on Green Living at School) ---
      {
        leadHtml: `<p><b><i>Read the following passage and mark the letter A, B, C, or D to indicate the correct word or phrase that best fits each of the numbered blanks from 17 to 22.</i></b></p>
<blockquote><p>Building a green school starts with everyday habits shared by both teachers and students. At Nguyen Gia Thieu High School, the Go Green Club was <b>(17) _______</b> two years ago to raise environmental awareness across the campus. Every Friday afternoon, club volunteers collect plastic bottles and waste paper from classroom bins so that the materials can be <b>(18) _______</b> properly. In addition, the school has installed solar-powered lamps along the walkways, <b>(19) _______</b> helps lower monthly electricity bills significantly. Students are also encouraged to bring personal water bottles <b>(20) _______</b> buying single-use plastic drinks at the canteen. Last month, the club organised a "Green Market" where classes exchanged second-hand books and potted plants. The event attracted hundreds of participants and proved that adopting a <b>(21) _______</b> lifestyle does not require expensive equipment—only consistent effort and a willingness to <b>(22) _______</b> responsibility for our shared planet.</p></blockquote>`,
        stem: 'Choose the option that best fits blank <b>(17)</b>:',
        options: ['set up', 'given up', 'turned down', 'put off'],
        answer: 'A',
      },
      {
        stem: 'Choose the option that best fits blank <b>(18)</b>:',
        options: ['recycle', 'recycling', 'recycled', 'recycler'],
        answer: 'C',
      },
      {
        stem: 'Choose the option that best fits blank <b>(19)</b>:',
        options: ['who', 'which', 'that', 'where'],
        answer: 'B',
      },
      {
        stem: 'Choose the option that best fits blank <b>(20)</b>:',
        options: ['because of', 'in spite of', 'due to', 'instead of'],
        answer: 'D',
      },
      {
        stem: 'Choose the option that best fits blank <b>(21)</b>:',
        options: ['sustainable', 'sustain', 'sustainably', 'sustainability'],
        answer: 'A',
      },
      {
        stem: 'Choose the option that best fits blank <b>(22)</b>:',
        options: ['make', 'do', 'take', 'bring'],
        answer: 'C',
      },

      // --- Q23–Q28: Reading Comprehension (~200 words on The Power of Music in Daily Life) ---
      {
        leadHtml: `<p><b><i>Read the following passage and mark the letter A, B, C, or D to indicate the correct answer to each of the following questions from 23 to 28.</i></b></p>
<blockquote><p>Music has accompanied human societies for thousands of years, serving as far more than simple entertainment. Whether it is a soft lullaby sung to a child, a lively folk tune played at a village festival, or an energetic pop track streamed on headphones, music has a unique ability to shape our emotions and bring people together.</p>
<p>Scientific studies reveal that listening to music directly influences brain activity. Calm instrumental melodies, for example, can slow down a racing heartbeat and lower stress hormones after a demanding day at school or work. On the other hand, upbeat rhythms often <b>boost</b> energy and motivation, which explains why many athletes and students enjoy playing favourite playlists while exercising. Research also suggests that learning to play a musical instrument, such as the guitar or piano, strengthens memory, coordination, and patience over time.</p>
<p>Beyond personal well-being, music acts as a bridge across cultures and generations. Traditional music preserves historical stories and local values, passing <b>them</b> down from grandparents to younger family members. Meanwhile, international concerts and online platforms allow teenagers from different continents to share melodies and appreciate diverse artistic traditions. In a fast-paced digital world, music remains a universal language that comforts, inspires, and unites us.</p></blockquote>`,
        stem: 'What is the main idea of the passage?',
        options: [
          'The history of modern pop concerts around the world',
          'The emotional, mental, and cultural benefits of music in human life',
          'Why teenagers should avoid listening to music while studying',
          'How to become a professional guitar or piano player',
        ],
        answer: 'B',
      },
      {
        stem: 'According to paragraph 2, calm instrumental melodies can help people _______.',
        options: [
          'reduce stress after a tiring day',
          'run faster during school sports competitions',
          'memorise song lyrics more quickly',
          'compose folk tunes for village festivals',
        ],
        answer: 'A',
      },
      {
        stem: 'Which of the following is <b>NOT</b> mentioned in paragraph 2 as a benefit of learning to play a musical instrument?',
        options: ['memory', 'coordination', 'patience', 'financial wealth'],
        answer: 'D',
      },
      {
        stem: 'The word "<b>them</b>" in paragraph 3 refers to _______.',
        options: [
          'international concerts',
          'younger family members',
          'historical stories and local values',
          'online platforms',
        ],
        answer: 'C',
      },
      {
        stem: 'The word "<b>boost</b>" in paragraph 2 is <b>CLOSEST</b> in meaning to _______.',
        options: ['reduce', 'increase', 'hide', 'ignore'],
        answer: 'B',
      },
      {
        stem: 'Which of the following is <b>TRUE</b> according to the passage?',
        options: [
          'Music only serves as a form of simple entertainment in modern society.',
          'Upbeat music is rarely listened to during physical exercise.',
          'Traditional music plays no role in connecting different generations.',
          'Online platforms help young people worldwide discover diverse musical traditions.',
        ],
        answer: 'D',
      },
    ],
    essayTitle: 'PHẦN II. TỰ LUẬN (6 câu · 3,0 điểm)',
    essayNote: 'Thí sinh làm từ câu 29 đến câu 34. Mỗi câu đúng được 0,5 điểm.',
    essay: [
      {
        leadHtml: `<p><b><i>Rewrite or combine the following sentences without changing their original meanings (Câu 29 – Câu 32).</i></b></p>`,
        stem: 'The students clean the schoolyard every Saturday morning.<br/>→ The schoolyard ________________________________________________.',
        answer: 'The schoolyard is cleaned by the students every Saturday morning.',
        points: '0,5',
        steps: [
          { text: 'Chia đúng động từ bị động thì hiện tại đơn: is cleaned', points: '0,25' },
          { text: 'Hoàn chỉnh đúng trật tự câu: The schoolyard is cleaned by the students every Saturday morning.', points: '0,25' },
        ],
      },
      {
        stem: 'It takes my mother thirty minutes to prepare dinner every evening.<br/>→ My mother spends ________________________________________________.',
        answer: 'My mother spends thirty minutes preparing dinner every evening.',
        points: '0,5',
        steps: [
          { text: 'Dùng đúng cấu trúc spend + thời gian + V-ing: spends thirty minutes preparing', points: '0,25' },
          { text: 'Hoàn chỉnh đúng phần còn lại: dinner every evening.', points: '0,25' },
        ],
      },
      {
        stem: 'Combine the two sentences into a compound sentence using <b>so</b>:<br/>The band performed passionately on stage. The audience cheered loudly.<br/>→ ________________________________________________________________.',
        answer: 'The band performed passionately on stage, so the audience cheered loudly.',
        points: '0,5',
        steps: [
          { text: 'Nối đúng hai mệnh đề bằng dấu phẩy và liên từ so', points: '0,25' },
          { text: 'Viết đúng chính tả và viết thường "the audience": The band performed passionately on stage, so the audience cheered loudly.', points: '0,25' },
        ],
      },
      {
        stem: 'My parents allow me to attend the school music festival this weekend.<br/>→ My parents let ________________________________________________.',
        answer: 'My parents let me attend the school music festival this weekend.',
        points: '0,5',
        steps: [
          { text: 'Dùng đúng cấu trúc let + O + V (nguyên thể không to): let me attend', points: '0,25' },
          { text: 'Hoàn chỉnh đúng phần còn lại: the school music festival this weekend.', points: '0,25' },
        ],
      },
      {
        leadHtml: `<p><b><i>Build or rearrange the given words and phrases to make complete, meaningful sentences (Câu 33 – Câu 34).</i></b></p>`,
        stem: 'Make a complete sentence using the prompts (make any necessary changes):<br/>Sharing / household chores / help / strengthen / family bonds / every day.<br/>→ ________________________________________________________________.',
        answer: 'Sharing household chores helps strengthen family bonds every day.',
        points: '0,5',
        steps: [
          { text: 'Chia đúng động từ số ít với chủ ngữ danh động từ: Sharing household chores helps', points: '0,25' },
          { text: 'Hoàn chỉnh đúng cấu trúc: strengthen (hoặc to strengthen) family bonds every day.', points: '0,25' },
        ],
      },
      {
        stem: 'Rearrange the words and phrases to make a complete sentence:<br/>are / this Sunday / going to / plant / in the park / more trees / The volunteers / .<br/>→ ________________________________________________________________.',
        answer: 'The volunteers are going to plant more trees in the park this Sunday.',
        points: '0,5',
        steps: [
          { text: 'Đặt đúng chủ ngữ và cấu trúc tương lai gần: The volunteers are going to plant more trees', points: '0,25' },
          { text: 'Đặt đúng trạng ngữ nơi chốn trước thời gian: in the park this Sunday.', points: '0,25' },
        ],
      },
    ],
  }),

  // =========================================================================
  // 3. TIẾNG ANH 7 — GIỮA HỌC KÌ I (HOBBIES & HEALTHY LIVING · GLOBAL SUCCESS)
  //    28 câu TN × 0,25đ (7,0đ) + 6 câu Tự luận × 0,5đ (3,0đ) = 10,0 điểm
  // =========================================================================
  buildCommunityExam({
    slug: 'de-kiem-tra-giua-ky-i-tieng-anh-7-hobbies-and-healthy-living-a1111111-1111-4111-8111-111111111121',
    title: 'Đề ôn tập giữa kì I Tiếng Anh 7 — Hobbies & Healthy Living',
    subject: 'tieng-anh',
    grade: 7,
    author: 'Cô Hồng Nhung',
    copies: 57,
    durationMinutes: 60,
    examStandard: 'Chuẩn Công văn 7991 · 7đ TN + 3đ TL',
    departmentLine: 'BỘ ĐỀ ÔN TẬP THAM KHẢO',
    schoolLine: 'BIÊN SOẠN: CÔ HỒNG NHUNG',
    examHeading: 'ĐỀ ÔN TẬP THAM KHẢO GIỮA HỌC KÌ I',
    subjectGradeLine: 'Môn: TIẾNG ANH — Lớp 7 (Global Success)',
    code: '701',
    numbering: 'continuous',
    mcTitle: 'PHẦN I. TRẮC NGHIỆM KHÁCH QUAN (28 câu · 7,0 điểm)',
    mcNote: 'Thí sinh trả lời từ câu 1 đến câu 28. Mỗi câu đúng được 0,25 điểm.',
    mcPointsEach: '0,25',
    mc: [
      // --- Q1–Q2: Pronunciation ---
      {
        leadHtml: `<p><b><i>Mark the letter A, B, C, or D to indicate the word whose underlined part differs from the other three in pronunciation in each of the following questions.</i></b></p>`,
        stem: 'Choose the word with a different underlined sound:',
        options: ['teach<u>er</u>', 'wat<u>er</u>', 'flow<u>er</u>', 'pref<u>er</u>'],
        answer: 'D',
      },
      {
        stem: 'Choose the word with a different underlined sound:',
        options: ['help<u>ed</u>', 'cook<u>ed</u>', 'collect<u>ed</u>', 'wash<u>ed</u>'],
        answer: 'C',
      },

      // --- Q3–Q4: Stress ---
      {
        leadHtml: `<p><b><i>Mark the letter A, B, C, or D to indicate the word that differs from the other three in the position of primary stress in each of the following questions.</i></b></p>`,
        stem: 'Choose the word with a different primary stress pattern:',
        options: ['hobby', 'collect', 'garden', 'model'],
        answer: 'B',
      },
      {
        stem: 'Choose the word with a different primary stress pattern:',
        options: ['protect', 'healthy', 'habit', 'active'],
        answer: 'A',
      },

      // --- Q5–Q16: Vocabulary & Grammar (12 questions, Units 1–3) ---
      {
        leadHtml: `<p><b><i>Mark the letter A, B, C, or D to indicate the correct answer to each of the following questions.</i></b></p>`,
        stem: 'My sister enjoys _______ dolls and old postcards in her free time.',
        options: ['collect', 'to collect', 'collecting', 'collected'],
        answer: 'C',
      },
      {
        stem: 'The school gardening club _______ every Wednesday afternoon behind the library.',
        options: ['meet', 'meets', 'met', 'meeting'],
        answer: 'B',
      },
      {
        stem: 'Building dollhouses requires a lot of _______ because you have to glue tiny wooden pieces carefully.',
        options: ['sunburn', 'litter', 'acne', 'patience'],
        answer: 'D',
      },
      {
        stem: 'Nam hates _______ indoors all weekend, so he often rides his bike to the park.',
        options: ['staying', 'stay', 'stayed', 'stays'],
        answer: 'A',
      },
      {
        stem: 'Reading books in _______ light for a long time can harm your eyes.',
        options: ['fresh', 'dim', 'healthy', 'soft'],
        answer: 'B',
      },
      {
        stem: 'Remember to wear a hat and put on suncream when you go to the beach, or you will get _______.',
        options: ['chapped lips', 'sore eyes', 'sunburn', 'red spots'],
        answer: 'C',
      },
      {
        stem: 'Drinking too many sweetened _______ every day is bad for your teeth and makes you put on weight.',
        options: ['coloured vegetables', 'green teas', 'fresh fruits', 'soft drinks'],
        answer: 'D',
      },
      {
        stem: 'To keep fit, teenagers should eat more vegetables and _______ at least thirty minutes of exercise daily.',
        options: ['do', 'make', 'play', 'go'],
        answer: 'A',
      },
      {
        stem: 'Last weekend, our class _______ warm coats and storybooks to children in a mountainous village.',
        options: ['give', 'gives', 'gave', 'giving'],
        answer: 'C',
      },
      {
        stem: 'Lan _______ join the beach clean-up yesterday because she had a bad cold.',
        options: ["doesn't", "didn't", "wasn't", "isn't"],
        answer: 'B',
      },
      {
        stem: 'Every Saturday morning, Mai volunteers at a local _______ to read newspapers and chat with elderly people.',
        options: ['bookshop', 'stadium', 'cinema', 'nursing home'],
        answer: 'D',
      },
      {
        stem: 'Student volunteers spent two hours picking up _______ along the riverbank to keep the town clean.',
        options: ['litter', 'textbooks', 'vitamins', 'hobbies'],
        answer: 'A',
      },

      // --- Q17–Q22: Cloze Passage (~130 words on Community Service) ---
      {
        leadHtml: `<p><b><i>Read the following passage and mark the letter A, B, C, or D to indicate the correct word or phrase that best fits each of the numbered blanks from 17 to 22.</i></b></p>
<blockquote><p>Last summer, my friends and I joined a youth volunteer programme in our district. Our main goal was to help disadvantaged people and make our neighbourhood greener. On the first weekend, we <b>(17) _______</b> thirty young trees along the street near our school. The next week, we collected old textbooks, notebooks, and winter clothes from neighbours and <b>(18) _______</b> them to primary school children in a remote commune. We also visited a community centre to <b>(19) _______</b> younger students in Maths and English twice a week. <b>(20) _______</b> the weather was quite hot, everyone worked happily together. Through these meaningful <b>(21) _______</b>, I learnt how to cooperate with others and became much more confident. I truly believe that community service brings joy not only to the people we help, <b>(22) _______</b> also to volunteers themselves.</p></blockquote>`,
        stem: 'Choose the option that best fits blank <b>(17)</b>:',
        options: ['plant', 'planted', 'planting', 'plants'],
        answer: 'B',
      },
      {
        stem: 'Choose the option that best fits blank <b>(18)</b>:',
        options: ['bought', 'borrowed', 'donated', 'kept'],
        answer: 'C',
      },
      {
        stem: 'Choose the option that best fits blank <b>(19)</b>:',
        options: ['tutor', 'protect', 'collect', 'recycle'],
        answer: 'A',
      },
      {
        stem: 'Choose the option that best fits blank <b>(20)</b>:',
        options: ['Because', 'So', 'However', 'Although'],
        answer: 'D',
      },
      {
        stem: 'Choose the option that best fits blank <b>(21)</b>:',
        options: ['activity', 'activities', 'active', 'actively'],
        answer: 'B',
      },
      {
        stem: 'Choose the option that best fits blank <b>(22)</b>:',
        options: ['and', 'or', 'but', 'so'],
        answer: 'C',
      },

      // --- Q23–Q28: Reading Comprehension (~180 words on Healthy Habits for Teenagers) ---
      {
        leadHtml: `<p><b><i>Read the following passage and mark the letter A, B, C, or D to indicate the correct answer to each of the following questions from 23 to 28.</i></b></p>
<blockquote><p>Staying healthy during the teenage years does not require complicated diets or expensive gym memberships. In fact, simple daily habits make the biggest difference to your body and mind.</p>
<p>First, start every morning with a balanced breakfast. Skipping breakfast may leave you feeling tired and unable to concentrate during morning lessons. Throughout the day, try to eat plenty of coloured vegetables, fresh fruit, fish, and tofu, while limiting fast food and sugary soft drinks. Drinking enough clean water also helps keep your skin clear and prevents chapped lips in dry weather.</p>
<p>Second, stay physically active for at least thirty to sixty minutes a day. You can cycle to school, play badminton with classmates, or go swimming at weekends. Regular movement keeps your heart strong and helps you maintain a healthy weight.</p>
<p>Finally, never underestimate the power of good sleep. Most seventh-grade students need about eight to nine hours of sleep each night. Turning off phones and tablets thirty minutes before bedtime allows your eyes to rest and helps you wake up feeling energetic and ready to learn.</p></blockquote>`,
        stem: 'What is the passage mainly about?',
        options: [
          'Simple daily habits that help teenagers stay healthy',
          'How to cook fish and tofu for breakfast',
          'The best sports clubs for seventh-grade students',
          'Why teenagers should buy gym memberships',
        ],
        answer: 'A',
      },
      {
        stem: 'According to paragraph 2, what can happen if you skip breakfast?',
        options: [
          'You will sleep for nine hours at night.',
          'You may feel tired and find it hard to focus in class.',
          'You will avoid getting chapped lips.',
          'You will become stronger in badminton.',
        ],
        answer: 'B',
      },
      {
        stem: 'According to the passage, drinking enough clean water helps _______.',
        options: [
          'replace breakfast every morning',
          'make sugary soft drinks taste sweeter',
          'cure all serious eye problems immediately',
          'keep skin clear and prevent chapped lips',
        ],
        answer: 'D',
      },
      {
        stem: 'Which activity is <b>NOT</b> mentioned in paragraph 3 as a way to stay active?',
        options: [
          'cycling to school',
          'playing badminton',
          'playing basketball',
          'going swimming',
        ],
        answer: 'C',
      },
      {
        stem: 'How many hours of sleep do most seventh-grade students need each night?',
        options: [
          'About eight to nine hours',
          'About five to six hours',
          'About six to seven hours',
          'About ten to twelve hours',
        ],
        answer: 'A',
      },
      {
        stem: 'What should students do thirty minutes before going to bed?',
        options: [
          'Drink a glass of sugary soft drink',
          'Eat a large fast-food meal',
          'Do sixty minutes of hard exercise',
          'Switch off phones and tablets',
        ],
        answer: 'D',
      },
    ],
    essayTitle: 'PHẦN II. TỰ LUẬN (6 câu · 3,0 điểm)',
    essayNote: 'Thí sinh làm từ câu 29 đến câu 34. Mỗi câu đúng được 0,5 điểm.',
    essay: [
      {
        leadHtml: `<p><b><i>Complete, rewrite, or rearrange the following sentences as directed (Câu 29 – Câu 32).</i></b></p>`,
        stem: 'Rewrite the sentence without changing its meaning:<br/>My brother is very interested in making paper planes.<br/>→ My brother enjoys ________________________________________________.',
        answer: 'My brother enjoys making paper planes.',
        points: '0,5',
        steps: [
          { text: 'Dùng đúng cấu trúc enjoy + V-ing: enjoys making', points: '0,25' },
          { text: 'Hoàn chỉnh đúng câu: My brother enjoys making paper planes.', points: '0,25' },
        ],
      },
      {
        stem: 'Combine the two sentences into one simple sentence:<br/>Hoa eats lots of fresh fruit. Hoa eats lots of coloured vegetables.<br/>→ Hoa eats ________________________________________________.',
        answer: 'Hoa eats lots of fresh fruit and coloured vegetables.',
        points: '0,5',
        steps: [
          { text: 'Gộp đúng tân ngữ bằng liên từ and thành một câu đơn (không lặp lại chủ ngữ, động từ)', points: '0,25' },
          { text: 'Hoàn chỉnh đúng chính tả: Hoa eats lots of fresh fruit and coloured vegetables.', points: '0,25' },
        ],
      },
      {
        stem: 'Put the verbs in brackets into the correct past simple form:<br/>Yesterday, our volunteer group (collect) __________ fifty plastic bottles and (clean) __________ the village playground.',
        answer: 'collected – cleaned',
        points: '0,5',
        steps: [
          { text: 'Chia đúng động từ thứ nhất ở thì quá khứ đơn: collected', points: '0,25' },
          { text: 'Chia đúng động từ thứ hai ở thì quá khứ đơn: cleaned', points: '0,25' },
        ],
      },
      {
        stem: 'Rearrange the words to make a meaningful sentence:<br/>fast food / shouldn\'t / Teenagers / too much / eat / every week / .<br/>→ ________________________________________________________________.',
        answer: "Teenagers shouldn't eat too much fast food every week.",
        points: '0,5',
        steps: [
          { text: "Đặt đúng chủ ngữ và động từ khuyết thiếu: Teenagers shouldn't eat", points: '0,25' },
          { text: 'Đặt đúng tân ngữ và trạng ngữ thời gian: too much fast food every week.', points: '0,25' },
        ],
      },
      {
        leadHtml: `<p><b><i>Answer the following questions in complete English sentences (2–3 sentences each) (Câu 33 – Câu 34).</i></b></p>`,
        stem: 'What is your favourite hobby, and why do you enjoy doing it?',
        answer: 'My favourite hobby is gardening. I enjoy watering the plants and growing flowers with my grandmother every weekend because it helps me relax and feel close to nature.',
        points: '0,5',
        steps: [
          { text: 'Nêu rõ sở thích bằng câu hoàn chỉnh đúng ngữ pháp (hiện tại đơn / V-ing)', points: '0,25' },
          { text: 'Giải thích hợp lý lí do yêu thích (1–2 câu, đúng từ vựng và chính tả)', points: '0,25' },
        ],
      },
      {
        stem: 'What did you do recently to keep healthy or help your community?',
        answer: 'Last Sunday, I joined my classmates to pick up litter around our school and plant small trees. I also rode my bike to the park for thirty minutes to stay fit.',
        points: '0,5',
        steps: [
          { text: 'Nêu được ít nhất 1–2 hoạt động phù hợp chủ đề sống khỏe hoặc phục vụ cộng đồng', points: '0,25' },
          { text: 'Sử dụng đúng thì quá khứ đơn, cấu trúc câu và chính tả', points: '0,25' },
        ],
      },
    ],
  }),
];
