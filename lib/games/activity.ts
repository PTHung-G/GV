export const formats = [
  {
    id: "bingo",
    name: "Bingo đáp án",
    family: "Thẻ giấy",
    detail:
      "In phiếu cho lớp, rút câu hỏi trên máy chiếu và đánh dấu đáp án để hoàn thành một hàng.",
    tone: "green",
  },
  {
    id: "wheel",
    name: "Vòng quay câu hỏi",
    family: "Ngẫu nhiên",
    detail: "Quay để chọn một câu chưa chơi. Các đội lần lượt trả lời.",
    tone: "coral",
  },
  {
    id: "tiles",
    name: "Lật ô bí mật",
    family: "Bảng ô",
    detail: "Đội đang chơi chọn một ô số rồi giải câu hỏi ẩn bên dưới.",
    tone: "blue",
  },
  {
    id: "race",
    name: "Đua về đích",
    family: "Thi đội",
    detail: "Mỗi câu trả lời đúng đưa đội tiến thêm một chặng trên đường đua.",
    tone: "green",
  },
  {
    id: "cards",
    name: "Thẻ hai mặt",
    family: "Ghi nhớ",
    detail:
      "Đọc mặt trước, tự trả lời rồi lật thẻ. Các thẻ cần ôn sẽ trở lại cuối lượt.",
    tone: "plum",
  },
  {
    id: "pairs",
    name: "Tìm cặp kiến thức",
    family: "Ghi nhớ",
    detail: "Lật hai thẻ mỗi lượt để ghép câu hỏi với đáp án tương ứng.",
    tone: "amber",
  },
  {
    id: "quick",
    name: "Thử thách 30 giây",
    family: "Thi đội",
    detail:
      "Giải từng câu trước khi đồng hồ hết giờ, sau đó đối chiếu và ghi điểm.",
    tone: "cyan",
  },
  {
    id: "letters",
    name: "Mở chữ đoán từ",
    family: "Ô chữ",
    detail: "Đọc gợi ý rồi mở dần từng chữ cái để tìm từ khóa.",
    tone: "amber",
  },
  {
    id: "sequence",
    name: "Xếp lại đáp án",
    family: "Sắp xếp",
    detail: "Chọn các mảnh theo đúng thứ tự để ghép thành đáp án.",
    tone: "blue",
  },
  {
    id: "listening",
    name: "Nghe và bắt từ",
    family: "Nghe nói",
    detail: "Nghe câu hỏi, trả lời rồi mở văn bản để đối chiếu.",
    tone: "plum",
  },
  {
    id: "expedition",
    name: "Hành trình tiếp sức",
    family: "Phiêu lưu",
    detail:
      "Cả lớp cùng vượt các trạm. Câu chưa giải được sẽ quay lại để cả lớp thử tiếp.",
    tone: "green",
  },
] as const;
export type Format = (typeof formats)[number]["id"];
export type Question = {
  prompt: string;
  answer: string;
  choices: string[];
  figures?: { src: string; alt: string }[];
  explanation?: string;
  label?: string;
};
export type GameLeg = {
  name: string;
  format: Format;
  instruction: string;
  count?: number;
};
export type Activity = {
  title: string;
  format: Format;
  questions: Question[];
  legs?: GameLeg[];
  settings?: {
    delivery?: "projector" | "live" | "paper";
    mode?: RoomMode;
    teams?: string[];
    shuffle?: boolean;
    ranking?: boolean;
    points?: number;
    seconds?: number;
  };
  source?: string;
};
export type SavedActivity = {
  id: string;
  activity: Activity;
  published: boolean;
  hasPrivateChanges?: boolean;
};
export const maxQuestions = 40;
export type RoomMode = "quiz" | "poll" | "buzzer";
export const uuidPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export function validFigure(src: unknown): src is string {
  return (
    typeof src === "string" &&
    src.length <= 800000 &&
    (/^data:image\/(?:png|jpeg|webp|gif|svg\+xml);base64,[A-Za-z0-9+/]+={0,2}$/i.test(
      src,
    ) ||
      (/^\/(?:[\w-]+\/)?api\/(?:curated-bank\/assets|images\/generated-images)\/[\w./% -]+$/u.test(
        src,
      ) &&
        !/(?:\.\.|%2e|%2f|%5c)/i.test(src)))
  );
}
export function correctChoice(q: Question) {
  const answer = normalized(q.answer);
  const exact = q.choices.find((c) => normalized(c) === answer);
  if (exact !== undefined) return exact;
  return /^[a-f][.)]?$/u.test(answer)
    ? q.choices[answer.charCodeAt(0) - 97]
    : undefined;
}
export function roomIssue(a: Activity, mode: RoomMode): string {
  if (mode !== "poll") return playIssue(a, true);
  if (!validActivity(a))
    return "Hãy hoàn thiện tên và câu hỏi trước khi mở phòng.";
  return a.questions.some(
    (q) => q.choices.length < 2 || new Set(q.choices).size !== q.choices.length,
  )
    ? "Bình chọn cần ít nhất hai phương án khác nhau cho mỗi câu."
    : "";
}
export function validActivity(value: unknown): value is Activity {
  if (!value || typeof value !== "object") return false;
  const a = value as Partial<Activity>;
  const text = (v: unknown, max: number, empty = false) =>
    typeof v === "string" && v.length <= max && (empty || !!v.trim());
  return (
    Object.keys(a).every((k) =>
      ["title", "format", "legs", "questions", "settings", "source"].includes(
        k,
      ),
    ) &&
    (a.source === undefined || text(a.source, 160)) &&
    (a.settings === undefined ||
      (!!a.settings &&
        typeof a.settings === "object" &&
        !Array.isArray(a.settings) &&
        Object.keys(a.settings).every((k) =>
          [
            "mode",
            "teams",
            "shuffle",
            "ranking",
            "points",
            "seconds",
            "delivery",
          ].includes(k),
        ) &&
        (a.settings.delivery === undefined ||
          ["projector", "live", "paper"].includes(a.settings.delivery)) &&
        (a.settings.mode === undefined ||
          ["quiz", "poll", "buzzer"].includes(a.settings.mode)) &&
        (a.settings.teams === undefined ||
          (Array.isArray(a.settings.teams) &&
            a.settings.teams.length >= 2 &&
            a.settings.teams.length <= 6 &&
            a.settings.teams.every((t) => text(t, 32)))) &&
        (a.settings.shuffle === undefined ||
          typeof a.settings.shuffle === "boolean") &&
        (a.settings.ranking === undefined ||
          typeof a.settings.ranking === "boolean") &&
        (a.settings.points === undefined ||
          [1, 2, 5, 10].includes(a.settings.points)) &&
        (a.settings.seconds === undefined ||
          [0, 15, 30, 60].includes(a.settings.seconds)))) &&
    text(a.title, 120) &&
    formats.some((f) => f.id === a.format) &&
    (a.legs === undefined ||
      (Array.isArray(a.legs) &&
        a.legs.length >= 2 &&
        a.legs.length <= 4 &&
        a.legs.length <= (a.questions?.length ?? 0) &&
        a.legs.every(
          (l) =>
            l &&
            Object.keys(l).every((k) =>
              ["name", "format", "instruction", "count"].includes(k),
            ) &&
            (l.count === undefined ||
              (Number.isInteger(l.count) && l.count > 0)) &&
            text(l.name, 80) &&
            text(l.instruction, 240, true) &&
            formats.some((f) => f.id === l.format),
        ) &&
        (a.legs.every((l) => l.count === undefined) ||
          (a.legs.every((l) => l.count !== undefined) &&
            a.legs.reduce((sum, l) => sum + (l.count ?? 0), 0) ===
              a.questions?.length)))) &&
    Array.isArray(a.questions) &&
    a.questions.length > 0 &&
    a.questions.length <= maxQuestions &&
    a.questions.every(
      (q) =>
        q &&
        Object.keys(q).every((k) =>
          [
            "prompt",
            "answer",
            "choices",
            "figures",
            "label",
            "explanation",
          ].includes(k),
        ) &&
        (q.label === undefined || text(q.label, 120)) &&
        (q.explanation === undefined || text(q.explanation, 1200, true)) &&
        (q.figures === undefined ||
          (Array.isArray(q.figures) &&
            q.figures.length <= 4 &&
            q.figures.every(
              (f) =>
                f &&
                Object.keys(f).every((k) => k === "src" || k === "alt") &&
                validFigure(f.src) &&
                text(f.alt, 180, true),
            ))) &&
        text(q.prompt, 2400) &&
        text(q.answer, 600, true) &&
        Array.isArray(q.choices) &&
        q.choices.length <= 6 &&
        q.choices.every((s: unknown) => text(s, 400)),
    ) &&
    a.questions.reduce(
      (sum, q) => sum + (q.figures?.reduce((n, f) => n + f.src.length, 0) ?? 0),
      0,
    ) <= 4000000
  );
}
export function playIssue(a: Activity, live = false): string {
  if (!validActivity(a))
    return "Hãy đặt tên và nhập từ 1 đến 40 câu hỏi. Mỗi câu cần có nội dung.";
  if (!live && a.legs) {
    for (const [i, leg] of a.legs.entries()) {
      const issue = playIssue(legActivity(a, i));
      if (issue) return leg.name + " · " + issue;
    }
    return "";
  }
  if (
    !live &&
    a.format === "bingo" &&
    (a.questions.length < 4 ||
      a.questions.some((q) => !q.answer.trim()) ||
      new Set(a.questions.map((q) => normalized(correctChoice(q) ?? q.answer)))
        .size !== a.questions.length)
  )
    return "Bingo cần ít nhất 4 câu với các đáp án khác nhau.";
  if (
    (live || ["pairs", "letters", "sequence"].includes(a.format)) &&
    a.questions.some((q) => !q.answer.trim())
  )
    return "Hãy bổ sung đáp án cho từng câu trước khi chơi.";
  if (
    live &&
    a.questions.some(
      (q) =>
        q.choices.length &&
        (new Set(q.choices.map(normalized)).size !== q.choices.length ||
          correctChoice(q) === undefined),
    )
  )
    return "Có câu trắc nghiệm có đáp án khác với các lựa chọn. Hãy sửa trước khi mở phòng.";
  if (
    !live &&
    ["letters", "sequence"].includes(a.format) &&
    a.questions.some((q) => {
      const answer = (correctChoice(q) ?? q.answer).trim();
      return Array.from(answer).length < 2 || answer.length > 90;
    })
  )
    return "Kiểu chơi này cần đáp án từ 2 đến 90 ký tự.";
  if (
    !live &&
    a.format === "pairs" &&
    new Set(a.questions.map((q) => normalized(correctChoice(q) ?? q.answer)))
      .size !== a.questions.length
  )
    return "Trò tìm cặp cần đáp án khác nhau để mỗi cặp có thể nhận biết được.";
  return "";
}
export function legActivity(a: Activity, index: number): Activity {
  const legs = a.legs!,
    leg = legs[index];
  const start =
      leg.count === undefined
        ? Math.floor((index * a.questions.length) / legs.length)
        : legs.slice(0, index).reduce((sum, l) => sum + (l.count ?? 0), 0),
    end =
      leg.count === undefined
        ? Math.floor(((index + 1) * a.questions.length) / legs.length)
        : start + leg.count;
  return {
    title: leg.name,
    format: leg.format,
    questions: a.questions.slice(start, end),
    settings: a.settings,
  };
}
export function normalized(s: string) {
  return s
    .normalize("NFC")
    .trim()
    .replace(/\s+/gu, " ")
    .toLocaleLowerCase("vi");
}
export function isCorrect(q: Question, value: string) {
  const answer = q.choices.length ? correctChoice(q) : q.answer;
  if (!answer) return false;
  if (normalized(answer) === normalized(value)) return true;
  if (q.choices.length) return false;
  const expected = decimalAnswer(answer);
  return expected !== null && expected === decimalAnswer(value);
}

