// import-roots.mjs — استيراد جذور لسان العرب إلى data/roots.json
//
// المصدر: ملفات مشروع lisan345 (git85hub/lisan345) في data/raw/:
//   lisan3.csv → جذور ثلاثية، lisan4.csv → رباعية، lisan5.csv → خماسية
// الجذر في العمود LAB_ar (حروف متصلة مثل «كتب»)، ويُخزَّن في roots.json
// بنفس الصيغة المتصلة، وتُشتقّ letters منه حرفًا حرفًا.
//
// قواعد صارمة:
// - لا توليد لأي محتوى: الجذر الجديد يُضاف بالحقول root و letters و kind
//   و tier:"basic" و verifiedBy:"" فقط — وكل ما عداه يبقى غائبًا/فارغًا
//   حتى يُوثَّق من المعاجم يدويًا.
// - الجذور الموجودة أصلًا في roots.json لا تُلمس محتوياتها؛ يُضاف لها
//   فقط tier:"verified" إن لم يكن عندها tier.
// - آمن عند إعادة التشغيل: لا يضاعف جذرًا موجودًا ولا يعدّل ما أُضيف قبلًا.
//
// التشغيل: node scripts/import-roots.mjs

import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const projectRoot = join(__dirname, '..');
const dataPath = join(projectRoot, 'data', 'roots.json');

const SOURCES = [
  { file: 'lisan3.csv', kind: 'ثلاثي' },
  { file: 'lisan4.csv', kind: 'رباعي' },
  { file: 'lisan5.csv', kind: 'خماسي' },
];

// — قراءة CSV بسيطة: أول عمود مطلوب هو LAB_ar، ولا توجد حقول مقتبسة
//   معقّدة في هذه الملفات، لكننا نتعامل مع الاقتباس الأساسي احتياطًا —
function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;
  const src = text.replace(/^﻿/, '');
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (inQuotes) {
      if (ch === '"') {
        if (src[i + 1] === '"') { field += '"'; i++; }
        else inQuotes = false;
      } else field += ch;
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field); field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++;
      row.push(field); field = '';
      rows.push(row); row = [];
    } else field += ch;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  return rows;
}

// — جمع الجذور من الملفات الثلاثة مع إزالة التكرار —
const imported = new Map(); // root → kind
for (const { file, kind } of SOURCES) {
  const path = join(projectRoot, 'data', 'raw', file);
  let text;
  try {
    text = readFileSync(path, 'utf8');
  } catch (e) {
    console.error(`✗ تعذّر قراءة ${path}: ${e.message}`);
    process.exit(1);
  }
  const rows = parseCsv(text);
  const header = rows[0] || [];
  const labIdx = header.indexOf('LAB_ar');
  if (labIdx === -1) {
    console.error(`✗ الملف ${file} لا يحتوي على عمود LAB_ar`);
    process.exit(1);
  }
  let fileCount = 0;
  for (let i = 1; i < rows.length; i++) {
    const lab = (rows[i][labIdx] || '').trim();
    if (!lab) continue;
    fileCount++;
    if (!imported.has(lab)) imported.set(lab, kind);
  }
  console.log(`${file}: ${fileCount} صفًا (${kind})`);
}
console.log(`جذور فريدة في الملفات الثلاثة: ${imported.size}`);

// — دمجها في roots.json —
let roots;
try {
  roots = JSON.parse(readFileSync(dataPath, 'utf8'));
} catch (e) {
  console.error(`✗ تعذّر قراءة/تحليل ${dataPath}: ${e.message}`);
  process.exit(1);
}
if (!Array.isArray(roots)) {
  console.error('✗ data/roots.json يجب أن يكون مصفوفة');
  process.exit(1);
}

const existing = new Set();
let markedVerified = 0;
for (const entry of roots) {
  if (!entry || typeof entry.root !== 'string') continue;
  existing.add(entry.root);
  if (!entry.tier) {
    entry.tier = 'verified'; // الجذور الموجودة أصلًا موثّقة المحتوى
    markedVerified++;
  }
}

let added = 0;
for (const [root, kind] of imported) {
  if (existing.has(root)) continue;
  roots.push({
    root,
    letters: Array.from(root),
    kind,
    tier: 'basic',
    verifiedBy: '',
  });
  existing.add(root);
  added++;
}

writeFileSync(dataPath, JSON.stringify(roots));
console.log(`أُضيف ${added} جذرًا أساسيًا جديدًا، ووُسم ${markedVerified} جذرًا موجودًا بـ tier:"verified"`);
console.log(`المجموع الآن في data/roots.json: ${roots.length} جذرًا`);
