import { describe, expect, it } from 'vitest';
import { formatNotesToMarkdown, sanitizeFileName } from '../src/engine/notesExport';
import { BookNote } from '../src/types';

describe('notesExport', () => {
  it('formats notes sorted by page with quotes and thoughts in Markdown', () => {
    const notes: BookNote[] = [
      {
        id: 'n2',
        page: 12,
        quote: '未来一万天是 AI 全面融入日常的周期。',
        content: '可以结合公众号选题拆解。',
        createdAt: 1700000100000,
        updatedAt: 1700000100000,
      },
      {
        id: 'n1',
        page: 3,
        quote: '',
        content: '开篇提出的核心判断很清晰。',
        createdAt: 1700000000000,
        updatedAt: 1700000000000,
      },
    ];

    const md = formatNotesToMarkdown('2049：未来10000天的可能', 132, notes, 1700000200000);
    expect(md).toContain('# 2049：未来10000天的可能 -- 阅读笔记');
    expect(md).toContain('- 笔记总数：2 条');
    expect(md.indexOf('## 第 3 页')).toBeLessThan(md.indexOf('## 第 12 页'));
    expect(md).toContain('> 未来一万天是 AI 全面融入日常的周期。');
    expect(md).toContain('可以结合公众号选题拆解。');
  });

  it('sanitizes invalid filename characters', () => {
    expect(sanitizeFileName('2049: 未来/10000天?')).toBe('2049_ 未来_10000天_');
  });
});
