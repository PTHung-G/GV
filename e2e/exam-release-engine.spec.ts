import { test, expect } from "@playwright/test";
import { buildReleaseVariants, describeReleaseSource } from "../lib/exam-release/engine";
import { compileExamMarkdownToHtml } from "../lib/exam-markdown";
import {
  generateRecipe,
  recipeDomainSize,
  RECIPE_IDS,
} from "../lib/exam-release/recipes";
import { examContentHash } from "../lib/exam-revision";
import type { ReleaseInput } from "../lib/exam-release/types";
import { applyNumericReleaseData, containsNumericData, matchesNumericVariation, numericReleaseData, numericReleaseIssue, validReplacementOptions } from "../lib/exam-release/replacement-content";
function question(n: number, dependent = false) {
  return `<p><b>Câu ${n}.</b> UNIQUE_${n} $x_${n}=2$ <svg viewBox="0 0 10 10"><path d="M0 0L10 10"/></svg></p><div class="doc-grid">${["A", "B", "C", "D"].map((l) => `<div class="doc-grid-cell"><p>${l}. option_${n}_${l}${dependent && l === "D" ? " cả A và B" : ""}</p></div>`).join("")}</div>`;
}
function input(patch: Partial<ReleaseInput> = {}): ReleaseInput {
  return {
    sourceExamId: "source",
    title: "Toán",
    content:
      "<h1>ĐỀ THI</h1><h3>PHẦN I</h3>" +
      [1, 2, 3, 4].map((n) => question(n)).join(""),
    answerKey: [1, 2, 3, 4].map((n) => ({
      label: String(n),
      answer: "ABCD"[n - 1],
      points: "0,5",
    })),
    reviewed: true,
    codes: ["101", "102", "103"],
    seed: "fixed",
    shuffleOptions: true,
    shuffleQuestions: true,
    ...patch,
  };
}

test("numeric data round-trips grouped magnitudes across notation families and preserves document identifiers", () => {
  const locales = ["vi-VN", "en-US", "fr-FR", "de-CH"];
  for (const locale of locales) {
    const format = new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    for (let i = 1; i <= 30; i++) {
      const first = 1200000 + i * 341 + 0.5;
      const second = (i % 2 ? 2100000 : 999) + i * 37 + 0.25;
      const firstStem = `Bảng 2. Năm 2024, khối 9 ghi nhận −${format.format(first)} kg. Cho $x_2^3$.`;
      const expected = firstStem.replace(format.format(first), format.format(second));
      expect(numericReleaseData(firstStem)).toEqual([String(first)]);
      expect(applyNumericReleaseData(firstStem, [String(second)])).toBe(expected);
      expect(matchesNumericVariation(firstStem, expected)).toBe(true);
      expect(matchesNumericVariation(firstStem, expected.replace("2024", "2025"))).toBe(false);
    }
  }
  const grouped = "Giá 1.200.000 đồng vào ngày 01/12/2026.";
  expect(numericReleaseData(grouped)).toEqual(["1200000"]);
  expect(applyNumericReleaseData(grouped, ["2300000"])).toBe("Giá 2.300.000 đồng vào ngày 01/12/2026.");
  expect(applyNumericReleaseData(grouped, [2.5, 100])).toBeNull();
  expect(matchesNumericVariation(grouped, "Giá 2.5.100 đồng vào ngày 01/12/2026.")).toBe(false);
  expect(numericReleaseIssue("Tính với 1,200 kg.")).toContain("1,200");
  expect(applyNumericReleaseData("Tính với 1,200 kg.", ["3"])).toBeNull();
  expect(numericReleaseData("Đề số 04, ngày 2026-12-01.")).toEqual([]);
});

test("numeric answer uniqueness uses exact values, dimensions and question format", () => {
  for (const [a, b] of [
    ["0,5", "$\\frac{1}{2}$"], ["50%", "0.50"], ["−1,5", "-3/2"], ["1 1/2", "1,5"],
    ["500 g", "0,5 kg"], ["10 m/s", "36 km/h"], ["1 L", "1 000 cm³"],
    ["1.200.000 đồng", "1200000 VND"], ["3e3", "3 000"], ["$3 \\times 10^{3}$", "3000"],
    ["100 cm²", "0,01 m²"], ["0,000000000001", "1/1000000000000"],
  ]) expect(validReplacementOptions([a, b, "Khác A", "Khác B"], "Giá trị của đại lượng là bao nhiêu?"), `${a} và ${b}`).toBe(false);
  expect(validReplacementOptions(["1 m", "1 s", "1 g", "1 L"])).toBe(true);
  expect(validReplacementOptions(["500 g", "0,5 kg", "4 kg", "5 kg"], "Đổi 500 g sang kg.")).toBe(true);
  expect(validReplacementOptions(["50%", "1/2", "1/4", "3/4"], "Viết 50% dưới dạng phân số.")).toBe(true);
  expect(validReplacementOptions(["0,3", "1/3", "3", "0,033"])).toBe(true);
});

