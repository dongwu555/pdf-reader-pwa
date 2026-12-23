import React, { useState } from 'react';
import { Quote, X } from 'lucide-react';
import { BookNote } from '../types';

interface NoteEditorSheetProps {
  page: number;
  initialQuote: string;
  pageSnippet: string;
  editingNote: BookNote | null;
  onSave: (quote: string, content: string, editingId?: string) => void;
  onClose: () => void;
}

export const NoteEditorSheet: React.FC<NoteEditorSheetProps> = ({
  page,
  initialQuote,
  pageSnippet,
  editingNote,
  onSave,
  onClose,
}) => {
  const [quote, setQuote] = useState(editingNote ? editingNote.quote : initialQuote);
  const [content, setContent] = useState(editingNote ? editingNote.content : '');
  const [err, setErr] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quote.trim() && !content.trim()) {
      setErr('请填写笔记内容或摘录原文');
      return;
    }
    onSave(quote.trim(), content.trim(), editingNote?.id);
    onClose();
  };

  return (
    <>
      <div className="overlay-backdrop" onClick={onClose} />
      <section className="bottom-sheet" aria-label="记录阅读笔记">
        <div className="sheet-header">
          <h2 className="sheet-title tabular">
            {editingNote ? `编辑第 ${editingNote.page} 页笔记` : `第 ${page} 页 · 记笔记`}
          </h2>
          <button
            type="button"
            className="btn-icon"
            onClick={onClose}
            aria-label="关闭笔记"
          >
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="note-form">
          <div className="form-field">
            <div className="form-label-row">
              <label htmlFor="note-quote" className="setting-label">
                摘录原文（选填）
              </label>
              {!quote.trim() && pageSnippet && (
                <button
                  type="button"
                  className="text-action-btn"
                  onClick={() => setQuote(pageSnippet)}
                >
                  <Quote size={14} />
                  <span>填入本页首段</span>
                </button>
              )}
            </div>
            <textarea
              id="note-quote"
              className="text-area"
              rows={2}
              value={quote}
              onChange={(e) => {
                setQuote(e.target.value);
                setErr(null);
              }}
              placeholder="长按选中文字后再点「笔记」会自动带入这里"
            />
          </div>

          <div className="form-field">
            <label htmlFor="note-content" className="setting-label">
              我的想法
            </label>
            <textarea
              id="note-content"
              className="text-area"
              rows={4}
              value={content}
              onChange={(e) => {
                setContent(e.target.value);
                setErr(null);
              }}
              placeholder="写下你的读书思考、要点总结或灵感..."
              autoFocus
            />
          </div>

          {err && <div className="form-error">{err}</div>}

          <div className="sheet-actions">
            <button type="button" className="btn-secondary" onClick={onClose}>
              取消
            </button>
            <button type="submit" className="btn-primary">
              保存笔记
            </button>
          </div>
        </form>
      </section>
    </>
  );
};
