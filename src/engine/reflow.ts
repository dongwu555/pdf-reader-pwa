import { ReflowBlock } from '../types';

export interface RawTextSpan {
  str: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ReflowOptions {
  filterHeadersFooters?: boolean;
}

interface VisualLine {
  y: number;
  left: number;
  right: number;
  height: number;
  text: string;
}

const CJK_CHAR_RE = /[\u3400-\u9FFF\uF900-\uFAFF\u3000-\u303F\uFF00-\uFFEF]/;
const LATIN_WORD_RE = /[A-Za-z0-9]/;
const TERMINAL_PUNCT_RE = /[。！？.!?…」』”"：:]\s*$/;
const LIST_ITEM_RE = /^([•·▪▫◦●○◆◇■□\-—*]\s+|\d+[.)、]\s*|\(\d+\)\s*|[（(][一二三四五六七八九十]+[)）]\s*|[①②③④⑤⑥⑦⑧⑨⑩]\s*)/;
const CHAPTER_HEADING_RE = /^(第[一二三四五六七八九十百千万零两0-9]+[章节回篇部分卷讲课]|Chapter\s+\d+|CHAPTER\s+\d+|Part\s+\d+|附录\s*[A-Z0-9一二三四五六七八九十]*)/;
const HEADER_FOOTER_URL_RE = /(https?:\/\/|file:\/\/\/|www\.|mp\.weixin\.qq\.com)/i;
const HEADER_FOOTER_PAGE_RE = /^([-—·\s]*\d+\s*(\/\s*\d+)?[-—·\s]*|第\s*\d+\s*页(\s*[/／共]\s*\d+\s*页?)?|Page\s+\d+(\s+of\s+\d+)?)$/i;
const HEADER_FOOTER_DATE_RE = /^\d{4}[/-]\d{1,2}[/-]\d{1,2}(\s+\d{1,2}:\d{2}(:\d{2})?)?$|^\d{1,2}\/\d{1,2}\/\d{2,4},?\s+\d{1,2}:\d{2}(\s*[AP]M)?$/i;

function isCjk(ch: string): boolean {
  return ch.length > 0 && CJK_CHAR_RE.test(ch);
}

function isLatin(ch: string): boolean {
  return ch.length > 0 && LATIN_WORD_RE.test(ch);
}

export function isLikelyHeaderOrFooter(
  text: string,
  y: number,
  pageHeight: number,
): boolean {
  const trimmed = text.trim();
  if (!trimmed) return true;
  if (pageHeight <= 0) return false;

  const isTopZone = y > pageHeight * 0.92;
  const isBottomZone = y < pageHeight * 0.08;
  if (!isTopZone && !isBottomZone) return false;

  if (HEADER_FOOTER_PAGE_RE.test(trimmed)) return true;
  if (HEADER_FOOTER_URL_RE.test(trimmed)) return true;
  if (HEADER_FOOTER_DATE_RE.test(trimmed)) return true;

  // Short chrome/print metadata in extreme top/bottom 5% margin
  const isExtremeMargin = y > pageHeight * 0.95 || y < pageHeight * 0.05;
  if (isExtremeMargin && trimmed.length <= 45) return true;

  return false;
}

function joinLineSpans(spans: RawTextSpan[]): string {
  if (spans.length === 0) return '';
  let result = '';
  let prevRight = spans[0].x;
  let prevHeight = spans[0].height || 12;

  for (let i = 0; i < spans.length; i++) {
    const span = spans[i];
    const part = span.str;
    if (!part) continue;

    if (i === 0) {
      result = part;
      prevRight = span.x + span.width;
      prevHeight = span.height || 12;
      continue;
    }

    const gap = span.x - prevRight;
    const refSize = Math.max(prevHeight, span.height || 12, 8);
    const lastChar = result.trimEnd().slice(-1);
    const nextChar = part.trimStart().slice(0, 1);

    const alreadyHasSpace = /\s$/.test(result) || /^\s/.test(part);
    if (!alreadyHasSpace) {
      if (isCjk(lastChar) && isCjk(nextChar)) {
        if (gap > refSize * 0.75) {
          result += ' ';
        }
      } else if (gap > refSize * 0.16) {
        result += ' ';
      } else if (isLatin(lastChar) && isLatin(nextChar) && gap > refSize * 0.12) {
        result += ' ';
      }
    }

    result += part;
    prevRight = Math.max(prevRight, span.x + span.width);
    prevHeight = span.height || prevHeight;
  }

  return result.replace(/\s+/g, ' ').trim();
}

export function mergeTwoTextSegments(prev: string, next: string): string {
  const a = prev.trimEnd();
  const b = next.trimStart();
  if (!a) return b;
  if (!b) return a;

  // Handle English line-break hyphenation like "algo-" + "rithm"
  if (/[A-Za-z]-$/.test(a) && /^[a-z]/.test(b)) {
    return a.slice(0, -1) + b;
  }

  const lastChar = a.slice(-1);
  const firstChar = b.slice(0, 1);

  if (isCjk(lastChar) && isCjk(firstChar)) {
    return a + b;
  }

  if (isCjk(lastChar) || isCjk(firstChar)) {
    // Keep clean Chinese/English boundary spacing
    if (/[（(「『【“"‘'—]/.test(lastChar) || /[）)」』】”"’'，。！？、；：]/.test(firstChar)) {
      return a + b;
    }
    return `${a} ${b}`;
  }

  return `${a} ${b}`;
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[mid - 1] + sorted[mid]) / 2
    : sorted[mid];
}

export function buildReflowBlocks(
  spans: RawTextSpan[],
  pageWidth: number,
  pageHeight: number,
  pageNumber: number,
  options: ReflowOptions = {},
): ReflowBlock[] {
  const filterHeadersFooters = options.filterHeadersFooters ?? true;
  const validSpans = spans.filter((s) => s.str.trim().length > 0 && s.height > 0);
  if (validSpans.length === 0) return [];

  // 1. Cluster spans into visual lines by Y position (PDF origin is bottom-left)
  const sortedByY = [...validSpans].sort((a, b) => b.y - a.y || a.x - b.x);
  const lineGroups: RawTextSpan[][] = [];

  for (const span of sortedByY) {
    let placed = false;
    for (let i = lineGroups.length - 1; i >= Math.max(0, lineGroups.length - 4); i--) {
      const group = lineGroups[i];
      const refY = group[0].y;
      const refH = Math.max(group[0].height, span.height, 8);
      if (Math.abs(span.y - refY) <= refH * 0.48) {
        group.push(span);
        placed = true;
        break;
      }
    }
    if (!placed) {
      lineGroups.push([span]);
    }
  }

  const lines: VisualLine[] = [];
  for (const group of lineGroups) {
    group.sort((a, b) => a.x - b.x);
    const text = joinLineSpans(group);
    if (!text) continue;
    const y = median(group.map((g) => g.y));
    const height = median(group.map((g) => g.height));
    const left = Math.min(...group.map((g) => g.x));
    const right = Math.max(...group.map((g) => g.x + g.width));

    if (filterHeadersFooters && isLikelyHeaderOrFooter(text, y, pageHeight)) {
      continue;
    }

    lines.push({ y, left, right, height, text });
  }

  if (lines.length === 0) return [];

  lines.sort((a, b) => b.y - a.y);

  // 2. Estimate body typography metrics
  const bodyFontSize = median(
    lines.flatMap((line) => {
      const weight = Math.max(1, Math.min(8, Math.round(line.text.length / 8)));
      return Array(weight).fill(line.height) as number[];
    }),
  );

  const lineGaps: number[] = [];
  for (let i = 1; i < lines.length; i++) {
    const gap = lines[i - 1].y - lines[i].y;
    if (gap > bodyFontSize * 0.6 && gap < bodyFontSize * 3.2) {
      lineGaps.push(gap);
    }
  }
  const typicalLineStep = lineGaps.length > 0 ? median(lineGaps) : bodyFontSize * 1.45;

  const bodyLines = lines.filter(
    (l) => l.height <= bodyFontSize * 1.15 && l.text.length >= 6,
  );
  const minLeft =
    bodyLines.length > 0
      ? Math.min(...bodyLines.map((l) => l.left))
      : Math.min(...lines.map((l) => l.left));
  const maxRight =
    bodyLines.length > 0
      ? Math.max(...bodyLines.map((l) => l.right))
      : Math.max(...lines.map((l) => l.right));
  const contentWidth = Math.max(maxRight - minLeft, pageWidth * 0.5);

  // 3. Merge lines into semantic blocks
  const blocks: ReflowBlock[] = [];
  let blockIdx = 0;

  const pushBlock = (type: ReflowBlock['type'], text: string) => {
    blocks.push({
      id: `p${pageNumber}-b${blockIdx++}`,
      type,
      text,
      page: pageNumber,
    });
  };

  let prevLine: VisualLine | null = null;

  for (const line of lines) {
    const isLargeHeading =
      line.height >= bodyFontSize * 1.28 && line.text.length <= 75;
    const isSubHeading =
      (line.height >= bodyFontSize * 1.12 &&
        line.text.length <= 60 &&
        !/[，,、；;]$/.test(line.text)) ||
      (CHAPTER_HEADING_RE.test(line.text) && line.text.length <= 50);
    const isList = LIST_ITEM_RE.test(line.text);

    if (isLargeHeading) {
      const prevBlock = blocks[blocks.length - 1];
      if (
        prevBlock &&
        prevBlock.type === 'heading' &&
        prevLine &&
        prevLine.y - line.y <= line.height * 1.65 &&
        Math.abs(prevLine.height - line.height) <= line.height * 0.15
      ) {
        prevBlock.text = mergeTwoTextSegments(prevBlock.text, line.text);
      } else {
        pushBlock('heading', line.text);
      }
      prevLine = line;
      continue;
    }

    if (isSubHeading) {
      pushBlock('subheading', line.text);
      prevLine = line;
      continue;
    }

    if (isList) {
      pushBlock('list', line.text);
      prevLine = line;
      continue;
    }

    const prevBlock = blocks[blocks.length - 1];
    if (!prevBlock || !prevLine || prevBlock.type === 'heading' || prevBlock.type === 'subheading') {
      pushBlock('paragraph', line.text);
      prevLine = line;
      continue;
    }

    const verticalGap = prevLine.y - line.y;
    const hasParagraphGap = verticalGap > typicalLineStep * 1.42;
    const hasFirstLineIndent = line.left - minLeft > bodyFontSize * 1.35;
    const prevEndedShort =
      maxRight - prevLine.right > Math.max(bodyFontSize * 3.2, contentWidth * 0.14) &&
      TERMINAL_PUNCT_RE.test(prevLine.text);

    if (hasParagraphGap || hasFirstLineIndent || prevEndedShort) {
      pushBlock('paragraph', line.text);
    } else {
      prevBlock.text = mergeTwoTextSegments(prevBlock.text, line.text);
    }

    prevLine = line;
  }

  return blocks;
}