// Bare decimals only: leave units and identifiers to text matching.
function decimalAnswer(value: string): string | null {
  const match = /^([+\-−]?)(?:(\d+)(?:[.,](\d+))?|[.,](\d+))$/u.exec(
    value.normalize("NFC").trim(),
  );
  if (!match) return null;
  const [, sign, whole = "0", digits, leadingDigits] = match;
  if (!digits && !leadingDigits && /^0\d/u.test(whole)) return null;
  const integer = whole.replace(/^0+(?=\d)/u, "");
  const fraction = (digits ?? leadingDigits ?? "").replace(/0+$/u, "");
  const negative =
    (sign === "-" || sign === "−") && (integer !== "0" || fraction);
  return (negative ? "-" : "") + integer + (fraction ? "." + fraction : "");
}
export function shuffled<T>(items: readonly T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
export const sample: Question[] = [
  {
    prompt: "Hành tinh nào gần Mặt Trời nhất?",
    answer: "Sao Thủy",
    choices: ["Sao Kim", "Sao Thủy", "Sao Hỏa", "Trái Đất"],
  },
  {
    prompt: "Lực nào giữ các hành tinh chuyển động quanh Mặt Trời?",
    answer: "Lực hấp dẫn",
    choices: ["Lực ma sát", "Lực đàn hồi", "Lực hấp dẫn"],
  },
  {
    prompt: "Hành tinh nào có hệ vành đai dễ quan sát nhất?",
    answer: "Sao Thổ",
    choices: ["Sao Thổ", "Sao Kim", "Sao Hỏa"],
  },
  {
    prompt: "Một vòng Trái Đất tự quay quanh trục mất khoảng bao lâu?",
    answer: "24 giờ",
    choices: ["12 giờ", "24 giờ", "30 ngày"],
  },
  {
    prompt: "Vệ tinh tự nhiên của Trái Đất tên là gì?",
    answer: "Mặt Trăng",
    choices: [],
  },
  {
    prompt: "Hành tinh lớn nhất Hệ Mặt Trời tên là gì?",
    answer: "Sao Mộc",
    choices: [],
  },
];
export function parsePaste(text: string): Question[] {
  const lines = text
    .trim()
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
  const groups: string[][] = [];
  for (const line of lines) {
    if (
      groups.length &&
      /^(?:[A-F][.)]\s+|(?:đáp án|answer)\s*[:：])/iu.test(line)
    )
      groups[groups.length - 1].push(line);
    else groups.push([line]);
  }
  return groups.map(([head, ...rest]) => {
    const [prompt, ...answer] = head.split(/\s*\|\s*/);
    const key = rest.find((l) => /^(?:đáp án|answer)\s*[:：]/iu.test(l));
    return {
      prompt: prompt
        .replace(/^(?:Câu|Bài|Question)\s+\d+\s*[.:)]\s*/iu, "")
        .trim(),
      answer: key ? key.replace(/^[^:：]+[:：]\s*/, "") : answer.join(" | "),
      choices: rest
        .filter((l) => /^[A-F][.)]\s+/i.test(l))
        .map((l) => l.slice(2).trim()),
    };
  });
}
