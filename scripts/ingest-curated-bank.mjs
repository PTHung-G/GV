/**
 * Ingests the 55-subject K-1..K-9 + University knowledge tree, 35,000+ tagged questions,
 * precomputed similarity indexes, and figure images from D:\My_Project\Question-bank
 * into compact lazy-loadable shards inside .data/curated-bank/.
 *
 * Usage: node scripts/ingest-curated-bank.mjs [sourceDir]
 */
import fs from 'node:fs';
import path from 'node:path';

const SOURCE_ROOT = path.resolve(process.argv[2] || process.env.CURATED_BANK_SOURCE || 'D:/My_Project/Question-bank');
const OUT_ROOT = path.resolve(process.cwd(), '.data', 'curated-bank');

const SUBJECT_DEFS = [
  // Lớp 9 (12 môn)
  { slug: 'toan9', grade: 9, subjectId: 'toan', relDir: 'Toán-9/final-deliverable', name: 'Toán 9', cluster: 'Toán học' },
  { slug: 'van9', grade: 9, subjectId: 'ngu-van', relDir: 'Kho-Lớp-9/Ngữ-văn-9/final-deliverable', name: 'Ngữ văn 9', cluster: 'Ngôn ngữ' },
  { slug: 'anh9', grade: 9, subjectId: 'tieng-anh', relDir: 'Kho-Lớp-9/Tiếng-Anh-9/final-deliverable', name: 'Tiếng Anh 9', cluster: 'Ngôn ngữ' },
  { slug: 'li9', grade: 9, subjectId: 'vat-li', relDir: 'Kho-Lớp-9/Vật-lí-9/final-deliverable', name: 'Vật lí 9', cluster: 'Khoa học Tự nhiên' },
  { slug: 'hoa9', grade: 9, subjectId: 'hoa-hoc', relDir: 'Kho-Lớp-9/Hóa-học-9/final-deliverable', name: 'Hóa học 9', cluster: 'Khoa học Tự nhiên' },
  { slug: 'sinh9', grade: 9, subjectId: 'sinh-hoc', relDir: 'Kho-Lớp-9/Sinh-học-9/final-deliverable', name: 'Sinh học 9', cluster: 'Khoa học Tự nhiên' },
  { slug: 'khtn9', grade: 9, subjectId: 'khtn', relDir: 'Kho-Lớp-9/Khoa-học-tự-nhiên-9/final-deliverable', name: 'Khoa học tự nhiên 9', cluster: 'Khoa học Tự nhiên' },
  { slug: 'su9', grade: 9, subjectId: 'lich-su', relDir: 'Kho-Lớp-9/Lịch-sử-9/final-deliverable', name: 'Lịch sử 9', cluster: 'Khoa học Xã hội & Tin học' },
  { slug: 'dia9', grade: 9, subjectId: 'dia-li', relDir: 'Kho-Lớp-9/Địa-lí-9/final-deliverable', name: 'Địa lí 9', cluster: 'Khoa học Xã hội & Tin học' },
  { slug: 'sudia9', grade: 9, subjectId: 'lich-su-dia-li', relDir: 'Kho-Lớp-9/Lịch-sử-và-Địa-lí-9/final-deliverable', name: 'Lịch sử và Địa lí 9', cluster: 'Khoa học Xã hội & Tin học' },
  { slug: 'gdcd9', grade: 9, subjectId: 'gdcd', relDir: 'Kho-Lớp-9/GDCD-9/final-deliverable', name: 'GDCD 9', cluster: 'Khoa học Xã hội & Tin học' },
  { slug: 'tin9', grade: 9, subjectId: 'tin-hoc', relDir: 'Kho-Lớp-9/Tin-học-9/final-deliverable', name: 'Tin học 9', cluster: 'Khoa học Xã hội & Tin học' },

  // Lớp 8 (12 môn)
  { slug: 'toan8', grade: 8, subjectId: 'toan', relDir: 'Kho-Lớp-8/Toán-8/final-deliverable', name: 'Toán 8', cluster: 'Toán học' },
  { slug: 'van8', grade: 8, subjectId: 'ngu-van', relDir: 'Kho-Lớp-8/Ngữ-văn-8/final-deliverable', name: 'Ngữ văn 8', cluster: 'Ngôn ngữ' },
  { slug: 'anh8', grade: 8, subjectId: 'tieng-anh', relDir: 'Kho-Lớp-8/Tiếng-Anh-8/final-deliverable', name: 'Tiếng Anh 8', cluster: 'Ngôn ngữ' },
  { slug: 'li8', grade: 8, subjectId: 'vat-li', relDir: 'Kho-Lớp-8/Vật-lí-8/final-deliverable', name: 'Vật lí 8', cluster: 'Khoa học Tự nhiên' },
  { slug: 'hoa8', grade: 8, subjectId: 'hoa-hoc', relDir: 'Kho-Lớp-8/Hóa-học-8/final-deliverable', name: 'Hóa học 8', cluster: 'Khoa học Tự nhiên' },
  { slug: 'sinh8', grade: 8, subjectId: 'sinh-hoc', relDir: 'Kho-Lớp-8/Sinh-học-8/final-deliverable', name: 'Sinh học 8', cluster: 'Khoa học Tự nhiên' },
  { slug: 'khtn8', grade: 8, subjectId: 'khtn', relDir: 'Kho-Lớp-8/Khoa-học-tự-nhiên-8/final-deliverable', name: 'Khoa học tự nhiên 8', cluster: 'Khoa học Tự nhiên' },
  { slug: 'su8', grade: 8, subjectId: 'lich-su', relDir: 'Kho-Lớp-8/Lịch-sử-8/final-deliverable', name: 'Lịch sử 8', cluster: 'Khoa học Xã hội & Tin học' },
  { slug: 'dia8', grade: 8, subjectId: 'dia-li', relDir: 'Kho-Lớp-8/Địa-lí-8/final-deliverable', name: 'Địa lí 8', cluster: 'Khoa học Xã hội & Tin học' },
  { slug: 'sudia8', grade: 8, subjectId: 'lich-su-dia-li', relDir: 'Kho-Lớp-8/Lịch-sử-và-Địa-lí-8/final-deliverable', name: 'Lịch sử và Địa lí 8', cluster: 'Khoa học Xã hội & Tin học' },
  { slug: 'gdcd8', grade: 8, subjectId: 'gdcd', relDir: 'Kho-Lớp-8/GDCD-8/final-deliverable', name: 'GDCD 8', cluster: 'Khoa học Xã hội & Tin học' },
  { slug: 'tin8', grade: 8, subjectId: 'tin-hoc', relDir: 'Kho-Lớp-8/Tin-học-8/final-deliverable', name: 'Tin học 8', cluster: 'Khoa học Xã hội & Tin học' },

  // Lớp 7 (3 môn)
  { slug: 'khtn7', grade: 7, subjectId: 'khtn', relDir: 'Kho-Lớp-7/Khoa-học-tự-nhiên-7/final-deliverable', name: 'Khoa học tự nhiên 7', cluster: 'Khoa học Tự nhiên' },
  { slug: 'sudia7', grade: 7, subjectId: 'lich-su-dia-li', relDir: 'Kho-Lớp-7/Lịch-sử-và-Địa-lí-7/final-deliverable', name: 'Lịch sử và Địa lí 7', cluster: 'Khoa học Xã hội & Tin học' },
  { slug: 'cn7', grade: 7, subjectId: 'cong-nghe', relDir: 'Kho-Lớp-7/Công-nghệ-7/final-deliverable', name: 'Công nghệ 7', cluster: 'Khoa học & Công nghệ' },

  // Lớp 6 (3 môn)
  { slug: 'toan6', grade: 6, subjectId: 'toan', relDir: 'Kho-Lớp-6/Toán-6/final-deliverable', name: 'Toán 6', cluster: 'Toán học' },
  { slug: 'tin6', grade: 6, subjectId: 'tin-hoc', relDir: 'Kho-Lớp-6/Tin-học-6/final-deliverable', name: 'Tin học 6', cluster: 'Khoa học Xã hội & Tin học' },
  { slug: 'gdcd6', grade: 6, subjectId: 'gdcd', relDir: 'Kho-Lớp-6/GDCD-6/final-deliverable', name: 'GDCD 6', cluster: 'Khoa học Xã hội & Tin học' },

  // Tiểu học Lớp 1–5 (5 môn)
  { slug: 'kh5', grade: 5, subjectId: 'khoa-hoc', relDir: 'Kho-Lớp-5/Khoa-học-5/final-deliverable', name: 'Khoa học 5', cluster: 'Tiểu học (Lớp 1–5)' },
  { slug: 'cn4', grade: 4, subjectId: 'cong-nghe', relDir: 'Kho-Lớp-4/Công-nghệ-4/final-deliverable', name: 'Công nghệ 4', cluster: 'Tiểu học (Lớp 1–5)' },
  { slug: 'cn3', grade: 3, subjectId: 'cong-nghe', relDir: 'Kho-Lớp-3/Công-nghệ-3/final-deliverable', name: 'Công nghệ 3', cluster: 'Tiểu học (Lớp 1–5)' },
  { slug: 'toan2', grade: 2, subjectId: 'toan', relDir: 'Kho-Lớp-2/Toán-2/final-deliverable', name: 'Toán 2', cluster: 'Tiểu học (Lớp 1–5)' },
  { slug: 'tv1', grade: 1, subjectId: 'tieng-viet', relDir: 'Kho-Lớp-1/Tiếng-Việt-1/final-deliverable', name: 'Tiếng Việt 1', cluster: 'Tiểu học (Lớp 1–5)' },

  // Đại học — CNTT (10 môn)
  { slug: 'cs_intro_oop', grade: 'dh-1', subjectId: 'cs-intro-oop', relDir: 'Kho-Đại-học/Computer-Science/01-Nhap-mon-Lap-trinh-OOP/final-deliverable', name: 'Nhập môn Lập trình & OOP', cluster: 'Đại học — CNTT' },
  { slug: 'cs_discrete_math', grade: 'dh-1', subjectId: 'cs-discrete-math', relDir: 'Kho-Đại-học/Computer-Science/02-Toan-roi-rac/final-deliverable', name: 'Toán rời rạc', cluster: 'Đại học — CNTT' },
  { slug: 'cs_dsa', grade: 'dh-2', subjectId: 'cs-dsa', relDir: 'Kho-Đại-học/Computer-Science/03-Cau-truc-du-lieu-Giai-thuat/final-deliverable', name: 'Cấu trúc dữ liệu & Giải thuật', cluster: 'Đại học — CNTT' },
  { slug: 'cs_comp_arch', grade: 'dh-2', subjectId: 'cs-comp-arch', relDir: 'Kho-Đại-học/Computer-Science/04-Kien-truc-may-tinh/final-deliverable', name: 'Kiến trúc máy tính', cluster: 'Đại học — CNTT' },
  { slug: 'cs_dbms', grade: 'dh-2', subjectId: 'cs-dbms', relDir: 'Kho-Đại-học/Computer-Science/05-Co-so-du-lieu/final-deliverable', name: 'Cơ sở dữ liệu', cluster: 'Đại học — CNTT' },
  { slug: 'cs_os', grade: 'dh-3', subjectId: 'cs-os', relDir: 'Kho-Đại-học/Computer-Science/06-He-dieu-hanh/final-deliverable', name: 'Hệ điều hành', cluster: 'Đại học — CNTT' },
  { slug: 'cs_networks', grade: 'dh-3', subjectId: 'cs-networks', relDir: 'Kho-Đại-học/Computer-Science/07-Mang-may-tinh/final-deliverable', name: 'Mạng máy tính', cluster: 'Đại học — CNTT' },
  { slug: 'cs_se', grade: 'dh-3', subjectId: 'cs-se', relDir: 'Kho-Đại-học/Computer-Science/08-Cong-nghe-phan-mem/final-deliverable', name: 'Công nghệ phần mềm', cluster: 'Đại học — CNTT' },
  { slug: 'cs_ai_ml', grade: 'dh-4', subjectId: 'cs-ai-ml', relDir: 'Kho-Đại-học/Computer-Science/09-Tri-tue-nhan-tao-Hoc-may/final-deliverable', name: 'Trí tuệ nhân tạo & Học máy', cluster: 'Đại học — CNTT' },
  { slug: 'cs_security', grade: 'dh-4', subjectId: 'cs-security', relDir: 'Kho-Đại-học/Computer-Science/10-An-toan-thong-tin-Mat-ma/final-deliverable', name: 'An toàn thông tin & Mật mã', cluster: 'Đại học — CNTT' },

  // Đại học — Kinh tế & Quản trị (10 môn)
  { slug: 'biz_micro', grade: 'dh-1', subjectId: 'biz-micro', relDir: 'Kho-Đại-học/Business/01-Kinh-te-vi-mo-Micro/final-deliverable', name: 'Kinh tế vi mô (Micro)', cluster: 'Đại học — Kinh tế & Quản trị' },
  { slug: 'biz_macro', grade: 'dh-1', subjectId: 'biz-macro', relDir: 'Kho-Đại-học/Business/02-Kinh-te-vi-mo-Macro/final-deliverable', name: 'Kinh tế vĩ mô (Macro)', cluster: 'Đại học — Kinh tế & Quản trị' },
  { slug: 'biz_accounting', grade: 'dh-1', subjectId: 'biz-accounting', relDir: 'Kho-Đại-học/Business/03-Nguyen-ly-Ke-toan/final-deliverable', name: 'Nguyên lý Kế toán', cluster: 'Đại học — Kinh tế & Quản trị' },
  { slug: 'biz_corp_fin', grade: 'dh-2', subjectId: 'biz-corp-fin', relDir: 'Kho-Đại-học/Business/04-Tai-chinh-doanh-nghiep/final-deliverable', name: 'Tài chính doanh nghiệp', cluster: 'Đại học — Kinh tế & Quản trị' },
  { slug: 'biz_marketing', grade: 'dh-2', subjectId: 'biz-marketing', relDir: 'Kho-Đại-học/Business/05-Nguyen-ly-Marketing/final-deliverable', name: 'Nguyên lý Marketing', cluster: 'Đại học — Kinh tế & Quản trị' },
  { slug: 'biz_stats', grade: 'dh-2', subjectId: 'biz-stats', relDir: 'Kho-Đại-học/Business/06-Thong-ke-kinh-doanh/final-deliverable', name: 'Thống kê kinh doanh', cluster: 'Đại học — Kinh tế & Quản trị' },
  { slug: 'biz_mgmt_ob', grade: 'dh-3', subjectId: 'biz-mgmt-ob', relDir: 'Kho-Đại-học/Business/07-Quan-tri-hoc-Hanh-vi-to-chuc/final-deliverable', name: 'Quản trị học & Hành vi tổ chức', cluster: 'Đại học — Kinh tế & Quản trị' },
  { slug: 'biz_ops_scm', grade: 'dh-3', subjectId: 'biz-ops-scm', relDir: 'Kho-Đại-học/Business/08-Quan-tri-van-hanh-Chuoi-cung-ung/final-deliverable', name: 'Quản trị vận hành & Chuỗi cung ứng', cluster: 'Đại học — Kinh tế & Quản trị' },
  { slug: 'biz_law', grade: 'dh-3', subjectId: 'biz-law', relDir: 'Kho-Đại-học/Business/09-Luat-kinh-doanh/final-deliverable', name: 'Luật kinh doanh', cluster: 'Đại học — Kinh tế & Quản trị' },
  { slug: 'biz_strategy_ib', grade: 'dh-4', subjectId: 'biz-strategy-ib', relDir: 'Kho-Đại-học/Business/10-Quan-tri-chien-luoc-KDQT/final-deliverable', name: 'Quản trị chiến lược & KDQT', cluster: 'Đại học — Kinh tế & Quản trị' },
];