test("Word-style paragraph whitespace and bold option labels preserve replacement eligibility", () => {
  const content = [
    "<h3>PHẦN I. TRẮC NGHIỆM</h3>",
    '<p class="doc-question"><b>Câu 1.</b> Giá 1.200.000 đồng giảm 25%. Mức giảm là bao nhiêu?</p>',
    "<p><b>A.</b> 300.000 đồng</p>",
    "<p>B. 200.000 đồng</p>",
    "<p>  <strong>C.</strong> 100.000 đồng</p>",
    "<p>D. 500.000 đồng</p>",
  ].join("\n");
  expect(describeReleaseSource(content).questions[0]).toMatchObject({
    canReplace: true, hasNumericData: true, options: ["300.000 đồng", "200.000 đồng", "100.000 đồng", "500.000 đồng"],
  });
  expect(buildReleaseVariants(input({
    content, answerKey: [{ label: "1", points: "1", answer: "A" }], codes: ["101"],
  })).variants[0].mapping[0].optionOrder).toHaveLength(4);
});

test("keeps the exam footer fixed while shuffling a multiple-choice paper", () => {
  const footer = '<p style="text-align:center">________ HẾT ________</p><p>Thí sinh không được sử dụng tài liệu.</p>';
  const content = "<h1>ĐỀ THI</h1><h3>PHẦN I. TRẮC NGHIỆM</h3>" +
    '<p>Thí sinh trả lời từ Câu 1 đến Câu 4. Mỗi câu hỏi thí sinh chỉ chọn một phương án.</p>' +
    [1, 2, 3, 4].map(n => question(n)).join("") + footer;
  const source = input({ content });
  for (const result of [buildReleaseVariants({ ...source, answerKey: [] }, true), buildReleaseVariants(source)]) {
    expect(new Set(result.variants.map(v => v.examHtml)).size).toBe(3);
    expect(result.variants.some(v => v.mapping.some(row => row.sourceNo !== row.printedNo))).toBe(true);
    for (const variant of result.variants) {
      expect(variant.examHtml.endsWith(footer)).toBe(true);
      expect(variant.mapping.every(row => row.optionOrder?.length === 4)).toBe(true);
      for (let i = 0; i < variant.answerKey.length; i++) {
        const row = variant.mapping[i];
        expect(variant.answerKey[i].answer).toBe("ABCD"[row.optionOrder!.indexOf("ABCD"[row.sourceNo - 1])]);
      }
    }
  }
});

test("shuffles the standard AI-authored exam with a student header and combined footer", () => {
  const content = compileExamMarkdownToHtml([
    ":::header",
    "TRƯỜNG THCS | ĐỀ KIỂM TRA",
    "---",
    "**Họ và tên thí sinh:** ............ **Số báo danh:** ........ Mã đề: 101",
    ":::",
    "### PHẦN I. TRẮC NGHIỆM",
    "*Thí sinh trả lời từ Câu 1 đến Câu 4. Mỗi câu hỏi thí sinh chỉ chọn một phương án.*",
    ...[1, 2, 3, 4].flatMap(n => [`**Câu ${n}.** Tính ${n} + 1.`, `A. ${n}`, `B. ${n + 1}`, `C. ${n + 2}`, `D. ${n + 3}`]),
    "—————— HẾT ——————",
    "*Thí sinh không được sử dụng tài liệu. Cán bộ coi thi không giải thích gì thêm.*",
  ].join("\n"));
  const footer = content.slice(content.lastIndexOf("<p>"));
  expect(footer).toContain("HẾT");
  const { variants } = buildReleaseVariants(input({ content, answerKey: [] }), true);
  for (const variant of variants) {
    expect(variant.examHtml).toContain(`Mã đề: ${variant.code}`);
    expect(variant.examHtml.endsWith(footer)).toBe(true);
    expect(variant.mapping.every(row => row.optionOrder?.length === 4)).toBe(true);
  }
});

