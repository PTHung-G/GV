import type { Metadata } from 'next';
import Link from 'next/link';
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  FileText,
  Layers,
  RefreshCw,
  ScanLine,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import { SiteHeader } from '@/components/site-header';
import { SiteFooter } from '@/components/site-footer';
import { ProductWindow } from '@/components/home/product-window';
import { RotatingPhrase } from '@/components/home/rotating-phrase';
import { StartActions } from '@/components/home/start-actions';
import { basePath } from '@/lib/api-url';

export const metadata: Metadata = {
  title: { absolute: 'Soạn đề, đáp án và chấm bài · Hỗ trợ giáo viên' },
  description:
    'Soạn đề thi AI trên trang A4 chuẩn in, lập ma trận CV 7991, OCR PDF sang đề, vẽ hình Toán SVG, trộn tới 30 mã đề, xuất Word MathType/PDF và chấm bài OMR từ ảnh hoặc PDF nhiều trang.',
};

const QUICK_PILLARS = [
  'Soạn thảo A4 & lưu lịch sử phiên bản tự động',
  'Ma trận CV 7991, OCR PDF & vẽ hình SVG 0 credit',
  'Trộn tới 30 mã đề · Xuất Word MathType & PDF',
  'Quét OMR điện thoại, PDF nhiều trang & chỉ số D',
];

const WORKFLOW_CARDS = [
  {
    icon: Layers,
    eyebrow: 'Trộn mã đề & Ma trận',
    title: 'Sinh tối đa 30 mã đề, giữ nhóm ngữ liệu & phiếu OMR',
    body: 'Tự động xáo trộn câu hỏi và phương án A–D, giữ nguyên đoạn đọc hiểu/cloze, xuất ZIP trọn bộ Word/PDF kèm đáp án và phiếu tô có sẵn SBD.',
    href: '/ma-tran',
    cta: 'Lập ma trận & bộ mã đề',
  },
  {
    icon: ScanLine,
    eyebrow: 'Chấm bài từ ảnh & PDF',
    title: 'Chụp điện thoại hoặc tải PDF nhiều trang, thống kê chỉ số D',
    body: 'Nhận diện phiếu trắc nghiệm OMR, gợi ý chấm tự luận theo barem, soi ô tô trực tiếp, phân tích độ phân cách câu hỏi D và xuất Excel nhiều sheet.',
    href: '/grading',
    cta: 'Mở danh sách đợt chấm',
  },
  {
    icon: FileText,
    eyebrow: 'Chuyển đổi PDF / Ảnh',
    title: 'Số hoá đề PDF, ảnh chụp & tệp Word (.docx) trong vài giây',
    body: 'Tải lên đề thi PDF hoặc ảnh scan để AI nhận diện công thức toán/hình vẽ sang trang A4 chỉnh sửa ngay, không cần gõ lại thủ công.',
    href: '/chuyen-doi',
    cta: 'Chuyển PDF / Ảnh sang đề',
  },
];

const FAQ_ITEMS = [
  [
    'Có cần cài đặt phần mềm hay ứng dụng riêng không?',
    'Không. Bạn soạn đề và quản lý bảng điểm ngay trên trình duyệt máy tính; khi cần chấm bài, chỉ cần mở trình duyệt trên điện thoại để chụp ảnh bài làm.',
  ],
  [
    'Đề thi và đáp án có bị lẫn vào cùng một file không?',
    'Không. Trình soạn tách riêng Đề thi (cho học sinh) và Đáp án & Barem (cho giáo viên) ở hai trang độc lập nhưng luôn đồng bộ với nhau.',
  ],
  [
    'Tôi dạy môn khác hoặc bậc Đại học có dùng được không?',
    'Có. Bạn có thể tự nhập tên môn học, học phần, tải lên tệp Word (.docx) hoặc danh sách lớp Excel/CSV bất kỳ theo nhu cầu giảng dạy của mình.',
  ],
  [
    'AI có tự quyết định điểm số của học sinh không?',
    'Không. Kết quả nhận diện chỉ đóng vai trò gợi ý theo barem. Giáo viên luôn là người xem lại, điều chỉnh và xác nhận điểm cuối cùng trước khi xuất bảng điểm.',
  ],
];

