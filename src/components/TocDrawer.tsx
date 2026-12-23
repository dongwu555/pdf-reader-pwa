import React, { useState } from 'react';
import { Check, Copy, Download, Pencil, Trash2, X } from 'lucide-react';
import { Bookmark, BookNote, TocItem } from '../types';
import { formatNotesToMarkdown, triggerMarkdownDownload } from '../engine/notesExport';

export type DrawerTab = 'toc' | 'bookmarks' | 'notes';

interface TocDrawerProps {
  bookTitle: string;
  totalPages: number;
  toc: TocItem[];
  bookmarks: Bookmark[];
  notes: BookNote[];
  currentPage: number;
  initialTab?: DrawerTab;
  onJumpPage: (page: number) => void;
  onRemoveBookmark: (id: string) => void;
  onEditNote: (note: BookNote) => void;
  onRemoveNote: (id: string) => void;
  onClose: () => void;
}

export const TocDrawer: React.FC<TocDrawerProps> = ({
  bookTitle,
  totalPages,
  toc,
  bookmarks,
  notes,
  currentPage,
  initialTab,
  onJumpPage,
  onRemoveBookmark,
  onEditNote,
  onRemoveNote,
  onClose,
}) => {
  const defaultTab: DrawerTab =
    initialTab ?? (toc.length > 0 ? 'toc' : notes.length > 0 ? 'notes' : 'bookmarks');
  const [tab, setTab] = useState<DrawerTab>(defaultTab);
  const [copied, setCopied] = useState(false);

  const sortedNotes = [...notes].sort(
    (a, b) => a.page - b.page || b.updatedAt - a.updatedAt,
  );

  const handleExportMd = () => {
    const md = formatNotesToMarkdown(bookTitle, totalPages, notes);
    triggerMarkdownDownload(bookTitle, md);
  };

  const handleCopyMd = async () => {
    const md = formatNotesToMarkdown(bookTitle, totalPages, notes);
    try {
      await navigator.clipboard.writeText(md);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = md;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <>
      <div className="overlay-backdrop" onClick={onClose} />
      <aside className="side-drawer" aria-label="目录、书签与笔记">
        <div className="drawer-header">
          <div className="segmented" role="tablist">
            <button
              type="button"
              role="tab"
              aria-pressed={tab === 'toc'}
              onClick={() => setTab('toc')}
            >
              目录
            </button>
            <button
              type="button"
              role="tab"
              aria-pressed={tab === 'bookmarks'}
              onClick={() => setTab('bookmarks')}
            >
              书签({bookmarks.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-pressed={tab === 'notes'}
              onClick={() => setTab('notes')}
            >
              笔记({notes.length})
            </button>
          </div>
          <button
            type="button"
            className="btn-icon"
            onClick={onClose}
            aria-label="关闭目录"
          >
            <X size={20} />
          </button>
        </div>

        {tab === 'notes' && notes.length > 0 && (
          <div className="drawer-export-bar">
            <button
              type="button"
              className="btn-primary"
              style={{ flex: 1, minHeight: 36, fontSize: 'var(--text-sm)' }}
              onClick={handleExportMd}
            >
              <Download size={15} />
              <span>一键导出 .md</span>
            </button>
            <button
              type="button"
              className="btn-secondary"
              style={{ minHeight: 36, fontSize: 'var(--text-sm)' }}
              onClick={handleCopyMd}
            >
              {copied ? <Check size={15} /> : <Copy size={15} />}
              <span>{copied ? '已复制' : '复制'}</span>
            </button>
          </div>
        )}

        <div className="drawer-list">
          {tab === 'toc' ? (
            toc.length === 0 ? (
              <div className="drawer-empty">此 PDF 未包含内置目录，可用底部「跳页」快速跳转。</div>
            ) : (
              toc.map((item, idx) => (
                <button
                  key={`${item.page}-${idx}`}
                  type="button"
                  className="drawer-item"
                  style={{
                    paddingLeft: `${16 + item.level * 16}px`,
                    color: item.page === currentPage ? 'var(--accent)' : undefined,
                  }}
                  onClick={() => {
                    onJumpPage(item.page);
                    onClose();
                  }}
                >
                  <span className="drawer-item-title">{item.title}</span>
                  <span className="drawer-item-page tabular">P.{item.page}</span>
                </button>
              ))
            )
          ) : tab === 'bookmarks' ? (
            bookmarks.length === 0 ? (
              <div className="drawer-empty">还没有书签，点击阅读页右上角书签图标即可收藏当前页。</div>
            ) : (
              bookmarks.map((bm) => (
                <div key={bm.id} className="drawer-item">
                  <button
                    type="button"
                    className="drawer-item-body-btn"
                    onClick={() => {
                      onJumpPage(bm.page);
                      onClose();
                    }}
                  >
                    <div className="drawer-item-title" style={{ fontWeight: 600 }}>
                      第 {bm.page} 页
                    </div>
                    {bm.snippet && (
                      <div className="drawer-item-sub">{bm.snippet}</div>
                    )}
                  </button>
                  <button
                    type="button"
                    className="btn-icon"
                    onClick={() => onRemoveBookmark(bm.id)}
                    aria-label="删除书签"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              ))
            )
          ) : sortedNotes.length === 0 ? (
            <div className="drawer-empty">
              还没有笔记，阅读时点底部「笔记」随时记录想法，支持一键导出 Markdown。
            </div>
          ) : (
            sortedNotes.map((note) => (
              <div key={note.id} className="note-card">
                <div className="note-card-head">
                  <button
                    type="button"
                    className="note-page-link tabular"
                    onClick={() => {
                      onJumpPage(note.page);
                      onClose();
                    }}
                  >
                    第 {note.page} 页
                  </button>
                  <div className="note-card-actions">
                    <button
                      type="button"
                      className="btn-icon"
                      style={{ width: 32, height: 32 }}
                      onClick={() => {
                        onClose();
                        onEditNote(note);
                      }}
                      aria-label="编辑笔记"
                    >
                      <Pencil size={15} />
                    </button>
                    <button
                      type="button"
                      className="btn-icon"
                      style={{ width: 32, height: 32 }}
                      onClick={() => onRemoveNote(note.id)}
                      aria-label="删除笔记"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>

                {note.quote && <blockquote className="note-quote">{note.quote}</blockquote>}
                {note.content && <p className="note-content">{note.content}</p>}
              </div>
            ))
          )}
        </div>
      </aside>
    </>
  );
};
