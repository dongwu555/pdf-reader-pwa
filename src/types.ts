export type ThemeMode = 'light' | 'sepia' | 'dark';
export type ReadingMode = 'reflow' | 'original';
export type FontFamily = 'sans' | 'serif';

export interface ReaderSettings {
  theme: ThemeMode;
  readingMode: ReadingMode;
  fontFamily: FontFamily;
  fontSize: number;
  lineHeight: number;
  paddingX: number;
  autoCrop: boolean;
  filterHeadersFooters: boolean;
  paragraphIndent: boolean;
}

export interface Bookmark {
  id: string;
  page: number;
  title: string;
  snippet: string;
  createdAt: number;
}

export interface BookNote {
  id: string;
  page: number;
  quote: string;
  content: string;
  createdAt: number;
  updatedAt: number;
}

export interface TocItem {
  title: string;
  page: number;
  level: number;
}

export interface BookMeta {
  id: string;
  title: string;
  fileName: string;
  fileSize: number;
  totalPages: number;
  currentPage: number;
  scrollRatio: number;
  coverDataUrl: string | null;
  addedAt: number;
  lastReadAt: number;
  bookmarks: Bookmark[];
  notes?: BookNote[];
}

export type ReflowBlockType = 'heading' | 'subheading' | 'paragraph' | 'list';

export interface ReflowBlock {
  id: string;
  type: ReflowBlockType;
  text: string;
  page: number;
}

export const DEFAULT_SETTINGS: ReaderSettings = {
  theme: 'sepia',
  readingMode: 'reflow',
  fontFamily: 'serif',
  fontSize: 18,
  lineHeight: 1.85,
  paddingX: 20,
  autoCrop: true,
  filterHeadersFooters: true,
  paragraphIndent: false,
};