export default function HomePage() {
  return (
    <>
      <SiteHeader />
      <main className="flex-1 bg-surface text-ink">
        {/* 1. JENNI-STYLE CENTERED HERO */}
        <section
          aria-labelledby="hero-title"
          className="relative overflow-hidden border-b border-line bg-surface-2/50"
        >
          <div className="mx-auto max-w-[1160px] px-5 pt-12 pb-10 text-center sm:px-8 sm:pt-18 sm:pb-14">
            <div className="mx-auto inline-flex items-center gap-2 rounded-full border border-line-strong bg-surface px-3.5 py-1 text-[12px] font-medium text-ink-2 shadow-[var(--shadow-xs)]">
              <Sparkles className="size-3.5 text-accent" aria-hidden />
              <span>Không gian soạn đề &amp; chấm bài cho giáo viên</span>
            </div>

            <h1
              id="hero-title"
              className="mx-auto mt-6 max-w-[820px] text-[36px] leading-[1.1] font-semibold tracking-[-0.04em] text-balance sm:text-[58px] lg:text-[66px]"
            >
              Soạn đề chuẩn xác,
              <br />
              chấm bài <RotatingPhrase />
            </h1>

            <p className="mx-auto mt-5 max-w-[580px] text-[15.5px] leading-7 text-ink-2 sm:text-[17px]">
              Viết và chỉnh sửa trực tiếp trên trang A4 với công thức toán, đổi câu tương tự tức thì,
              tách riêng đáp án &amp; barem, rồi chấm bài từ ảnh điện thoại.
            </p>

            <div className="mt-8 flex justify-center">
              <StartActions showCreditOffer />
            </div>

            <div className="mx-auto mt-10 grid max-w-[920px] grid-cols-2 gap-x-6 gap-y-3 border-t border-line pt-6 text-left text-[12.5px] font-medium text-ink-2 sm:grid-cols-4 sm:text-center sm:text-[13px]">
              {QUICK_PILLARS.map((item) => (
                <p key={item} className="flex items-center gap-2 sm:justify-center">
                  <Check className="size-3.5 shrink-0 text-accent" aria-hidden />
                  <span>{item}</span>
                </p>
              ))}
            </div>
          </div>

          {/* 2. LARGE CENTERED PRODUCT SHOWCASE (JENNI WORKSPACE) */}
          <div className="mx-auto max-w-[1160px] px-4 pb-14 sm:px-8 sm:pb-20">
            <ProductWindow />
          </div>
        </section>

        {/* 3. ALTERNATING BENTO SHOWCASE */}
        <section
          aria-labelledby="features-title"
          className="mx-auto max-w-[1160px] px-5 py-16 sm:px-8 sm:py-22"
        >
          <div className="mx-auto max-w-[640px] text-center">
            <p className="text-[12px] font-semibold tracking-[0.12em] text-accent uppercase">
              Tính năng cốt lõi
            </p>
            <h2
              id="features-title"
              className="mt-3 text-3xl font-semibold tracking-tight text-balance sm:text-4xl"
            >
              Mọi công đoạn ra đề trong một trình soạn thảo gọn gàng.
            </h2>
          </div>

          <div className="mt-14 space-y-12">
            {/* Row 1: Instant Similar Swap & Matrix */}
            <div className="grid items-center gap-8 rounded-lg border border-line bg-surface-2 p-6 sm:p-10 lg:grid-cols-2 lg:gap-12">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-ok-soft px-3 py-1 text-[11.5px] font-semibold text-ok">
                  <RefreshCw className="size-3.5" aria-hidden />
                  Đổi câu tức thì &amp; Ma trận đề
                </span>
                <h3 className="mt-4 text-2xl font-semibold tracking-tight sm:text-3xl">
                  Đổi câu tương tự chỉ với một cú nhấp, không phải chờ đợi.
                </h3>
                <p className="mt-3 text-[15px] leading-7 text-ink-2">
                  Khi cần thay một câu hỏi chưa ưng ý, bạn có thể chọn ngay phiên bản tương đồng
                  cùng dạng bài, cùng hoặc khác mức độ ngay trên lề trang A4 — số thứ tự và bố cục
                  tự động giữ nguyên.
                </p>
                <ul className="mt-5 space-y-2 text-[13.5px] text-ink-2">
                  <li className="flex items-center gap-2">
                    <Check className="size-4 text-accent" aria-hidden />
                    Lọc câu thay thế theo mức độ: Cùng mức, Dễ hơn hoặc Khó hơn
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="size-4 text-accent" aria-hidden />
                    Lập ma trận &amp; bản đặc tả chuẩn CV 7991, tự kiểm tra tổng 10 điểm
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="size-4 text-accent" aria-hidden />
                    Vẽ đồ thị hàm số, bảng biến thiên &amp; hình không gian SVG trực tiếp (không tốn credit)
                  </li>
                </ul>
              </div>

              {/* Real screenshot of Đổi câu tương tự */}
              <div className="overflow-hidden rounded-lg border border-line-strong bg-surface shadow-[var(--shadow-md)]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={basePath('/landing/feature-swap.png')}
                  alt="Tính năng Đổi câu tương tự trực tiếp trên câu hỏi Toán 9"
                  width={1304}
                  height={1104}
                  loading="lazy"
                  decoding="async"
                  className="block h-auto w-full object-cover"
                />
              </div>
            </div>

            {/* Row 2: Export & Mix Exam Codes (Real Screenshot) */}
            <div className="grid items-center gap-8 rounded-lg border border-line bg-surface-2 p-6 sm:p-10 lg:grid-cols-2 lg:gap-12">
              <div className="order-2 overflow-hidden rounded-lg border border-line-strong bg-surface shadow-[var(--shadow-md)] lg:order-1">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={basePath('/landing/feature-export.png')}
                  alt="Giao diện Xuất đề, trộn nhiều mã đề và tự động cập nhật đáp án"
                  width={2304}
                  height={1620}
                  loading="lazy"
                  decoding="async"
                  className="block h-auto w-full object-cover"
                />
              </div>

              <div className="order-1 lg:order-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-3 py-1 text-[11.5px] font-semibold text-accent">
                  <SlidersHorizontal className="size-3.5" aria-hidden />
                  Trộn mã đề &amp; Xuất bản chuẩn A4
                </span>
                <h3 className="mt-4 text-2xl font-semibold tracking-tight sm:text-3xl">
                  Trộn tới 30 mã đề độc lập, xuất Word MathType &amp; PDF một chạm.
                </h3>
                <p className="mt-3 text-[15px] leading-7 text-ink-2">
                  Xáo trộn thứ tự câu trong từng phần và phương án A–D mà vẫn giữ chặt nhóm đọc hiểu/cloze,
                  gắn danh sách lớp để in sẵn số báo danh trên phiếu tô OMR, xuất Word (Equation hoặc
                  MathType), tải PDF trực tiếp và lưu lịch sử phiên bản tự động.
                </p>
                <Link
                  href="/my-exams"
                  className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-accent hover:underline"
                >
                  Mở không gian soạn đề <ArrowUpRight className="size-4" aria-hidden />
                </Link>
              </div>
            </div>

            {/* Row 3: Community Exams Library (Real Screenshot) */}
            <div className="grid items-center gap-8 rounded-lg border border-line bg-surface-2 p-6 sm:p-10 lg:grid-cols-2 lg:gap-12">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-3 py-1 text-[11.5px] font-semibold text-accent">
                  <FileText className="size-3.5" aria-hidden />
                  Thư viện đề tham khảo
                </span>
                <h3 className="mt-4 text-2xl font-semibold tracking-tight sm:text-3xl">
                  Đề mẫu chuẩn cấu trúc nhiều môn học, mở ra là sửa được ngay.
                </h3>
                <p className="mt-3 text-[15px] leading-7 text-ink-2">
                  Tham khảo hàng loạt đề kiểm tra và đề ôn tập được biên soạn đầy đủ theo cấu trúc
                  hiện hành từ Tiểu học, THCS đến THPT — sao chép về tài khoản để chỉnh sửa hoặc
                  in phát hành ngay.
                </p>
                <Link
                  href="/exams"
                  className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-accent hover:underline"
                >
                  Khám phá kho đề tham khảo <ArrowUpRight className="size-4" aria-hidden />
                </Link>
              </div>

              <div className="overflow-hidden rounded-lg border border-line-strong bg-surface shadow-[var(--shadow-md)]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={basePath('/landing/feature-exams.png')}
                  alt="Thư viện đề thi tham khảo nhiều môn học trên hệ thống"
                  width={2352}
                  height={1800}
                  loading="lazy"
                  decoding="async"
                  className="block h-auto w-full object-cover object-top"
                />
              </div>
            </div>
          </div>

          {/* 3-Card Clean Grid for Release & Grading */}
          <div className="mt-8 grid gap-5 md:grid-cols-3">
            {WORKFLOW_CARDS.map((card) => {
              const Icon = card.icon;
              return (
                <article
                  key={card.title}
                  className="flex flex-col rounded-lg border border-line bg-surface p-6 transition-colors hover:border-line-strong"
                >
                  <span className="grid size-9 place-items-center rounded-md bg-surface-2 text-accent">
                    <Icon className="size-4.5" strokeWidth={1.75} aria-hidden />
                  </span>
                  <p className="mt-5 text-[11px] font-semibold tracking-[0.1em] text-ink-3 uppercase">
                    {card.eyebrow}
                  </p>
                  <h3 className="mt-1.5 text-[18px] leading-snug font-semibold text-ink">
                    {card.title}
                  </h3>
                  <p className="mt-2.5 flex-1 text-[13.5px] leading-relaxed text-ink-2">
                    {card.body}
                  </p>
                  <Link
                    href={card.href}
                    className="mt-5 inline-flex items-center gap-1.5 text-[13px] font-semibold text-ink hover:text-accent"
                  >
                    {card.cta} <ArrowRight className="size-3.5" aria-hidden />
                  </Link>
                </article>
              );
            })}
          </div>
        </section>

        {/* 4. DARK CONTRAST BAND: GRADING REVIEW */}
        <section aria-labelledby="review-title" className="bg-ink text-surface">
          <div className="mx-auto grid max-w-[1160px] items-center gap-10 px-5 py-16 sm:px-8 sm:py-20 lg:grid-cols-2 lg:gap-16">
            <div>
              <p className="text-xs font-medium tracking-widest text-surface/75 uppercase">
                Duyệt kết quả chấm
              </p>
              <h2
                id="review-title"
                className="mt-3 text-3xl leading-tight font-semibold tracking-tight sm:text-4xl"
              >
                Xem điểm từng phần
                <br />
                trước khi chốt bảng điểm.
              </h2>
              <p className="mt-4 max-w-md text-sm leading-7 text-surface/80">
                Quét phiếu OMR qua camera điện thoại hoặc tải lên file PDF scan nhiều trang, chấm gợi ý
                tự luận theo barem, xem độ lệch chuẩn và chỉ số phân cách câu hỏi D. Mỗi đợt chấm lưu cố
                định đề và barem tại thời điểm phát hành.
              </p>
            </div>
            <div className="min-w-0 rounded-lg border border-line bg-surface p-5 text-ink sm:p-6">
              <div className="mb-4 flex items-center justify-between gap-2">
                <span className="text-sm font-semibold">Bảng điểm · Lớp 9A</span>
                <span className="text-[11px] text-ink-3">Dữ liệu minh họa</span>
              </div>
              <table className="w-full text-left text-xs sm:text-sm">
                <caption className="sr-only">
                  Ví dụ bảng điểm minh họa, không phải dữ liệu học sinh thực tế
                </caption>
                <thead>
                  <tr className="border-y border-line text-[11px] text-ink-3">
                    <th className="py-2.5 font-medium">Mã bài</th>
                    <th className="py-2.5 text-right font-medium">TN</th>
                    <th className="py-2.5 text-right font-medium">TL</th>
                    <th className="py-2.5 text-right font-medium">Tổng</th>
                  </tr>
                </thead>
                <tbody>
                  {[
                    ['9A-01', '3,0', '6,5', '9,5'],
                    ['9A-02', '2,5', '5,0', '7,5'],
                    ['9A-03', '3,0', '7,0', '10,0'],
                  ].map((row) => (
                    <tr key={row[0]} className="border-b border-line">
                      {row.map((cell, i) => (
                        <td
                          key={i}
                          className={`py-3.5 tabular-nums ${i ? 'text-right' : ''} ${
                            i === 3 ? 'font-semibold' : ''
                          }`}
                        >
                          {cell}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="mt-4 flex items-center gap-2 text-xs font-medium text-ok">
                <Check className="size-3.5" aria-hidden /> Kết quả cuối cùng do giáo viên xác nhận.
              </p>
            </div>
          </div>
        </section>

        {/* 5. FAQ */}
        <section
          aria-labelledby="faq-title"
          className="mx-auto grid max-w-[1160px] gap-8 px-5 py-16 sm:px-8 sm:py-20 lg:grid-cols-[0.75fr_1fr] lg:gap-16"
        >
          <div>
            <p className="text-xs font-semibold tracking-widest text-accent uppercase">
              Câu hỏi thường gặp
            </p>
            <h2 id="faq-title" className="mt-3 text-3xl font-semibold tracking-tight">
              Thông tin sử dụng
            </h2>
          </div>
          <div>
            {FAQ_ITEMS.map(([question, answer]) => (
              <details
                key={question}
                className="group border-b border-line py-5 first:border-t"
              >
                <summary className="cursor-pointer text-[14.5px] leading-6 font-semibold marker:text-accent">
                  {question}
                </summary>
                <p className="mt-2.5 pl-4 text-sm leading-7 text-ink-2">{answer}</p>
              </details>
            ))}
          </div>
        </section>

        {/* 6. BOTTOM CTA */}
        <section className="border-t border-line bg-surface-2/60">
          <div className="mx-auto flex max-w-[1160px] flex-wrap items-center justify-between gap-7 px-5 py-12 sm:px-8">
            <div>
              <p className="text-2xl font-semibold tracking-tight">
                Sẵn sàng soạn đề và chấm bài nhanh hơn?
              </p>
              <p className="mt-1.5 text-sm text-ink-2">
                Đăng nhập để vào không gian làm việc, hoặc xem thử các đề tham khảo ngay.
              </p>
            </div>
            <StartActions />
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