test("reads split Word choice labels and leaves only actual option references pinned", () => {
  const content = [
    "<h3>PHẦN I. TRẮC NGHIỆM</h3>",
    "<p><b>Câu 1.</b> Cho hai điểm A và B. Khoảng cách là bao nhiêu?</p>",
    "<p>&nbsp;<strong>A</strong>: 10 cm</p>",
    "<p><strong>B</strong>. 20 cm</p>",
    "<p>&#160;C: 30 cm</p>",
    "<p>D) 40 cm</p>",
    question(2, true),
  ].join("\n");
  const source = input({
    content, shuffleQuestions: false,
    answerKey: [{ label: "1", points: "1", answer: "A" }, { label: "2", points: "1", answer: "B" }],
  });
  expect(describeReleaseSource(content).questions[0]).toMatchObject({ hasChoices: true, options: ["10 cm", "20 cm", "30 cm", "40 cm"] });
  for (const variant of buildReleaseVariants(source).variants) {
    expect(variant.mapping[0].optionOrder).toHaveLength(4);
    expect(variant.mapping[1].optionOrder).toBeUndefined();
    expect(variant.examHtml).toContain("Cho hai điểm A và B.");
    expect(variant.examHtml).toContain("cả A và B");
    const relabeled = "ABCD"[variant.mapping[0].optionOrder!.indexOf("C")];
    expect(variant.examHtml).toContain(`<p>&#160;${relabeled}: 30 cm</p>`);
    expect(variant.answerKey[0].answer).toBe("ABCD"[variant.mapping[0].optionOrder!.indexOf("A")]);
  }
});