function safeReadJson(filePath, fallback = null) {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return fallback;
  }
}

/** Light OCR & LaTeX sanitizer: cleans glued tokens and stray unbalanced $ inside parens. */
function cleanOcrText(raw) {
  if (typeof raw !== 'string') return '';
  let s = raw
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .trim();
  if (!s) return '';

  // Fix common OCR pattern like "$(y^2$ -5^2)được" -> "$(y^2 - 5^2)$ được"
  s = s.replace(/\$\(([^$]{1,24})\$\s*([^$()]{1,24})\)/g, '$($1 $2)$');
  // Ensure space between closing ) and immediately following Vietnamese word
  s = s.replace(/\)(?=[A-Za-zÀ-ỹĐđ])/g, ') ');
  // Ensure space around $ delimiters when glued directly to Vietnamese letters
  s = s.replace(/([À-ỹĐđ])\$(?=[^\s$])/g, '$1 $');
  s = s.replace(/\$([À-ỹĐđ])/g, '$ $1');
  // Collapse redundant inline whitespace while preserving intentional newlines
  s = s
    .split('\n')
    .map((line) => line.replace(/[ \t]{2,}/g, ' ').trim())
    .join('\n')
    .trim();

  return s;
}

function expandExamQuestions(rawQuestions, slug, examId, splitsMap) {
  const expanded = [];
  rawQuestions.forEach((q, idx) => {
    const parentUid = `${slug}:${examId}:${q.part || 'P'}:${q.number || idx + 1}:${idx}`;
    const splitEntry = splitsMap ? splitsMap[parentUid] : null;
    if (splitEntry && Array.isArray(splitEntry.children) && splitEntry.children.length >= 2) {
      splitEntry.children.forEach((child, cIdx) => {
        const suffix = child.suffix || `s${cIdx + 1}`;
        const childUid = `${parentUid}::${suffix}`;
        const keepFig = Boolean(child.keepFigure);
        expanded.push({
          ...q,
          number: String(child.number ?? `${q.number ?? idx + 1}.${cIdx + 1}`),
          stem: child.stem || '',
          subQuestions: Array.isArray(child.subQuestions) ? child.subQuestions : [],
          points: child.points ?? null,
          difficulty: child.difficulty ?? q.difficulty ?? null,
          figureImage: keepFig ? (q.figureImage ?? null) : null,
          needsFigure: keepFig ? Boolean(q.needsFigure) : false,
          _uid: childUid,
        });
      });
    } else {
      expanded.push({ ...q, _uid: parentUid });
    }
  });
  return expanded;
}

