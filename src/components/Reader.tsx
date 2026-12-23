import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist/legacy/build/pdf.mjs';
import {
  ArrowLeft,
  Bookmark as BookmarkIcon,
  ChevronLeft,
  ChevronRight,
  Hash,
  List,
  NotebookPen,
  Quote,
  SlidersHorizontal,
} from 'lucide-react';
import { BookMeta, Bookmark, BookNote, ReaderSettings, ReflowBlock, TocItem } from '../types';
import {
  extractOutline,
  extractPageReflow,
  loadPdfDocument,
  renderPageToCanvas,
} from '../engine/pdfService';
import { SettingsSheet } from './SettingsSheet';
import { DrawerTab, TocDrawer } from './TocDrawer';
import { JumpPageModal } from './JumpPageModal';
import { NoteEditorSheet } from './NoteEditorSheet';

interface ReaderProps {
  book: BookMeta;
  pdfData: ArrayBuffer;
  settings: ReaderSettings;
  onUpdateSettings: (patch: Partial<ReaderSettings>) => void;
  onSaveProgress: (page: number, scrollRatio: number) => void;
  onUpdateBookmarks: (bookmarks: Bookmark[]) => void;
  onUpdateNotes: (notes: BookNote[]) => void;
  onBack: () => void;
}

