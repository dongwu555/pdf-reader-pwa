import { BookNote } from '../types';

function formatDateTime(ts: number): string {
  const d = new Date(ts);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function sanitizeFileName(name: string): string {
  return name.replace(/[\\/:*?"<>|]/g, '_').trim() || '阅读笔记';
}

export function formatNotesToMarkdown(
  bookTitle: string,
  totalPages: number,
  notes: BookNote[],
  exportedAt: number = Date.now(),
): string {
  const sorted = [...notes].sort(
    (a, b) => a.page - b.page || a.createdAt - b.createdAt,
  );

  const lines: string[] = [
    `# ${bookTitle} -- 阅读笔记`,
    '',
    `- 导出时间：${formatDateTime(exportedAt)}`,
    `- 总页数：${totalPages} 页`,
    `- 笔记总数：${sorted.length} 条`,
    '',
  ];

  if (sorted.length === 0) {
    lines.push('暂无笔记。');
    return lines.join('\n');
  }

  let lastPage = -1;
  for (const note of sorted) {
    if (note.page !== lastPage) {
      lines.push(`## 第 ${note.page} 页`, '');
      lastPage = note.page;
    }

    const quote = note.quote.trim();
    const content = note.content.trim();

    if (quote) {
      const quotedLines = quote
        .split(/\r?\n/)
        .map((line) => `> ${line.trim()}`)
        .join('\n');
      lines.push(quotedLines, '');
    }

    if (content) {
      lines.push(content, '');
    }

    lines.push(`*记录于 ${formatDateTime(note.updatedAt || note.createdAt)}*`, '');
  }

  return lines.join('\n').trimEnd() + '\n';
}

export function triggerMarkdownDownload(bookTitle: string, markdown: string): void {
  const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${sanitizeFileName(bookTitle)}-阅读笔记.md`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