test("number variations leave formula structure intact and reject changed exponents, duplicate options and linked questions", () => {
  const stem = "Giá trị của $x_2^2$ tại $x_2=4$ là";
  expect(containsNumericData("Tìm $x_2^2$")).toBe(false);
  expect(matchesNumericVariation(stem, "Giá trị của $x_2^2$ tại $x_2=5$ là")).toBe(true);
  expect(matchesNumericVariation(stem, "Giá trị của $x_3^2$ tại $x_3=5$ là")).toBe(false);
  expect(matchesNumericVariation(stem, "Giá trị của $x_2^3$ tại $x_2=5$ là")).toBe(false);
  expect(matchesNumericVariation(stem, "Giá trị lớn nhất của $x_2^2$ tại $x_2=5$ là")).toBe(false);
  expect(applyNumericReleaseData("Tính x² khi x = 4,5.", [5.2])).toBe("Tính x² khi x = 5,2.");
  expect(applyNumericReleaseData("Tính $x_2^2$ khi $x_2=4$", [2, 3, 5])).toBeNull();
  expect(validReplacementOptions(["4", "$4$", "6", "8"])).toBe(false);
  const standalone = `<p><b>Câu 1 (1 điểm).</b> ${stem}</p><p>A. 8</p><p>B. 12</p><p>C. 16</p><p>D. 4</p>`;
  const changed = {
    mode: "ai-numbers" as const, questionNo: 1, code: "102",
    stem: "Giá trị của $x_2^2$ tại $x_2=5$ là",
    options: ["5", "25", "125", "10"], answer: "B", explanation: "Lời giải riêng của câu thay.",
    proof: "x".repeat(43),
  };
  const config = input({
    codes: ["101", "102"], keepFirstOriginal: true,
    content: standalone, shuffleQuestions: false, shuffleOptions: false,
    answerKey: [{ label: "1", answer: "C", points: "1" }], replacements: [changed],
  });
  const result = buildReleaseVariants(config);
  expect(result.variants[0].examHtml).toBe(standalone);
  expect(result.variants[1].examHtml).toContain("Câu 1 (1 điểm).");
  expect(result.variants[1].examHtml).not.toContain(changed.explanation);
  expect(result.variants[1].answerKey[0].answer).toBe("B");
  expect(result.variants[1].rubric.totalPoints).toBe(1);
  const keepsOptionOrder = buildReleaseVariants({
    ...config, shuffleOptions: true,
    replacements: [{ ...changed, options: ["5", "25", "125", "None of the above"] }],
  }).variants[1];
  expect(keepsOptionOrder.mapping[0].optionOrder).toBeUndefined();
  expect(keepsOptionOrder.answerKey[0].answer).toBe("B");
  expect(() => buildReleaseVariants({
    ...config,
    content: standalone + "<p><b>Câu 2.</b> Dựa theo câu 1, tính tiếp.</p>",
    answerKey: [...config.answerKey, { label: "2", answer: "1", points: "1", type: "short" }],
  })).toThrow(/không còn khớp/);
});
test("deterministic variants preserve exact formula SVG option bodies, totals and remapped answers across seeds", () => {
  for (let seed = 0; seed < 40; seed++) {
    const source = input({ seed: String(seed) });
    const build = buildReleaseVariants(source);
    expect(buildReleaseVariants(source)).toEqual(build);
    for (const v of build.variants) {
      expect(v.rubric.totalPoints).toBe(2);
      expect(v.mapping.map((m) => m.sourceNo).sort()).toEqual([1, 2, 3, 4]);
      for (const m of v.mapping) {
        expect(v.examHtml.split(`UNIQUE_${m.sourceNo}`).length - 1).toBe(1);
        expect(v.examHtml).toContain(`$x_${m.sourceNo}=2$`);
        for (const l of "ABCD")
          expect(v.examHtml.split(`option_${m.sourceNo}_${l}`).length - 1).toBe(
            1,
          );
        const original = "ABCD"[m.sourceNo - 1];
        expect(
          v.answerKey.find((k) => k.label === String(m.printedNo))?.answer,
        ).toBe("ABCD"[m.optionOrder!.indexOf(original)]);
      }
      expect(v.examHtml.match(/<path d="M0 0L10 10"\/>/g)).toHaveLength(4);
    }
  }
});
test("section isolation, atomic group order and absolute pins", () => {
  const source = input({
    content:
      "<h3>PHẦN I</h3>" +
      [1, 2, 3, 4, 5].map((n) => question(n)).join("") +
      "<h3>PHẦN II</h3>" +
      question(6),
    answerKey: [1, 2, 3, 4, 5, 6].map((n) => ({
      label: String(n),
      answer: "A",
      points: "1",
    })),
    groups: [{ questionNos: [1, 2] }, { questionNos: [3, 4] }],
    pinnedQuestionNos: [5],
  });
  for (let seed = 0; seed < 20; seed++)
    for (const v of buildReleaseVariants({ ...source, seed: String(seed) })
      .variants) {
      expect(v.mapping.find((m) => m.sourceNo === 5)?.printedNo).toBe(5);
      expect(v.mapping.find((m) => m.sourceNo === 6)?.printedNo).toBe(6);
      const one = v.mapping.findIndex((m) => m.sourceNo === 1);
      expect(v.mapping[one + 1].sourceNo).toBe(2);
      expect(v.examHtml.indexOf("PHẦN II")).toBeGreaterThan(
        v.examHtml.indexOf("UNIQUE_5"),
      );
    }
});
test("dependent options remain pinned without marker replacement inside bodies", () => {
  const b = buildReleaseVariants(
    input({
      content: question(1, true),
      answerKey: [{ label: "1", answer: "D", points: "1" }],
      shuffleQuestions: false,
    }),
  );
  for (const v of b.variants) {
    expect(v.answerKey[0].answer).toBe("D");
    expect(v.examHtml).toContain("D. option_1_D cả A và B");
    expect(v.mapping[0].optionOrder).toBeUndefined();
  }
  expect(b.questions[0].canShuffleOptions).toBe(false);
  expect(b.warnings.length).toBeGreaterThan(0);
});
test("strict validation rejects missing points, stale keys, unknown groups and ambiguous structures", () => {
  expect(() =>
    buildReleaseVariants(input({ answerKey: input().answerKey.map((q, i) => i === 0 ? { ...q, points: undefined } : q) })),
  ).toThrow(/chưa có điểm/);
  expect(() =>
    buildReleaseVariants(input({ sourceContentHash: examContentHash("old") })),
  ).toThrow(/thay đổi/);
  expect(() =>
    buildReleaseVariants(input({ groups: [{ questionNos: [1, 3] }] })),
  ).toThrow(/liên tiếp/);
  expect(() =>
    buildReleaseVariants(
      input({ groups: [{ questionNos: [1, 2] }, { questionNos: [2, 3] }] }),
    ),
  ).toThrow(/trùng/);
  expect(() =>
    buildReleaseVariants(input({ content: "<div>" + question(1) + "</div>" })),
  ).toThrow(/tắt trộn/);
  expect(() =>
    buildReleaseVariants(input({ content: question(1) + question(1) })),
  ).toThrow(/trùng/);
  expect(() =>
    buildReleaseVariants(
      input({
        content: question(1).replace("B. option", "Z. option"),
        answerKey: [{ label: "1", answer: "A", points: "1" }],
      }),
    ),
  ).toThrow(/bốn lựa chọn/);
});
test("paper-only preserves arbitrary original bytes and cannot publish an unrelated key", () => {
  const content =
    '<div><h4>Tài liệu lồng</h4><p>$x^2$</p><svg><path d="M1 2"/></svg></div>';
  const source = input({
      content,
      codes: ["original"],
      shuffleQuestions: false,
      shuffleOptions: false,
      answerKey: [],
  });
  const b = buildReleaseVariants(source, true);
  expect(b.variants[0].examHtml).toBe(content);
  expect(b.variants[0].rubric).toBeNull();
  expect(() => buildReleaseVariants({
    ...source, content: question(1) + question(2),
    answerKey: [{ label: "9", answer: "A", points: "1" }],
  })).toThrow(/sai hoặc trùng vị trí/);
});

