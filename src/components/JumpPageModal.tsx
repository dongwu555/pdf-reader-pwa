import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';

interface JumpPageModalProps {
  currentPage: number;
  totalPages: number;
  onJump: (page: number) => void;
  onClose: () => void;
}

export const JumpPageModal: React.FC<JumpPageModalProps> = ({
  currentPage,
  totalPages,
  onJump,
  onClose,
}) => {
  const [value, setValue] = useState(String(currentPage));
  const [err, setErr] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Number.parseInt(value.trim(), 10);
    if (Number.isNaN(parsed) || parsed < 1 || parsed > totalPages) {
      setErr(`请输入 1 到 ${totalPages} 之间的页码`);
      return;
    }
    onJump(parsed);
    onClose();
  };

  return (
    <>
      <div className="overlay-backdrop" onClick={onClose} />
      <section className="bottom-sheet" aria-label="跳转指定页码">
        <div className="sheet-header">
          <h2 className="sheet-title">跳转指定页</h2>
          <button
            type="button"
            className="btn-icon"
            onClick={onClose}
            aria-label="关闭跳页"
          >
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="jump-form">
          <div className="jump-input-row">
            <input
              ref={inputRef}
              type="number"
              inputMode="numeric"
              min={1}
              max={totalPages}
              value={value}
              onChange={(e) => {
                setValue(e.target.value);
                setErr(null);
              }}
              className="text-input tabular"
              placeholder={`1 ~ ${totalPages}`}
              aria-label="目标页码"
            />
            <span className="jump-total tabular">/ {totalPages} 页</span>
          </div>

          {err && <div className="form-error">{err}</div>}

          <div className="sheet-actions">
            <button type="button" className="btn-secondary" onClick={onClose}>
              取消
            </button>
            <button type="submit" className="btn-primary">
              立即跳转
            </button>
          </div>
        </form>
      </section>
    </>
  );
};
