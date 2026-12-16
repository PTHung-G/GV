import type { AnswerKeyQuestion } from './rubric';

/**
 * The actual printable key emitted by the editor, kept completely self-contained
 * inside this single function so `renderAnswerKeyHtml.toString()` works in `new Function()` tests.
 */
export function renderAnswerKeyHtml(questions: AnswerKeyQuestion[], document: Document): string {
  const isTf = (q: AnswerKeyQuestion) => q.type === 'tf' || !!q.statements;
  const isShort = (q: AnswerKeyQuestion) => q.type === 'short';
  const isEssay = (q: AnswerKeyQuestion) => q.type === 'essay' || Boolean(q.steps?.length);

  const choiceQuestions = questions.filter((q) => !isEssay(q) && !isTf(q) && !isShort(q));
  const tfQuestions = questions.filter((q) => isTf(q));
  const shortQuestions = questions.filter((q) => isShort(q));
  const essayQuestions = questions.filter((q) => isEssay(q));

  const boldCell = (txt: string, center = false) => {
    const td = document.createElement('td');
    if (center) td.style.textAlign = 'center';
    const p = document.createElement('p');
    if (center) p.style.textAlign = 'center';
    const b = document.createElement('b');
    b.textContent = txt;
    p.appendChild(b);
    td.appendChild(p);
    return td;
  };
  const textCell = (txt: string, center = false) => {
    const td = document.createElement('td');
    if (center) td.style.textAlign = 'center';
    const p = document.createElement('p');
    if (center) p.style.textAlign = 'center';
    p.textContent = txt;
    td.appendChild(p);
    return td;
  };

  const annotate = (cell: HTMLElement, q: AnswerKeyQuestion) => {
    if (q.sectionNo) {
      cell.dataset.keySection = String(q.sectionNo);
      const part = document.createElement('small');
      part.dataset.keyMeta = '';
      part.textContent = `Phần ${q.sectionNo}`;
      cell.appendChild(part);
    }
    if (isEssay(q) && q.answer) {
      const final = document.createElement('p');
      final.dataset.keyFinal = '';
      final.textContent = q.answer;
      cell.appendChild(final);
    }
    if (q.reviewNotes?.length) {
      const review = document.createElement('div');
      review.dataset.keyMeta = '';
      review.style.color = '#92400e';
      const title = document.createElement('b');
      title.textContent = 'Cần duyệt';
      review.appendChild(title);
      for (const note of q.reviewNotes) {
        const line = document.createElement('p');
        line.dataset.keyNote = '';
        line.textContent = note;
        review.appendChild(line);
      }
      cell.appendChild(review);
    }
    return cell;
  };

  const section = document.createElement('div');
  section.setAttribute('data-answer-key', '');
  section.setAttribute('data-answer-key-version', '1');

  const heading = document.createElement('h1');
  heading.textContent = 'HƯỚNG DẪN CHẤM VÀ THANG ĐIỂM';
  heading.style.textAlign = 'center';
  section.appendChild(heading);

  const generalTitle = document.createElement('h3');
  generalTitle.textContent = 'A. HƯỚNG DẪN CHUNG';
  section.appendChild(generalTitle);
  const generalText = document.createElement('p');
  generalText.textContent =
    'Học sinh trình bày theo cách khác, nếu hợp lý và đúng kết quả vẫn đạt điểm tối đa của phần đó.';
  section.appendChild(generalText);

  const keyTitle = document.createElement('h3');
  keyTitle.textContent = 'B. ĐÁP ÁN VÀ THANG ĐIỂM';
  section.appendChild(keyTitle);

  if (choiceQuestions.length) {
    const label = document.createElement('p');
    const b = document.createElement('b');
    b.textContent = 'I. Phần trắc nghiệm nhiều phương án lựa chọn';
    label.appendChild(b);
    section.appendChild(label);

    if (choiceQuestions.some((q) => q.reviewNotes?.length)) {
      const table = document.createElement('table');
      table.setAttribute('border', '1');
      table.setAttribute('data-answer-grid', '');
      table.setAttribute('data-key-choices', '');
      table.style.borderCollapse = 'collapse';
      table.style.width = '100%';
      const tbody = document.createElement('tbody');
      const header = document.createElement('tr');
      for (const col of ['Câu', 'Đáp án', 'Điểm']) header.appendChild(boldCell(col));
      tbody.appendChild(header);
      for (const q of choiceQuestions) {
        const row = document.createElement('tr');
        row.append(annotate(boldCell(q.label), q), boldCell(q.answer, true), textCell(q.points ?? '', true));
        tbody.appendChild(row);
      }
      table.appendChild(tbody);
      section.appendChild(table);
    } else {
      const CHUNK_SIZE = 10;
      for (let offset = 0; offset < choiceQuestions.length; offset += CHUNK_SIZE) {
        const chunk = choiceQuestions.slice(offset, offset + CHUNK_SIZE);
        const table = document.createElement('table');
        table.setAttribute('border', '1');
        table.setAttribute('data-answer-grid', '');
        table.style.borderCollapse = 'collapse';
        table.style.width = '100%';
        table.style.breakInside = 'avoid';
        if (offset + CHUNK_SIZE < choiceQuestions.length) table.style.marginBottom = '6px';
        const tbody = document.createElement('tbody');

        const rowLabels = document.createElement('tr');
        rowLabels.appendChild(boldCell('Câu', true));
        const rowAnswers = document.createElement('tr');
        rowAnswers.appendChild(boldCell('Đáp án', true));
        const rowPoints = document.createElement('tr');
        rowPoints.appendChild(boldCell('Điểm', true));

        for (const q of chunk) {
          const n = /(\d+)/.exec(q.label)?.[1] ?? q.label;
          rowLabels.appendChild(annotate(boldCell(n, true), q));
          rowAnswers.appendChild(boldCell(q.answer, true));
          rowPoints.appendChild(textCell(q.points ?? '', true));
        }

        tbody.appendChild(rowLabels);
        tbody.appendChild(rowAnswers);
        tbody.appendChild(rowPoints);
        table.appendChild(tbody);
        section.appendChild(table);
      }
    }
  }

  if (tfQuestions.length) {
    const label = document.createElement('p');
    const b = document.createElement('b');
    b.textContent = 'II. Phần trắc nghiệm Đúng/Sai';
    label.appendChild(b);
    section.appendChild(label);

    const table = document.createElement('table');
    table.setAttribute('border', '1');
    table.setAttribute('data-tf-grid', '');
    table.style.borderCollapse = 'collapse';
    table.style.width = '100%';
    const tbody = document.createElement('tbody');

    const head = document.createElement('tr');
    for (const col of ['Câu', 'a', 'b', 'c', 'd', 'Điểm']) head.appendChild(boldCell(col, true));
    tbody.appendChild(head);

    for (const q of tfQuestions) {
      const tr = document.createElement('tr');
      const n = /(\d+)/.exec(q.label)?.[1] ?? q.label;
      tr.appendChild(annotate(boldCell(`Câu ${n}`, true), q));
      const flags = q.statements
        ? [
            q.statements.a ? 'Đ' : 'S',
            q.statements.b ? 'Đ' : 'S',
            q.statements.c ? 'Đ' : 'S',
            q.statements.d ? 'Đ' : 'S',
          ]
        : (q.answer || 'ĐSĐS')
            .toUpperCase()
            .replace(/[^ĐDSTF]/g, '')
            .slice(0, 4)
            .split('')
            .map((c) => (c === 'Đ' || c === 'D' || c === 'T' ? 'Đ' : 'S'));
      for (let i = 0; i < 4; i += 1) tr.appendChild(boldCell(flags[i] ?? 'S', true));
      tr.appendChild(textCell(q.points ?? '', true));
      tbody.appendChild(tr);
    }
    table.appendChild(tbody);
    section.appendChild(table);
  }

  if (shortQuestions.length) {
    const label = document.createElement('p');
    const b = document.createElement('b');
    b.textContent = 'III. Phần trắc nghiệm trả lời ngắn';
    label.appendChild(b);
    section.appendChild(label);

    const table = document.createElement('table');
    table.setAttribute('border', '1');
    table.setAttribute('data-short-grid', '');
    table.style.borderCollapse = 'collapse';
    table.style.width = '100%';
    const tbody = document.createElement('tbody');

    const head = document.createElement('tr');
    for (const col of ['Câu', 'Đáp án', 'Điểm']) head.appendChild(boldCell(col, true));
    tbody.appendChild(head);

    for (const q of shortQuestions) {
      const tr = document.createElement('tr');
      const n = /(\d+)/.exec(q.label)?.[1] ?? q.label;
      tr.appendChild(annotate(boldCell(`Câu ${n}`, true), q));
      tr.appendChild(boldCell(q.answer, true));
      tr.appendChild(textCell(q.points ?? '', true));
      tbody.appendChild(tr);
    }
    table.appendChild(tbody);
    section.appendChild(table);
  }

  if (essayQuestions.length) {
    const label = document.createElement('p');
    const b = document.createElement('b');
    b.textContent = 'Phần tự luận — Hướng dẫn chấm chi tiết';
    label.appendChild(b);
    section.appendChild(label);

    const table = document.createElement('table');
    table.setAttribute('border', '1');
    table.setAttribute('data-rubric', '');
    table.style.borderCollapse = 'collapse';
    table.style.width = '100%';
    const tbody = document.createElement('tbody');

    const head = document.createElement('tr');
    for (const text of ['Câu', 'Ý', 'Nội dung trình bày', 'Điểm']) head.appendChild(boldCell(text, true));
    tbody.appendChild(head);

    for (const q of essayQuestions) {
      const steps = q.steps?.length
        ? q.steps
        : [{ text: q.answer || 'Trình bày đúng phương pháp và kết quả', points: q.points }];
      steps.forEach((step, i) => {
        const tr = document.createElement('tr');

        const cLabel = document.createElement('td');
        cLabel.style.textAlign = 'center';
        if (i === 0) {
          const p = document.createElement('p');
          p.style.textAlign = 'center';
          const bEl = document.createElement('b');
          const cleanLbl = /^\d+$/.test(q.label.trim()) ? `Câu ${q.label.trim()}` : q.label;
          bEl.textContent = cleanLbl;
          p.appendChild(bEl);
          if (q.points) {
            p.appendChild(document.createElement('br'));
            const it = document.createElement('i');
            it.textContent = `(${q.points} điểm)`;
            p.appendChild(it);
          }
          cLabel.appendChild(p);
          annotate(cLabel, q);
        }
        tr.appendChild(cLabel);

        const subMatch = /^\s*([a-dA-D]|\d+)\s*[.)]\s*([\s\S]+)$/.exec(step.text);
        const yText = subMatch ? `${subMatch[1]})` : '';
        const bodyText = subMatch ? subMatch[2].trim() : step.text;

        tr.appendChild(textCell(yText, true));
        tr.appendChild(textCell(bodyText, false));
        tr.appendChild(textCell(step.points ?? '', true));
        tbody.appendChild(tr);
      });
    }
    table.appendChild(tbody);
    section.appendChild(table);
  }

  const explained = questions.filter((q) => !isEssay(q) && q.explanation && q.explanation.trim());
  if (explained.length) {
    const expTitle = document.createElement('h3');
    expTitle.textContent = 'C. LỜI GIẢI CHI TIẾT';
    section.appendChild(expTitle);
    for (const q of explained) {
      const p = document.createElement('p');
      p.className = 'doc-explanation';
      const cleanLbl = /^\d+$/.test(q.label.trim()) ? `Câu ${q.label.trim()}` : q.label;
      const b = document.createElement('b');
      const secPrefix = q.sectionNo ? `Phần ${q.sectionNo} · ` : '';
      b.textContent = `${secPrefix}${cleanLbl} (Đáp án: ${q.answer}): `;
      p.appendChild(b);
      p.appendChild(document.createTextNode(q.explanation!.trim()));
      section.appendChild(p);
    }
  }

  return section.innerHTML;
}
