import { basePath } from '@/lib/api-url';
import { renderMathInHtml } from '@/lib/math';

export function formatInlineMarkdown(escaped: string): string {
  return escaped
    .replace(
      /\[([^\]\n]+)\]\(((?:\/(?!\/)|https?:\/\/)[^)\s"'<>]+)\)/g,
      (_match, label: string, url: string) => {
        const isInternal = url.startsWith('/');
        const rawHref = isInternal ? basePath(url) : url;
        const href = rawHref
          .replace(/"/g, '&quot;')
          .replace(/'/g, '&#39;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;');
        const attrs = isInternal ? '' : ' target="_blank" rel="noopener noreferrer"';
        return `<a href="${href}"${attrs} class="font-medium text-accent underline underline-offset-2 hover:text-accent/80">${label}</a>`;
      },
    )
    .replace(/\*\*([^*\n]+)\*\*/g, '<strong class="font-semibold text-ink">$1</strong>')
    .replace(/(^|[^*])\*([^*\n]+)\*(?!\*)/g, '$1<em>$2</em>')
    .replace(
      /`([^`\n]+)`/g,
      '<code class="rounded-sm bg-surface-2 px-1 py-0.5 font-mono text-[11.5px] text-ink">$1</code>',
    );
}

export function formatAssistantMessageHtml(raw: string): string {
  if (!raw) return '';
  const normalizedMath = raw
    .replace(/\\\[([\s\S]*?)\\\]/g, (_m, inner: string) => `\n$$${inner.replace(/\s*\r?\n\s*/g, ' ').trim()}$$\n`)
    .replace(/\\\(([\s\S]*?)\\\)/g, (_m, inner: string) => `$${inner.trim()}$`);

  const escaped = normalizedMath
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

  const lines = escaped.split(/\r?\n/);
  const out: string[] = [];
  let inUl = false;
  let inOl = false;

  const closeLists = () => {
    if (inUl) {
      out.push('</ul>');
      inUl = false;
    }
    if (inOl) {
      out.push('</ol>');
      inOl = false;
    }
  };

  const splitPipeRow = (row: string) =>
    row
      .trim()
      .replace(/^\|/, '')
      .replace(/\|$/, '')
      .split('|')
      .map((cell) => cell.trim());

  const isSeparatorRow = (row: string) =>
    /^\|?(?:\s*:?-{2,}:?\s*\|)+\s*:?-{2,}:?\s*\|?$/.test(row.trim());

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      closeLists();
      continue;
    }

    if (trimmed.includes('|') && i + 1 < lines.length && isSeparatorRow(lines[i + 1])) {
      closeLists();
      const headers = splitPipeRow(trimmed);
      const rows: string[][] = [];
      let j = i + 2;
      while (j < lines.length && lines[j].trim().includes('|') && !isSeparatorRow(lines[j])) {
        rows.push(splitPipeRow(lines[j]));
        j += 1;
      }
      i = j - 1;
      const thead = `<thead><tr class="border-b border-line bg-surface-2/80">${headers
        .map((h) => `<th class="px-2 py-1.5 text-left font-semibold text-ink">${formatInlineMarkdown(h)}</th>`)
        .join('')}</tr></thead>`;
      const tbody = `<tbody>${rows
        .map(
          (r) =>
            `<tr class="border-b border-line/60 last:border-b-0">${headers
              .map((_, idx) => `<td class="px-2 py-1.5 align-top text-ink-2">${formatInlineMarkdown(r[idx] ?? '')}</td>`)
              .join('')}</tr>`,
        )
        .join('')}</tbody>`;
      out.push(
        `<div class="my-2 overflow-x-auto rounded-md border border-line bg-surface"><table class="w-full border-collapse text-[12px]">${thead}${tbody}</table></div>`,
      );
      continue;
    }

    if (/^-{3,}$/.test(trimmed)) {
      closeLists();
      out.push('<hr class="my-2.5 border-line" />');
      continue;
    }

    const h4 = trimmed.match(/^####\s+(.+)$/);
    if (h4) {
      closeLists();
      out.push(`<h5 class="mt-2.5 mb-1 text-[12.5px] font-semibold text-ink">${formatInlineMarkdown(h4[1])}</h5>`);
      continue;
    }
    const h3 = trimmed.match(/^###\s+(.+)$/);
    if (h3) {
      closeLists();
      out.push(`<h4 class="mt-3 mb-1 text-[13px] font-semibold text-ink">${formatInlineMarkdown(h3[1])}</h4>`);
      continue;
    }
    const h2 = trimmed.match(/^#{1,2}\s+(.+)$/);
    if (h2) {
      closeLists();
      out.push(`<h3 class="mt-3 mb-1.5 text-[13.5px] font-semibold text-ink">${formatInlineMarkdown(h2[1])}</h3>`);
      continue;
    }

    if (trimmed.startsWith('&gt;')) {
      closeLists();
      out.push(
        `<blockquote class="my-1.5 border-l-2 border-accent/50 pl-2.5 text-[12.5px] text-ink-2">${formatInlineMarkdown(
          trimmed.replace(/^&gt;\s?/, ''),
        )}</blockquote>`,
      );
      continue;
    }

    const ul = trimmed.match(/^[-*•]\s+(.+)$/);
    if (ul) {
      if (inOl) {
        out.push('</ol>');
        inOl = false;
      }
      if (!inUl) {
        out.push('<ul class="my-1.5 list-disc space-y-1 pl-5">');
        inUl = true;
      }
      out.push(`<li>${formatInlineMarkdown(ul[1])}</li>`);
      continue;
    }

    const ol = trimmed.match(/^(\d+)[.)]\s+(.+)$/);
    if (ol) {
      if (inUl) {
        out.push('</ul>');
        inUl = false;
      }
      if (!inOl) {
        out.push('<ol class="my-1.5 list-decimal space-y-1 pl-5">');
        inOl = true;
      }
      out.push(`<li>${formatInlineMarkdown(ol[2])}</li>`);
      continue;
    }

    closeLists();
    out.push(`<p class="my-1.5 first:mt-0 last:mb-0">${formatInlineMarkdown(trimmed)}</p>`);
  }

  closeLists();
  return renderMathInHtml(out.join(''));
}

export function describePageContext(pathname: string): {
  label: string;
  isEditor: boolean;
  suggestions: string[];
} {
  if (pathname.startsWith('/doc/')) {
    return {
      label: 'Trình soạn đề A4',
      isEditor: true,
      suggestions: [],
    };
  }
  if (pathname.startsWith('/grading')) {
    return {
      label: 'Chấm bài AI & OMR',
      isEditor: false,
      suggestions: [
        'Hướng dẫn tạo đợt chấm mới',
        'Cách quét phiếu OMR bằng điện thoại?',
        'Chấm tự luận AI hoạt động thế nào?',
      ],
    };
  }
  if (pathname.startsWith('/question-bank')) {
    return {
      label: 'Kho câu hỏi',
      isEditor: false,
      suggestions: [
        'Cách tách câu hỏi từ file PDF/Word?',
        'Kho 55 môn có những môn nào?',
        'Cách lắp ghép đề từ kho câu hỏi?',
      ],
    };
  }
  if (pathname.startsWith('/my-exams')) {
    return {
      label: 'Đề thi của tôi',
      isEditor: false,
      suggestions: [
        'Hướng dẫn tạo đề thi mới trên trang A4',
        'Cách trộn nhiều mã đề & xuất Word/PDF?',
        'Tôi muốn sửa một đề thi cũ thì làm sao?',
      ],
    };
  }
  if (pathname.startsWith('/account')) {
    return {
      label: 'Tài khoản & Credit AI',
      isEditor: false,
      suggestions: [
        'Cách nhận thêm Credit AI miễn phí?',
        'Các gói thành viên có hạn mức gì?',
        'Xem lại khảo sát & phản hồi Admin ở đâu?',
      ],
    };
  }
  if (pathname.startsWith('/classes')) {
    return {
      label: 'Quản lý lớp học',
      isEditor: false,
      suggestions: [
        'Cách thêm danh sách học sinh vào lớp?',
        'Liên kết lớp học với đợt chấm bài?',
      ],
    };
  }
  if (pathname.startsWith('/exam-releases')) {
    return {
      label: 'Bộ mã đề & Xuất bản',
      isEditor: false,
      suggestions: [
        'Cách trộn mã đề và in phiếu tô OMR?',
        'Quét phiếu OMR ở mục nào?',
      ],
    };
  }
  if (pathname.startsWith('/chuyen-doi')) {
    return {
      label: 'Chuyển PDF / Ảnh sang Word',
      isEditor: false,
      suggestions: [
        'Cách chuyển PDF nhiều trang thành đề thi Word?',
        'Làm sao cắt hình vẽ sau khi OCR?',
      ],
    };
  }
  if (pathname.startsWith('/ma-tran')) {
    return {
      label: 'Ma trận & Đặc tả đề thi',
      isEditor: false,
      suggestions: [
        'Cách lập ma trận chuẩn CV 7991 40-30-30?',
        'Tạo ma trận Tiếng Anh THPT 2025 (40 câu) thế nào?',
      ],
    };
  }
  if (pathname.startsWith('/hub')) {
    return {
      label: 'Sảnh tính năng',
      isEditor: false,
      suggestions: [
        'Bắt đầu soạn đề thi AI như thế nào?',
        'Hướng dẫn chấm phiếu OMR bằng điện thoại',
      ],
    };
  }
  if (pathname.startsWith('/exams')) {
    return {
      label: 'Đề thi cộng đồng',
      isEditor: false,
      suggestions: [
        'Cách sao chép đề mẫu về chỉnh sửa và trộn mã?',
        'Làm sao chia sẻ đề của tôi lên kho cộng đồng?',
      ],
    };
  }
  if (pathname.startsWith('/library')) {
    return {
      label: 'Kho tài liệu',
      isEditor: false,
      suggestions: ['Tải đề mẫu/ma trận lên để AI tham khảo thế nào?'],
    };
  }
  if (pathname.startsWith('/memory')) {
    return {
      label: 'Trí nhớ trợ lý',
      isEditor: false,
      suggestions: ['Tôi nên lưu quy ước gì để AI soạn đề đúng ý?'],
    };
  }
  if (pathname.startsWith('/share/')) {
    return {
      label: 'Đề thi được chia sẻ',
      isEditor: false,
      suggestions: ['Cách để lại góp ý hoặc sao đề này về tài khoản?'],
    };
  }
  return {
    label: pathname === '/' ? 'Trang chủ' : 'Nền tảng Hỗ trợ giáo viên',
    isEditor: false,
    suggestions: [
      'Web này có những tính năng chính nào?',
      'Hướng dẫn tôi bắt đầu soạn đề thi AI',
      'Tôi muốn chấm bài hoặc tìm kho câu hỏi',
    ],
  };
}
