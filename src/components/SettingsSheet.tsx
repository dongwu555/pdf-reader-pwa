import React from 'react';
import { X } from 'lucide-react';
import { FontFamily, ReaderSettings, ThemeMode } from '../types';

interface SettingsSheetProps {
  settings: ReaderSettings;
  onChange: (patch: Partial<ReaderSettings>) => void;
  onClose: () => void;
}

const THEMES: { value: ThemeMode; label: string }[] = [
  { value: 'light', label: '日间' },
  { value: 'sepia', label: '护眼' },
  { value: 'dark', label: '夜间' },
];

const FONTS: { value: FontFamily; label: string }[] = [
  { value: 'serif', label: '宋体' },
  { value: 'sans', label: '黑体' },
];

export const SettingsSheet: React.FC<SettingsSheetProps> = ({
  settings,
  onChange,
  onClose,
}) => {
  const isReflow = settings.readingMode === 'reflow';

  return (
    <>
      <div className="overlay-backdrop" onClick={onClose} />
      <section className="bottom-sheet" aria-label="排版与阅读设置">
        <div className="sheet-header">
          <h2 className="sheet-title">排版与阅读设置</h2>
          <button
            type="button"
            className="btn-icon"
            onClick={onClose}
            aria-label="关闭设置"
          >
            <X size={20} />
          </button>
        </div>

        <div className="setting-row">
          <span className="setting-label">阅读主题</span>
          <div className="segmented" role="group" aria-label="阅读主题">
            {THEMES.map((item) => (
              <button
                key={item.value}
                type="button"
                aria-pressed={settings.theme === item.value}
                onClick={() => onChange({ theme: item.value })}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        {isReflow ? (
          <>
            <div className="setting-row">
              <span className="setting-label">正文字体</span>
              <div className="segmented" role="group" aria-label="正文字体">
                {FONTS.map((item) => (
                  <button
                    key={item.value}
                    type="button"
                    aria-pressed={settings.fontFamily === item.value}
                    onClick={() => onChange({ fontFamily: item.value })}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="setting-row">
              <span className="setting-label">字号大小</span>
              <div className="stepper">
                <button
                  type="button"
                  disabled={settings.fontSize <= 14}
                  onClick={() => onChange({ fontSize: Math.max(14, settings.fontSize - 1) })}
                  aria-label="减小字号"
                >
                  A-
                </button>
                <span className="stepper-val tabular">{settings.fontSize}px</span>
                <button
                  type="button"
                  disabled={settings.fontSize >= 28}
                  onClick={() => onChange({ fontSize: Math.min(28, settings.fontSize + 1) })}
                  aria-label="增大字号"
                >
                  A+
                </button>
              </div>
            </div>

            <div className="setting-row">
              <span className="setting-label">行间距</span>
              <div className="stepper">
                <button
                  type="button"
                  disabled={settings.lineHeight <= 1.4}
                  onClick={() =>
                    onChange({
                      lineHeight: Math.max(1.4, Number((settings.lineHeight - 0.1).toFixed(2))),
                    })
                  }
                  aria-label="减小行距"
                >
                  -
                </button>
                <span className="stepper-val tabular">{settings.lineHeight.toFixed(1)}</span>
                <button
                  type="button"
                  disabled={settings.lineHeight >= 2.3}
                  onClick={() =>
                    onChange({
                      lineHeight: Math.min(2.3, Number((settings.lineHeight + 0.1).toFixed(2))),
                    })
                  }
                  aria-label="增大行距"
                >
                  +
                </button>
              </div>
            </div>

            <div className="setting-row">
              <span className="setting-label">左右边距</span>
              <div className="stepper">
                <button
                  type="button"
                  disabled={settings.paddingX <= 12}
                  onClick={() => onChange({ paddingX: Math.max(12, settings.paddingX - 4) })}
                  aria-label="减小边距"
                >
                  -
                </button>
                <span className="stepper-val tabular">{settings.paddingX}px</span>
                <button
                  type="button"
                  disabled={settings.paddingX >= 36}
                  onClick={() => onChange({ paddingX: Math.min(36, settings.paddingX + 4) })}
                  aria-label="增大边距"
                >
                  +
                </button>
              </div>
            </div>

            <div className="setting-row">
              <span className="setting-label">过滤页眉页脚</span>
              <button
                type="button"
                role="switch"
                className="switch-btn"
                aria-checked={settings.filterHeadersFooters}
                onClick={() =>
                  onChange({ filterHeadersFooters: !settings.filterHeadersFooters })
                }
              >
                <span className="switch-thumb" />
              </button>
            </div>

            <div className="setting-row">
              <span className="setting-label">段首缩进两字</span>
              <button
                type="button"
                role="switch"
                className="switch-btn"
                aria-checked={settings.paragraphIndent}
                onClick={() => onChange({ paragraphIndent: !settings.paragraphIndent })}
              >
                <span className="switch-thumb" />
              </button>
            </div>
          </>
        ) : (
          <div className="setting-row">
            <span className="setting-label">原版自动切白边</span>
            <button
              type="button"
              role="switch"
              className="switch-btn"
              aria-checked={settings.autoCrop}
              onClick={() => onChange({ autoCrop: !settings.autoCrop })}
            >
              <span className="switch-thumb" />
            </button>
          </div>
        )}
      </section>
    </>
  );
};