test("matches repeated labels by section independently of barem order", () => {
  const source = input({
    content: "<h2>PHẦN I</h2>" + question(1) + "<h2>PHẦN II</h2>" + question(1).replace("UNIQUE_1", "UNIQUE_2"),
    answerKey: [
      { label: "Câu 1", sectionNo: 2, type: "mc", answer: "B", points: "2" },
      { label: "Câu 1", sectionNo: 1, type: "mc", answer: "A", points: "1" },
    ],
    shuffleOptions: false,
  });
  expect(buildReleaseVariants(source).variants[0].answerKey.map(q => q.answer)).toEqual(["A", "B"]);
  expect(buildReleaseVariants({ ...source, shuffleQuestions: false, codes: ["101"] }).variants[0].rubric.questions.map(q => q.points)).toEqual([1, 2]);
});

test("preserves shared passages and detects identical content across different header codes", () => {
  const one = input({
    content: "<h1>Mã đề: 100</h1><h2>PHẦN I</h2>" + question(1),
    codes: ["101", "102"], shuffleOptions: false,
    answerKey: [{ label: "1", answer: "A", points: "1" }],
    keepFirstOriginal: true,
  });
  expect(buildReleaseVariants(one).warnings).toEqual([expect.stringContaining("Mã 102 trùng")]);
  expect(() => buildReleaseVariants(input({
    content: input().content.replace("<h3>PHẦN I</h3>", "<h3>PHẦN I</h3><p>Đọc đoạn văn dùng chung cho câu 1 và 2.</p>"),
    globalInstructionsReviewed: true,
  }))).toThrow(/ngữ liệu trước/);
});

