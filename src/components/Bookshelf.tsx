import React, { useRef, useState } from 'react';
import { BookOpen, Plus, Trash2, Sun, Moon, BookMarked, X } from 'lucide-react';
import { BookMeta, ThemeMode } from '../types';

interface BookshelfProps {
  books: BookMeta[];
  theme: ThemeMode;
  importing: boolean;
  error: string | null;
  canInstall: boolean;
  onImportFiles: (files: FileList) => void;
  onOpenBook: (book: BookMeta) => void;
  onDeleteBook: (id: string) => void;
  onCycleTheme: () => void;
  onTriggerInstall: () => void;
  onDismissInstall: () => void;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const Bookshelf: React.FC<BookshelfProps> = ({
  books,
  theme,
  importing,
  error,
  canInstall,
  onImportFiles,
  onOpenBook,
  onDeleteBook,
  onCycleTheme,
  onTriggerInstall,
  onDismissInstall,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      onImportFiles(e.target.files);
      e.target.value = '';
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      onImportFiles(e.dataTransfer.files);
    }
  };

  const handleDeleteClick = (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    if (confirmDeleteId === id) {
      onDeleteBook(id);
      setConfirmDeleteId(null);
    } else {
      setConfirmDeleteId(id);
    }
  };

  return (
    <div
      className="shelf-shell"
      onDragOver={(e) => e.preventDefault()}
      onDrop={handleDrop}
    >
      <header className="shelf-header">
        <div className="shelf-brand">
          <h1 className="shelf-title">简阅</h1>
          {books.length > 0 && (
            <span className="shelf-count tabular">{books.length} 本</span>
          )}
        </div>

        <div className="shelf-actions">
          <button
            type="button"
            className="btn-icon"
            onClick={onCycleTheme}
            aria-label="切换主题"
            title="切换日间 / 护眼 / 夜间主题"
          >
            {theme === 'dark' ? (
              <Moon size={20} />
            ) : theme === 'sepia' ? (
              <BookMarked size={20} />
            ) : (
              <Sun size={20} />
            )}
          </button>

          <button
            type="button"
            className="btn-primary"
            disabled={importing}
            onClick={() => fileInputRef.current?.click()}
          >
            <Plus size={18} />
            <span>{importing ? '导入中...' : '导入 PDF'}</span>
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept="application/pdf,.pdf"
            multiple
            hidden
            onChange={handleFileChange}
          />
        </div>
      </header>

      <main className="shelf-main">
        {canInstall && (
          <div className="install-banner">
            <span className="install-banner-text">
              安装到手机桌面，断网也能像原生 App 一样看书
            </span>
            <button
              type="button"
              className="install-banner-btn"
              onClick={onTriggerInstall}
            >
              安装应用
            </button>
            <button
              type="button"
              className="btn-icon"
              style={{ width: 32, height: 32, flexShrink: 0 }}
              onClick={onDismissInstall}
              aria-label="关闭安装提示"
            >
              <X size={16} />
            </button>
          </div>
        )}

        {error && <div className="error-banner">{error}</div>}

        {books.length === 0 ? (
          <section className="shelf-empty">
            <div className="shelf-empty-icon">
              <BookOpen size={28} />
            </div>
            <h2>书架还是空的</h2>
            <p>
              导入手机里的文字版 PDF 或 HTML 导出的 PDF，自动重排成适合竖屏阅读的电子书，所有文件仅存于本机离线保存。
            </p>
            <button
              type="button"
              className="btn-primary"
              disabled={importing}
              onClick={() => fileInputRef.current?.click()}
            >
              <Plus size={18} />
              <span>{importing ? '正在解析...' : '选择 PDF 文件'}</span>
            </button>
          </section>
        ) : (
          <section className="book-grid" aria-label="本地书架">
            {books.map((book) => {
              const progress = Math.min(
                100,
                Math.max(1, Math.round((book.currentPage / Math.max(1, book.totalPages)) * 100)),
              );
              const isConfirming = confirmDeleteId === book.id;

              return (
                <div
                  key={book.id}
                  role="button"
                  tabIndex={0}
                  className="book-card"
                  onClick={() => {
                    setConfirmDeleteId(null);
                    onOpenBook(book);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onOpenBook(book);
                    }
                  }}
                >
                  <button
                    type="button"
                    className="book-delete-btn"
                    onClick={(e) => handleDeleteClick(e, book.id)}
                    aria-label={isConfirming ? '再次点击确认删除' : '删除此书'}
                    title={isConfirming ? '再次点击确认删除' : '删除此书'}
                    style={
                      isConfirming
                        ? { width: 'auto', padding: '0 10px', backgroundColor: '#b91c1c', fontSize: '12px' }
                        : undefined
                    }
                  >
                    {isConfirming ? '确认删除' : <Trash2 size={15} />}
                  </button>

                  <div className="book-cover">
                    {book.coverDataUrl ? (
                      <img src={book.coverDataUrl} alt={book.title} loading="lazy" />
                    ) : (
                      <div className="book-cover-fallback">{book.title}</div>
                    )}
                  </div>

                  <div className="book-info">
                    <h2 className="book-title">{book.title}</h2>
                    <div className="book-progress-track">
                      <div
                        className="book-progress-fill"
                        style={{ width: `${progress}%` }}
                      />
                    </div>
                    <div className="book-meta-row tabular">
                      <span>
                        {book.currentPage} / {book.totalPages} 页
                      </span>
                      <span>{formatFileSize(book.fileSize)}</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </section>
        )}
      </main>
    </div>
  );
};