export const Reader: React.FC<ReaderProps> = ({
  book,
  pdfData,
  settings,
  onUpdateSettings,
  onSaveProgress,
  onUpdateBookmarks,
  onUpdateNotes,
  onBack,
}) => {
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [totalPages, setTotalPages] = useState(book.totalPages);
  const [currentPage, setCurrentPage] = useState(
    Math.min(Math.max(1, book.currentPage), Math.max(1, book.totalPages)),
  );
  const [toc, setToc] = useState<TocItem[]>([]);
  const [blocks, setBlocks] = useState<ReflowBlock[]>([]);
  const [autoOriginalPage, setAutoOriginalPage] = useState(false);
  const [loadingDoc, setLoadingDoc] = useState(true);
  const [loadingPage, setLoadingPage] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [hudVisible, setHudVisible] = useState(true);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [tocOpen, setTocOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<DrawerTab | undefined>(undefined);
  const [jumpOpen, setJumpOpen] = useState(false);
  const [noteEditorOpen, setNoteEditorOpen] = useState(false);
  const [editingNote, setEditingNote] = useState<BookNote | null>(null);
  const [selectedQuote, setSelectedQuote] = useState('');
  const [liveSelection, setLiveSelection] = useState('');
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [zoomScale, setZoomScale] = useState(1);

  const notes = book.notes ?? [];
  const currentPageNotesCount = notes.filter((n) => n.page === currentPage).length;

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const articleRef = useRef<HTMLElement>(null);
  const reflowCacheRef = useRef<Map<string, ReflowBlock[]>>(new Map());
  const toastTimerRef = useRef<number | null>(null);
  const liveSelectionRef = useRef('');

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMsg(null);
    }, 1800);
  }, []);

  // Track text selection inside reflow article so Android's native menu doesn't block note-taking
  useEffect(() => {
    let clearTimer: number | null = null;

    const scheduleClear = () => {
      if (clearTimer) window.clearTimeout(clearTimer);
      clearTimer = window.setTimeout(() => {
        liveSelectionRef.current = '';
        setLiveSelection('');
      }, 450);
    };

    const onSelectionChange = () => {
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed) {
        scheduleClear();
        return;
      }
      const text = sel.toString().trim();
      if (!text) {
        scheduleClear();
        return;
      }
      const anchor = sel.anchorNode;
      if (articleRef.current && anchor && articleRef.current.contains(anchor)) {
        if (clearTimer) {
          window.clearTimeout(clearTimer);
          clearTimer = null;
        }
        liveSelectionRef.current = text;
        setLiveSelection(text);
      } else {
        scheduleClear();
      }
    };

    document.addEventListener('selectionchange', onSelectionChange);
    return () => {
      if (clearTimer) window.clearTimeout(clearTimer);
      document.removeEventListener('selectionchange', onSelectionChange);
    };
  }, []);

  // Load PDF document once
  useEffect(() => {
    let active = true;
    let loadedDoc: PDFDocumentProxy | null = null;
    setLoadingDoc(true);
    setError(null);
    reflowCacheRef.current.clear();

    loadPdfDocument(pdfData)
      .then(async (pdfDoc) => {
        if (!active) {
          await pdfDoc.destroy();
          return;
        }
        loadedDoc = pdfDoc;
        setDoc(pdfDoc);
        setTotalPages(pdfDoc.numPages);
        const outline = await extractOutline(pdfDoc);
        if (active) {
          setToc(outline);
          setLoadingDoc(false);
        }
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : 'PDF 文档打开失败');
          setLoadingDoc(false);
        }
      });

    return () => {
      active = false;
      if (loadedDoc) {
        loadedDoc.destroy().catch(() => {});
      }
    };
  }, [pdfData]);

  // Extract reflow blocks when in smart reflow mode
  useEffect(() => {
    if (!doc || settings.readingMode !== 'reflow') {
      setAutoOriginalPage(false);
      return;
    }
    let cancelled = false;

    const run = async () => {
      setLoadingPage(true);
      setAutoOriginalPage(false);
      try {
        const cacheKey = `${currentPage}:${settings.filterHeadersFooters ? 1 : 0}`;
        let pageBlocks = reflowCacheRef.current.get(cacheKey);
        if (!pageBlocks) {
          pageBlocks = await extractPageReflow(doc, currentPage, {
            filterHeadersFooters: settings.filterHeadersFooters,
          });
          reflowCacheRef.current.set(cacheKey, pageBlocks);
        }
        if (!cancelled) {
          setBlocks(pageBlocks);
          if (pageBlocks.length === 0) {
            setZoomScale(1);
            setAutoOriginalPage(true);
          }
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : '当前页解析失败');
        }
      } finally {
        if (!cancelled) {
          setLoadingPage(false);
        }
      }
    };

    run();
    return () => {
      cancelled = true;
    };
  }, [doc, currentPage, settings.readingMode, settings.filterHeadersFooters]);

  const showOriginalCanvas =
    settings.readingMode === 'original' ||
    (settings.readingMode === 'reflow' && autoOriginalPage);

  // Render original auto-crop canvas for explicit original mode or image-only pages in smart mode
  useEffect(() => {
    if (!doc || !showOriginalCanvas || !canvasRef.current) return;
    let cancelled = false;

    const run = async () => {
      setLoadingPage(true);
      try {
        const containerW = Math.min(
          (viewportRef.current?.clientWidth || window.innerWidth) - 16,
          740,
        );
        await renderPageToCanvas(
          doc,
          currentPage,
          canvasRef.current!,
          Math.round(containerW * zoomScale),
          settings.autoCrop,
        );
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : '当前页渲染失败');
        }
      } finally {
        if (!cancelled) {
          setLoadingPage(false);
        }
      }
    };

    run();
    return () => {
      cancelled = true;
    };
  }, [doc, currentPage, showOriginalCanvas, settings.autoCrop, zoomScale]);

  // Save page progress
  useEffect(() => {
    onSaveProgress(currentPage, 0);
  }, [currentPage, onSaveProgress]);

  const goToPage = useCallback(
    (target: number) => {
      const clamped = Math.min(Math.max(1, target), Math.max(1, totalPages));
      setCurrentPage(clamped);
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    },
    [totalPages],
  );

  // Keyboard navigation for desktop testing / external keyboards
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (settingsOpen || tocOpen || jumpOpen || noteEditorOpen) return;
      if (e.key === 'ArrowRight') goToPage(currentPage + 1);
      if (e.key === 'ArrowLeft') goToPage(currentPage - 1);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [currentPage, goToPage, settingsOpen, tocOpen, jumpOpen, noteEditorOpen]);

  const openNewNote = (explicitQuote?: string) => {
    const sel =
      explicitQuote ??
      (liveSelectionRef.current ||
        liveSelection ||
        window.getSelection()?.toString().trim() ||
        '');
    setSelectedQuote(sel);
    setEditingNote(null);
    setNoteEditorOpen(true);
    window.getSelection()?.removeAllRanges();
    liveSelectionRef.current = '';
    setLiveSelection('');
  };

  const handleQuickSaveQuote = (explicitQuote?: string) => {
    const quote = (
      explicitQuote ??
      (liveSelectionRef.current ||
        liveSelection ||
        window.getSelection()?.toString().trim() ||
        '')
    ).trim();
    if (!quote) return;
    const now = Date.now();
    const created: BookNote = {
      id: `note-${now}-${Math.random().toString(36).slice(2, 6)}`,
      page: currentPage,
      quote,
      content: '',
      createdAt: now,
      updatedAt: now,
    };
    onUpdateNotes([created, ...notes]);
    window.getSelection()?.removeAllRanges();
    liveSelectionRef.current = '';
    setLiveSelection('');
    showToast('已收藏摘录到笔记');
  };

  const handleSaveNote = (quote: string, content: string, editingId?: string) => {
    const now = Date.now();
    if (editingId) {
      const updated = notes.map((n) =>
        n.id === editingId ? { ...n, quote, content, updatedAt: now } : n,
      );
      onUpdateNotes(updated);
    } else {
      const created: BookNote = {
        id: `note-${now}-${Math.random().toString(36).slice(2, 6)}`,
        page: currentPage,
        quote,
        content,
        createdAt: now,
        updatedAt: now,
      };
      onUpdateNotes([created, ...notes]);
    }
  };

  const isBookmarked = book.bookmarks.some((b) => b.page === currentPage);

  const toggleBookmark = () => {
    if (isBookmarked) {
      onUpdateBookmarks(book.bookmarks.filter((b) => b.page !== currentPage));
    } else {
      const snippet = blocks.find((b) => b.text.length > 0)?.text.slice(0, 42) ?? '';
      const next: Bookmark = {
        id: `bm-${Date.now()}`,
        page: currentPage,
        title: `第 ${currentPage} 页`,
        snippet,
        createdAt: Date.now(),
      };
      onUpdateBookmarks([next, ...book.bookmarks]);
    }
  };

  const handleSurfaceClick = (e: React.MouseEvent) => {
    const target = e.target as HTMLElement;
    if (target.closest('button') || target.closest('input') || target.closest('a')) {
      return;
    }
    const selection = window.getSelection();
    if (selection && selection.toString().trim().length > 0) {
      return;
    }
    setHudVisible((v) => !v);
  };

  const progressPct = Math.round((currentPage / Math.max(1, totalPages)) * 100);

  return (
    <div className="reader-shell">
      <header className={`reader-topbar ${hudVisible ? '' : 'hidden'}`}>
        <button
          type="button"
          className="btn-icon"
          onClick={onBack}
          aria-label="返回书架"
        >
          <ArrowLeft size={20} />
        </button>

        <div className="reader-book-title" title={book.title}>
          {book.title}
        </div>

        <div className="segmented" role="group" aria-label="阅读模式">
          <button
            type="button"
            aria-pressed={settings.readingMode === 'reflow'}
            onClick={() => onUpdateSettings({ readingMode: 'reflow' })}
          >
            智能
          </button>
          <button
            type="button"
            aria-pressed={settings.readingMode === 'original'}
            onClick={() => {
              setZoomScale(1);
              onUpdateSettings({ readingMode: 'original' });
            }}
          >
            原版
          </button>
        </div>

        <button
          type="button"
          className={`btn-icon ${isBookmarked ? 'active' : ''}`}
          onClick={toggleBookmark}
          aria-label={isBookmarked ? '取消书签' : '添加书签'}
        >
          <BookmarkIcon size={19} fill={isBookmarked ? 'currentColor' : 'none'} />
        </button>
      </header>

      <main
        ref={viewportRef}
        className="reader-viewport"
        onClick={handleSurfaceClick}
      >
        <div className="reader-status-strip tabular">
          <span>
            {settings.readingMode === 'reflow'
              ? autoOriginalPage
                ? '智能排版 · 原图页'
                : '智能排版'
              : settings.autoCrop
                ? '原版 · 自动切边'
                : '原版'}
          </span>
          <div className="status-right-group">
            {currentPageNotesCount > 0 && (
              <button
                type="button"
                className="status-link-btn"
                onClick={() => {
                  setDrawerTab('notes');
                  setTocOpen(true);
                }}
              >
                本页 {currentPageNotesCount} 条笔记
              </button>
            )}
            <button
              type="button"
              className="status-link-btn"
              onClick={() => setJumpOpen(true)}
            >
              第 {currentPage} / {totalPages} 页 · {progressPct}%
            </button>
          </div>
        </div>

        {loadingDoc ? (
          <div className="loading-state">正在加载文档...</div>
        ) : error ? (
          <div className="error-banner" style={{ margin: '20px' }}>
            {error}
          </div>
        ) : !showOriginalCanvas ? (
          <>
            {loadingPage && blocks.length === 0 ? (
              <div className="loading-state">正在智能排版本页...</div>
            ) : (
              <article
                ref={articleRef}
                className={`reflow-article ${
                  settings.fontFamily === 'serif' ? 'font-serif' : 'font-sans'
                }`}
                style={{
                  fontSize: `${settings.fontSize}px`,
                  lineHeight: settings.lineHeight,
                  paddingLeft: `${settings.paddingX}px`,
                  paddingRight: `${settings.paddingX}px`,
                }}
              >
                {blocks.map((block) => {
                  if (block.type === 'heading') {
                    return (
                      <h2 key={block.id} className="reflow-heading">
                        {block.text}
                      </h2>
                    );
                  }
                  if (block.type === 'subheading') {
                    return (
                      <h3 key={block.id} className="reflow-subheading">
                        {block.text}
                      </h3>
                    );
                  }
                  if (block.type === 'list') {
                    return (
                      <p key={block.id} className="reflow-list">
                        {block.text}
                      </p>
                    );
                  }
                  return (
                    <p
                      key={block.id}
                      className={`reflow-paragraph ${settings.paragraphIndent ? 'indent' : ''}`}
                    >
                      {block.text}
                    </p>
                  );
                })}
              </article>
            )}
          </>
        ) : (
          <div className="original-stage">
            <div className="zoom-bar tabular">
              <button
                type="button"
                onClick={() => setZoomScale((z) => Math.max(1, Number((z - 0.25).toFixed(2))))}
                aria-label="缩小"
              >
                -
              </button>
              <span>{Math.round(zoomScale * 100)}%</span>
              <button
                type="button"
                onClick={() => setZoomScale((z) => Math.min(2.5, Number((z + 0.25).toFixed(2))))}
                aria-label="放大"
              >
                +
              </button>
            </div>
            <div className="original-scroll-box">
              <div className="original-canvas-wrap night-invert">
                <canvas ref={canvasRef} />
              </div>
            </div>
          </div>
        )}

        {!loadingDoc && !error && (
          <nav className="page-turn-footer" aria-label="翻页导航">
            <button
              type="button"
              className="page-turn-btn"
              disabled={currentPage <= 1}
              onClick={() => goToPage(currentPage - 1)}
            >
              <ChevronLeft size={18} />
              <span>上一页</span>
            </button>
            <span className="drawer-item-page tabular">
              {currentPage} / {totalPages}
            </span>
            <button
              type="button"
              className="page-turn-btn"
              disabled={currentPage >= totalPages}
              onClick={() => goToPage(currentPage + 1)}
            >
              <span>下一页</span>
              <ChevronRight size={18} />
            </button>
          </nav>
        )}
      </main>

      <footer className={`reader-bottombar ${hudVisible ? '' : 'hidden'}`}>
        <div className="reader-slider-row">
          <button
            type="button"
            className="slider-step-btn"
            disabled={currentPage <= 1}
            onClick={() => goToPage(currentPage - 1)}
            aria-label="上一页"
          >
            <ChevronLeft size={18} />
          </button>
          <input
            type="range"
            className="reader-slider"
            min={1}
            max={Math.max(1, totalPages)}
            value={currentPage}
            onChange={(e) => goToPage(Number(e.target.value))}
            aria-label="跳转页码"
          />
          <button
            type="button"
            className="slider-step-btn"
            disabled={currentPage >= totalPages}
            onClick={() => goToPage(currentPage + 1)}
            aria-label="下一页"
          >
            <ChevronRight size={18} />
          </button>
          <button
            type="button"
            className="page-pill-btn tabular"
            onClick={() => setJumpOpen(true)}
            aria-label="输入页码跳转"
          >
            {currentPage} / {totalPages}
          </button>
        </div>

        <div className="reader-controls-row">
          <button
            type="button"
            className="hud-action-btn"
            onClick={() => {
              setDrawerTab(undefined);
              setTocOpen(true);
            }}
          >
            <List size={20} />
            <span>目录</span>
          </button>

          <button
            type="button"
            className="hud-action-btn"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => openNewNote()}
          >
            <NotebookPen size={20} />
            <span>笔记</span>
          </button>

          <button
            type="button"
            className="hud-action-btn"
            onClick={() => setJumpOpen(true)}
          >
            <Hash size={20} />
            <span>跳页</span>
          </button>

          <button
            type="button"
            className="hud-action-btn"
            onClick={() => setSettingsOpen(true)}
          >
            <SlidersHorizontal size={20} />
            <span>排版</span>
          </button>
        </div>
      </footer>

      {liveSelection && !noteEditorOpen && (
        <div
          className={`selection-float-bar ${hudVisible ? 'above-hud' : ''}`}
          role="toolbar"
          aria-label="选中文本操作"
        >
          <button
            type="button"
            className="selection-float-primary"
            onTouchStart={(e) => {
              e.preventDefault();
              e.stopPropagation();
              openNewNote(liveSelectionRef.current || liveSelection);
            }}
            onMouseDown={(e) => e.preventDefault()}
            onClick={(e) => {
              e.stopPropagation();
              openNewNote(liveSelectionRef.current || liveSelection);
            }}
          >
            <NotebookPen size={16} />
            <span>记笔记</span>
          </button>
          <button
            type="button"
            className="selection-float-secondary"
            onTouchStart={(e) => {
              e.preventDefault();
              e.stopPropagation();
              handleQuickSaveQuote(liveSelectionRef.current || liveSelection);
            }}
            onMouseDown={(e) => e.preventDefault()}
            onClick={(e) => {
              e.stopPropagation();
              handleQuickSaveQuote(liveSelectionRef.current || liveSelection);
            }}
          >
            <Quote size={15} />
            <span>收藏摘录</span>
          </button>
        </div>
      )}

      {toastMsg && (
        <div className="reader-toast" role="status" aria-live="polite">
          {toastMsg}
        </div>
      )}

      {settingsOpen && (
        <SettingsSheet
          settings={settings}
          onChange={onUpdateSettings}
          onClose={() => setSettingsOpen(false)}
        />
      )}

      {jumpOpen && (
        <JumpPageModal
          currentPage={currentPage}
          totalPages={totalPages}
          onJump={goToPage}
          onClose={() => setJumpOpen(false)}
        />
      )}

      {noteEditorOpen && (
        <NoteEditorSheet
          page={currentPage}
          initialQuote={selectedQuote}
          pageSnippet={blocks.find((b) => b.type === 'paragraph')?.text.slice(0, 120) ?? ''}
          editingNote={editingNote}
          onSave={handleSaveNote}
          onClose={() => {
            setNoteEditorOpen(false);
            setEditingNote(null);
          }}
        />
      )}

      {tocOpen && (
        <TocDrawer
          bookTitle={book.title}
          totalPages={totalPages}
          toc={toc}
          bookmarks={book.bookmarks}
          notes={notes}
          currentPage={currentPage}
          initialTab={drawerTab}
          onJumpPage={goToPage}
          onRemoveBookmark={(id) =>
            onUpdateBookmarks(book.bookmarks.filter((b) => b.id !== id))
          }
          onEditNote={(note) => {
            setEditingNote(note);
            setSelectedQuote(note.quote);
            setNoteEditorOpen(true);
          }}
          onRemoveNote={(id) => onUpdateNotes(notes.filter((n) => n.id !== id))}
          onClose={() => setTocOpen(false)}
        />
      )}
    </div>
  );
};
