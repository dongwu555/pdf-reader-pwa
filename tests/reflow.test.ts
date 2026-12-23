import { describe, expect, it } from 'vitest';
import {
  buildReflowBlocks,
  isLikelyHeaderOrFooter,
  mergeTwoTextSegments,
  RawTextSpan,
} from '../src/engine/reflow';

describe('isLikelyHeaderOrFooter', () => {
  it('filters HTML print headers and footers in top/bottom margins', () => {
    expect(isLikelyHeaderOrFooter('https://mp.weixin.qq.com/s/abc123', 24, 842)).toBe(true);
    expect(isLikelyHeaderOrFooter('2026/12/23 19:05', 815, 842)).toBe(true);
    expect(isLikelyHeaderOrFooter('12 / 34', 30, 842)).toBe(true);
    expect(isLikelyHeaderOrFooter('第 5 页', 28, 842)).toBe(true);
  });

  it('keeps normal body lines even if they contain URLs or numbers', () => {
    expect(isLikelyHeaderOrFooter('https://example.com', 500, 842)).toBe(false);
    expect(isLikelyHeaderOrFooter('2026/12/23', 420, 842)).toBe(false);
  });
});

describe('mergeTwoTextSegments', () => {
  it('merges Chinese lines without extra space', () => {
    expect(mergeTwoTextSegments('这是一段中文跨行', '测试文本内容。')).toBe(
      '这是一段中文跨行测试文本内容。',
    );
  });

  it('de-hyphenates English words split across lines', () => {
    expect(mergeTwoTextSegments('This is an algo-', 'rithm for reflow.')).toBe(
      'This is an algorithm for reflow.',
    );
  });

  it('keeps clean spacing between Chinese and Latin words', () => {
    expect(mergeTwoTextSegments('使用手机阅读', 'PDF 文档很方便')).toBe(
      '使用手机阅读 PDF 文档很方便',
    );
  });
});

describe('buildReflowBlocks', () => {
  it('reconstructs heading, merged paragraphs, and strips HTML print headers/footers', () => {
    const spans: RawTextSpan[] = [
      // HTML print header & footer
      { str: '2026/12/23 19:10', x: 36, y: 818, width: 100, height: 9 },
      { str: 'https://example.com/article/mobile-reading', x: 36, y: 22, width: 240, height: 9 },
      { str: '1 / 5', x: 520, y: 22, width: 32, height: 9 },

      // Title
      { str: '第一章 移动阅读体验', x: 60, y: 740, width: 220, height: 22 },

      // Paragraph 1 (two wrapped lines)
      { str: '在手机上阅读传统排版的电子书，最常见的困扰就是字号过小', x: 60, y: 690, width: 460, height: 12 },
      { str: '需要不停地放大缩小并左右拖动画面。', x: 60, y: 672, width: 260, height: 12 },

      // Paragraph 2 (separated by larger vertical gap)
      { str: '通过坐标分析将文字重新流式排版后，阅读体验会大幅提升。', x: 60, y: 636, width: 420, height: 12 },

      // List item
      { str: '1. 支持自动合并跨行文本', x: 60, y: 600, width: 200, height: 12 },
    ];

    const blocks = buildReflowBlocks(spans, 595, 842, 1, {
      filterHeadersFooters: true,
    });

    expect(blocks.map((b) => b.type)).toEqual([
      'heading',
      'paragraph',
      'paragraph',
      'list',
    ]);
    expect(blocks[0].text).toBe('第一章 移动阅读体验');
    expect(blocks[1].text).toBe(
      '在手机上阅读传统排版的电子书，最常见的困扰就是字号过小需要不停地放大缩小并左右拖动画面。',
    );
    expect(blocks[2].text).toBe(
      '通过坐标分析将文字重新流式排版后，阅读体验会大幅提升。',
    );
    expect(blocks[3].text).toBe('1. 支持自动合并跨行文本');
  });

  it('returns empty array for empty or whitespace-only spans', () => {
    expect(buildReflowBlocks([], 595, 842, 1)).toEqual([]);
    expect(
      buildReflowBlocks([{ str: '   ', x: 10, y: 10, width: 10, height: 12 }], 595, 842, 1),
    ).toEqual([]);
  });
});
