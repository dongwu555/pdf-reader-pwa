import React, { useCallback, useEffect, useState } from 'react';
import { BookMeta, Bookmark, BookNote, ReaderSettings, ThemeMode } from './types';
import {
  deleteBook,
  getBookData,
  listBooks,
  loadSettings,
  saveBook,
  saveSettings,
  updateBookBookmarks,
  updateBookNotes,
  updateBookProgress,
} from './engine/storage';
import { extractBookMetadata } from './engine/pdfService';
import { Bookshelf } from './components/Bookshelf';
import { Reader } from './components/Reader';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const THEME_META_COLOR: Record<ThemeMode, string> = {
  light: '#fafaf9',
  sepia: '#f4efe4',
  dark: '#121417',
};

const THEME_ORDER: ThemeMode[] = ['light', 'sepia', 'dark'];
const INSTALL_DISMISSED_KEY = 'pdf-reader-pwa:install-dismissed:v1';

function isRunningStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: fullscreen)').matches ||
    (window.navigator as { standalone?: boolean }).standalone === true
  );
}

export const App: React.FC = () => {
  const [books, setBooks] = useState<BookMeta[]>([]);
  const [settings, setSettings] = useState<ReaderSettings>(() => loadSettings());
  const [activeBook, setActiveBook] = useState<BookMeta | null>(null);
  const [activeData, setActiveData] = useState<ArrayBuffer | null>(null);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [installDismissed, setInstallDismissed] = useState<boolean>(() => {
    if (isRunningStandalone()) return true;
    try {
      return localStorage.getItem(INSTALL_DISMISSED_KEY) === '1';
    } catch {
      return false;
    }
  });

  // Sync theme attribute and mobile status bar color
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', settings.theme);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', THEME_META_COLOR[settings.theme]);
    }
    saveSettings(settings);
  }, [settings]);

  // Listen for Android Chrome PWA install prompt (ignore when already in standalone app)
  useEffect(() => {
    if (isRunningStandalone()) return;
    const onPrompt = (e: Event) => {
      e.preventDefault();
      if (!isRunningStandalone()) {
        setInstallPrompt(e as BeforeInstallPromptEvent);
      }
    };
    const onInstalled = () => {
      setInstallPrompt(null);
      setInstallDismissed(true);
      try {
        localStorage.setItem(INSTALL_DISMISSED_KEY, '1');
      } catch {
        // Ignore storage errors
      }
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  // Load local bookshelf on mount
  const refreshBooks = useCallback(async () => {
    try {
      const items = await listBooks();
      setBooks(items);
    } catch (err) {
      setError(err instanceof Error ? err.message : '读取本地书架失败');
    }
  }, []);

  useEffect(() => {
    refreshBooks();
  }, [refreshBooks]);

  const handleUpdateSettings = useCallback((patch: Partial<ReaderSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleCycleTheme = useCallback(() => {
    setSettings((prev) => {
      const nextIdx = (THEME_ORDER.indexOf(prev.theme) + 1) % THEME_ORDER.length;
      return { ...prev, theme: THEME_ORDER[nextIdx] };
    });
  }, []);

  const handleImportFiles = useCallback(
    async (fileList: FileList) => {
      setImporting(true);
      setError(null);
      try {
        const files = Array.from(fileList).filter(
          (f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf'),
        );
        if (files.length === 0) {
          setError('请选择有效的 PDF 文件。');
          return;
        }

        let lastImported: { meta: BookMeta; data: ArrayBuffer } | null = null;

        for (const file of files) {
          const data = await file.arrayBuffer();
          const extracted = await extractBookMetadata(data, file.name);
          const now = Date.now();
          const meta: BookMeta = {
            id: `book-${now}-${Math.random().toString(36).slice(2, 8)}`,
            title: extracted.title,
            fileName: file.name,
            fileSize: file.size,
            totalPages: extracted.totalPages,
            currentPage: 1,
            scrollRatio: 0,
            coverDataUrl: extracted.coverDataUrl,
            addedAt: now,
            lastReadAt: now,
            bookmarks: [],
            notes: [],
          };
          await saveBook(meta, data);
          lastImported = { meta, data };
        }

        await refreshBooks();

        // If user imported a single book, open it immediately for zero-friction reading
        if (files.length === 1 && lastImported) {
          setActiveBook(lastImported.meta);
          setActiveData(lastImported.data);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : '导入 PDF 失败，请检查文件是否损坏或加密');
      } finally {
        setImporting(false);
      }
    },
    [refreshBooks],
  );

  const handleOpenBook = useCallback(async (book: BookMeta) => {
    setError(null);
    try {
      const data = await getBookData(book.id);
      if (!data) {
        setError('未找到该书的本地文件数据，请重新导入。');
        return;
      }
      setActiveBook(book);
      setActiveData(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : '打开书籍失败');
    }
  }, []);

  const handleDeleteBook = useCallback(
    async (id: string) => {
      try {
        await deleteBook(id);
        await refreshBooks();
      } catch (err) {
        setError(err instanceof Error ? err.message : '删除书籍失败');
      }
    },
    [refreshBooks],
  );

  const handleSaveProgress = useCallback(
    (page: number, scrollRatio: number) => {
      if (!activeBook) return;
      updateBookProgress(activeBook.id, page, scrollRatio)
        .then((updated) => {
          if (updated) {
            setActiveBook((prev) =>
              prev && prev.id === updated.id
                ? { ...prev, currentPage: updated.currentPage, lastReadAt: updated.lastReadAt }
                : prev,
            );
          }
        })
        .catch(() => {});
    },
    [activeBook],
  );

  const handleUpdateBookmarks = useCallback(
    (bookmarks: Bookmark[]) => {
      if (!activeBook) return;
      setActiveBook((prev) => (prev ? { ...prev, bookmarks } : prev));
      updateBookBookmarks(activeBook.id, bookmarks).catch(() => {});
    },
    [activeBook],
  );

  const handleUpdateNotes = useCallback(
    (notes: BookNote[]) => {
      if (!activeBook) return;
      setActiveBook((prev) => (prev ? { ...prev, notes } : prev));
      updateBookNotes(activeBook.id, notes).catch(() => {});
    },
    [activeBook],
  );

  const handleBackToShelf = useCallback(() => {
    setActiveBook(null);
    setActiveData(null);
    refreshBooks();
  }, [refreshBooks]);

  const handleTriggerInstall = useCallback(async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    if (choice.outcome === 'accepted') {
      setInstallPrompt(null);
      setInstallDismissed(true);
      try {
        localStorage.setItem(INSTALL_DISMISSED_KEY, '1');
      } catch {
        // Ignore storage errors
      }
    }
  }, [installPrompt]);

  const handleDismissInstall = useCallback(() => {
    setInstallDismissed(true);
    try {
      localStorage.setItem(INSTALL_DISMISSED_KEY, '1');
    } catch {
      // Ignore storage errors
    }
  }, []);

  if (activeBook && activeData) {
    return (
      <Reader
        book={activeBook}
        pdfData={activeData}
        settings={settings}
        onUpdateSettings={handleUpdateSettings}
        onSaveProgress={handleSaveProgress}
        onUpdateBookmarks={handleUpdateBookmarks}
        onUpdateNotes={handleUpdateNotes}
        onBack={handleBackToShelf}
      />
    );
  }

  return (
    <Bookshelf
      books={books}
      theme={settings.theme}
      importing={importing}
      error={error}
      canInstall={installPrompt !== null && !installDismissed && !isRunningStandalone()}
      onImportFiles={handleImportFiles}
      onOpenBook={handleOpenBook}
      onDeleteBook={handleDeleteBook}
      onCycleTheme={handleCycleTheme}
      onTriggerInstall={handleTriggerInstall}
      onDismissInstall={handleDismissInstall}
    />
  );
};

export default App;