function normalizeType(t) {
  if (t === 'mc' || t === 'ds' || t === 'p3' || t === 'essay') return t;
  return 'essay';
}

function main() {
  if (!fs.existsSync(SOURCE_ROOT)) {
    console.error(`[ingest] Source folder not found: ${SOURCE_ROOT}`);
    process.exit(1);
  }

  const subjectsOutDir = path.join(OUT_ROOT, 'subjects');
  const simOutDir = path.join(OUT_ROOT, 'similarity');
  const figuresOutDir = path.join(OUT_ROOT, 'figures');
  fs.mkdirSync(subjectsOutDir, { recursive: true });
  fs.mkdirSync(simOutDir, { recursive: true });
  fs.mkdirSync(figuresOutDir, { recursive: true });

  const subjects = [];
  const trees = {};
  const globalStats = {
    subjectCount: 0,
    questionCount: 0,
    treeNodeCount: 0,
    l3NodeCount: 0,
    bundleCount: 0,
    figureCount: 0,
  };

  for (const def of SUBJECT_DEFS) {
    const absDir = path.join(SOURCE_ROOT, def.relDir);
    const examsDir = path.join(absDir, 'exams');
    const publicDir = path.join(absDir, 'public');
    const subjectRoot = path.dirname(absDir);

    const treeData = safeReadJson(path.join(subjectRoot, 'knowledge-tree.json'), null);
    const tagsData = safeReadJson(path.join(subjectRoot, 'question-tags.json'), null);
    const simData = safeReadJson(path.join(subjectRoot, 'similarity-index.json'), null);
    const splitsData = safeReadJson(path.join(subjectRoot, 'atomic-splits.json'), null);

    const splitsMap = (splitsData && splitsData.splits) || {};
    const tagsMap = (tagsData && tagsData.tags) || {};
    const nodeMap = new Map();
    const nodeCounts = new Map();

    if (treeData && Array.isArray(treeData.nodes)) {
      for (const n of treeData.nodes) nodeMap.set(n.id, n);
    }

    const examFiles = fs.existsSync(examsDir)
      ? fs.readdirSync(examsDir).filter((f) => f.endsWith('.json')).sort()
      : [];

    const subjectQuestions = [];
    const byType = { mc: 0, ds: 0, p3: 0, essay: 0 };
    const byCognitive = {};
    const bundleSet = new Set();
    let figureCount = 0;

    for (const ef of examFiles) {
      const examId = ef.replace(/\.json$/i, '');
      const data = safeReadJson(path.join(examsDir, ef));
      if (!data || !Array.isArray(data.questions)) continue;

      const expanded = expandExamQuestions(data.questions, def.slug, examId, splitsMap);

      for (const q of expanded) {
        if (q.retired) continue;
        const qUid = q._uid;
        const qType = normalizeType(q.type);
        const qTag = tagsMap[qUid] || null;
        const primaryNode = qTag?.primaryNode || null;
        const level2Node = qTag?.level2Node || null;
        const level1Node = qTag?.level1Node || null;
        const cognitive = qTag?.cognitive || null;
        const bundleId = qTag?.bundleId || null;
        const bundleSize = qTag?.bundleSize ?? null;

        let figureUrl = null;
        if (q.figureImage) {
          const cleanRel = String(q.figureImage).replace(/\\/g, '/').replace(/^\/+/, '');
          const srcImg = path.join(publicDir, cleanRel);
          if (fs.existsSync(srcImg) && fs.statSync(srcImg).isFile()) {
            const destImg = path.join(figuresOutDir, def.slug, cleanRel);
            fs.mkdirSync(path.dirname(destImg), { recursive: true });
            if (!fs.existsSync(destImg)) {
              fs.copyFileSync(srcImg, destImg);
            }
            figureUrl = `/api/curated-bank/assets/${def.slug}/${cleanRel.split('/').map(encodeURIComponent).join('/')}`;
            figureCount += 1;
          }
        }

        const stem = cleanOcrText(q.stem || '');
        if (!stem && !figureUrl) continue;

        const context = q.context ? cleanOcrText(q.context) : null;
        const options = Array.isArray(q.options) && q.options.length > 0
          ? q.options.map((o) => cleanOcrText(String(o)))
          : null;
        const subQuestions = Array.isArray(q.subQuestions) && q.subQuestions.length > 0
          ? q.subQuestions.map((sq) => cleanOcrText(String(sq)))
          : null;

        const simList = simData?.byQuestion?.[qUid];
        const similarCount = Array.isArray(simList) ? simList.length : 0;

        const rawAns =
          typeof q.answer === 'string' && q.answer.trim()
            ? q.answer.trim()
            : typeof q.answerKey === 'string' && q.answerKey.trim()
              ? q.answerKey.trim()
              : null;
        const solution = typeof q.solution === 'string' && q.solution.trim() ? cleanOcrText(q.solution) : null;

        subjectQuestions.push({
          uid: qUid,
          subjectSlug: def.slug,
          grade: def.grade,
          subjectName: def.name,
          cluster: def.cluster,
          type: qType,
          points: typeof q.points === 'number' ? q.points : null,
          context,
          stem,
          options,
          subQuestions,
          figureUrl,
          needsFigure: Boolean(q.needsFigure),
          difficulty: typeof q.difficulty === 'number' ? q.difficulty : null,
          cognitive,
          primaryNode,
          primaryNodeName: primaryNode ? nodeMap.get(primaryNode)?.name || primaryNode : null,
          level2Node,
          level2NodeName: level2Node ? nodeMap.get(level2Node)?.name || level2Node : null,
          level1Node,
          level1NodeName: level1Node ? nodeMap.get(level1Node)?.name || level1Node : null,
          bundleId,
          bundleSize,
          similarCount,
          answer: rawAns,
          solution,
        });

        byType[qType] += 1;
        if (cognitive) byCognitive[cognitive] = (byCognitive[cognitive] || 0) + 1;
        if (bundleId) bundleSet.add(bundleId);

        if (primaryNode) nodeCounts.set(primaryNode, (nodeCounts.get(primaryNode) || 0) + 1);
        if (level2Node) nodeCounts.set(level2Node, (nodeCounts.get(level2Node) || 0) + 1);
        if (level1Node) nodeCounts.set(level1Node, (nodeCounts.get(level1Node) || 0) + 1);
        if (treeData?.treeId) nodeCounts.set(treeData.treeId, (nodeCounts.get(treeData.treeId) || 0) + 1);
      }
    }

    // Write subject questions shard
    fs.writeFileSync(
      path.join(subjectsOutDir, `${def.slug}.json`),
      JSON.stringify(subjectQuestions),
      'utf8',
    );

    // Write compact similarity index shard (keep top 12 candidates per question/bundle to stay lean & ultra-fast)
    const compactByQuestion = {};
    if (simData?.byQuestion) {
      for (const [uid, list] of Object.entries(simData.byQuestion)) {
        if (!Array.isArray(list) || !list.length) continue;
        compactByQuestion[uid] = list.slice(0, 12).map((c) => ({
          uid: c.uid,
          difficulty: c.difficulty ?? null,
          primaryNode: c.primaryNode ?? null,
          matchTier: c.matchTier ?? 'L3-exact',
          score: typeof c.score === 'number' ? Number(c.score.toFixed(4)) : 0,
        }));
      }
    }
    const compactByBundle = {};
    if (simData?.byBundle) {
      for (const [bid, list] of Object.entries(simData.byBundle)) {
        if (!Array.isArray(list) || !list.length) continue;
        compactByBundle[bid] = list.slice(0, 8).map((c) => ({
          bundleId: c.bundleId,
          primaryNode: c.primaryNode ?? null,
          matchTier: c.matchTier ?? 'L3-exact',
          score: typeof c.score === 'number' ? Number(c.score.toFixed(4)) : 0,
        }));
      }
    }
    fs.writeFileSync(
      path.join(simOutDir, `${def.slug}.json`),
      JSON.stringify({ byQuestion: compactByQuestion, byBundle: compactByBundle }),
      'utf8',
    );

    if (treeData && Array.isArray(treeData.nodes)) {
      const nodes = treeData.nodes.map((n) => ({
        id: n.id,
        parentId: n.parentId ?? null,
        level: n.level,
        path: n.path || n.name,
        name: n.name,
        isLeaf: Boolean(n.isLeaf),
        ...(n.swapMode ? { swapMode: n.swapMode } : {}),
        questionCount: nodeCounts.get(n.id) || 0,
      }));
      trees[def.slug] = {
        treeId: treeData.treeId,
        subjectSlug: def.slug,
        subject: def.name,
        grade: def.grade,
        nodes,
      };
      globalStats.treeNodeCount += nodes.length;
      globalStats.l3NodeCount += nodes.filter((n) => n.level === 3).length;
    }

    subjects.push({
      slug: def.slug,
      grade: def.grade,
      name: def.name,
      cluster: def.cluster,
      subjectId: def.subjectId,
      questionCount: subjectQuestions.length,
      figureCount,
      bundleCount: bundleSet.size,
      byType,
      byCognitive,
    });

    globalStats.subjectCount += 1;
    globalStats.questionCount += subjectQuestions.length;
    globalStats.bundleCount += bundleSet.size;
    globalStats.figureCount += figureCount;
  }

  fs.writeFileSync(
    path.join(OUT_ROOT, 'catalog.json'),
    JSON.stringify({
      generatedAt: new Date().toISOString(),
      available: true,
      stats: globalStats,
      subjects,
    }),
    'utf8',
  );
  fs.writeFileSync(path.join(OUT_ROOT, 'trees.json'), JSON.stringify(trees), 'utf8');

  console.log(
    `[ingest] Done! ${globalStats.subjectCount} subjects, ${globalStats.questionCount} questions, ${globalStats.l3NodeCount} L3 nodes, ${globalStats.bundleCount} bundles, ${globalStats.figureCount} figure images -> ${OUT_ROOT}`,
  );
}

main();