test("applies settings per section, preserves the first code, and balances editable choices", () => {
  const source = input({
    content: "<h2>PHẦN I</h2>" + [1, 2, 3, 4].map(n => question(n)).join("") + "<h2>PHẦN II</h2>" + question(5),
    answerKey: [1, 2, 3, 4, 5].map(n => ({ label: String(n), answer: "A", type: "mc", points: "1" })),
    sections: [
      { section: 1, questions: true, choices: true, statements: false },
      { section: 2, questions: false, choices: false, statements: false },
    ],
    keepFirstOriginal: true, balanceChoices: true, reducePositionOverlap: true,
  });
  const { variants } = buildReleaseVariants(source);
  expect(variants[0].examHtml).toBe(source.content);
  for (const variant of variants.slice(1)) {
    expect(variant.mapping[4]).toMatchObject({ sourceNo: 5, printedNo: 5 });
    expect(variant.mapping[4].optionOrder).toBeUndefined();
    expect(variant.answerKey.slice(0, 4).map(q => q.answer).sort()).toEqual(["A", "B", "C", "D"]);
  }
  const draft = buildReleaseVariants({ ...source, answerKey: [] }, true);
  expect(draft.variants.every(v => !v.rubric && !v.answerKey.length)).toBe(true);
});
test("finite recipes verify all cases with four exact distinct choices and deterministic provenance", () => {
  for (const id of RECIPE_IDS)
    for (let n = 0; n < recipeDomainSize(id); n++) {
      const r = generateRecipe(id, n, 1);
      expect(r.provenance.verified).toBe(true);
      expect(r.values.length).toBe(4);
      expect(new Set(r.values).size).toBe(4);
      expect(generateRecipe(id, n, 1)).toEqual(r);
      const p = r.provenance.params;
      if (id === "square-root")
        expect(Number(r.values[0]) ** 2).toBe(p.radicand);
      if (id === "linear-equation")
        expect(p.a * Number(r.values[0]) + p.b).toBe(p.c);
      if (id === "rational-addition") {
        const [a, d] = r.values[0].split("/").map(Number);
        expect(a * p.d).toBe((p.a + p.b) * (d ?? 1));
      }
    }
});
test("shared passage moves with explicit atomic group, references reject, duplicate variants reported", () => {
  const between =
    "<h3>PHẦN I</h3>" +
    question(1) +
    "<p>BETWEEN_PASSAGE</p>" +
    question(2) +
    question(3) +
    question(4);
  expect(() => buildReleaseVariants(input({ content: between }))).toThrow(
    /ngữ cảnh/,
  );
  for (const v of buildReleaseVariants(
    input({ content: between, groups: [{ questionNos: [2, 3] }] }),
  ).variants) {
    expect(v.examHtml.split("BETWEEN_PASSAGE")).toHaveLength(2);
    expect(v.examHtml.indexOf("BETWEEN_PASSAGE")).toBeLessThan(
      v.examHtml.indexOf("UNIQUE_2"),
    );
  }
  const content =
    "<h3>PHẦN I</h3><p>PASSAGE_SHARED</p>" +
    question(1) +
    question(2) +
    question(3) +
    question(4);
  expect(() => buildReleaseVariants(input({ content }))).toThrow(/nhóm/);
  const global =
    '<p style="text-align:center">Thời gian 45 phút. Chọn một đáp án.</p>';
  expect(() =>
    buildReleaseVariants(input({ content: global + input().content })),
  ).toThrow(/hướng dẫn chung/);
  const fixed = buildReleaseVariants(
    input({
      content: global + input().content,
      globalInstructionsReviewed: true,
    }),
  );
  for (const v of fixed.variants)
    expect(v.examHtml.startsWith(global)).toBe(true);
  const build = buildReleaseVariants(
    input({
      content,
      groups: [{ questionNos: [1, 2] }, { questionNos: [3, 4] }],
    }),
  );
  for (const v of build.variants) {
    expect(v.examHtml.split("PASSAGE_SHARED")).toHaveLength(2);
    expect(v.examHtml.indexOf("PASSAGE_SHARED")).toBeLessThan(
      v.examHtml.indexOf("UNIQUE_1"),
    );
    const at = v.mapping.findIndex((m) => m.sourceNo === 1);
    expect(v.mapping[at + 1].sourceNo).toBe(2);
  }
  expect(() =>
    buildReleaseVariants(
      input({
        content:
          question(1).replace("UNIQUE_1", "Dựa vào câu trên") +
          question(2) +
          question(3) +
          question(4),
      }),
    ),
  ).toThrow(/tham chiếu/);
  const dup = buildReleaseVariants(
    input({
      content: question(1),
      answerKey: [{ label: "1", answer: "A", points: "1" }],
      pinnedOptionNos: [1],
    }),
  );
  expect(dup.warnings.some((w) => w.includes("trùng hoán vị"))).toBe(true);
});

test("recipe replaces only selected MC question and remaps its answer safely", () => {
  const b = buildReleaseVariants(
    input({ recipes: [{ questionNo: 2, recipeId: "square-root" }] }),
  );
  for (const v of b.variants) {
    expect(v.examHtml).not.toContain("UNIQUE_2");
    expect(v.examHtml).toContain("UNIQUE_1");
    const m = v.mapping.find((m) => m.sourceNo === 2)!;
    expect(m.recipe?.verified).toBe(true);
    expect(
      v.answerKey.find((k) => k.label === String(m.printedNo))?.answer,
    ).toBe("ABCD"[m.optionOrder!.indexOf("A")]);
    expect(v.examHtml).not.toContain("Vì");
  }
});
