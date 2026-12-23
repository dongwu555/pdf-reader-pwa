# pdf-reader-pwa 项目规范

## 项目定位与核心功能

面向安卓手机的纯前端离线 PDF 阅读器 PWA（Vite + React + TypeScript + `pdfjs-dist` + IndexedDB + `vite-plugin-pwa`），主打文字版 PDF 与 HTML 导出 PDF 的竖屏流式重排阅读。

- 本地离线书架：支持手机导入多本 PDF，通过 IndexedDB 持久化原文件、封面缩略图、目录、阅读进度与书签。
- 双模式阅读：默认智能流式重排（断行合并、标题与段落识别、页眉页脚过滤、字号/行距/边距自由调节），并支持一键切换至自动切白边的高清原版页面。

## 核心目录结构

```text
pdf-reader-pwa/
├── public/                # PWA 静态图标与资源
├── src/
│   ├── engine/            # PDF 解析、智能重排算法、自动切白边计算、IndexedDB 存储
│   ├── components/        # 书架、双模式阅读器、目录/书签抽屉、排版设置面板
│   └── styles/            # 主题变量与移动端响应式样式
├── tests/                 # 核心算法单元测试（Vitest）
└── docs/                  # 现行产品与架构文档
```

## 文档入口

- 项目说明与使用手册：`README.md`
- 当前进度与验证快照：`ROADMAP.md`

## 约定与注意事项

- 包管理与构建：统一使用 `npm`，`pdf.worker.min.mjs` 通过 Vite `?url` 本地打包并纳入 PWA 离线预缓存，禁止依赖外部 CDN。
- 样式与交互：移动端优先（默认按 390x844 安卓视口验收），所有过渡动画只写明具体属性（禁用 `transition: all`），并尊重 `prefers-reduced-motion`。
- 常见雷区：HTML 打印导出的 PDF 往往包含固定页眉页脚（网址、日期、页码）与硬断行，修改重排算法时需同步运行 `npm test` 验证回归。

## 项目红线

- 零后端上传：用户导入的 PDF 文件仅保存在本地浏览器 IndexedDB，不得上传至任何外部接口。
- 离线可用：所有字体回退、PDF 解析 Worker 与静态资源必须在断网状态下可正常运行。

## 常用命令与验证

安装与开发启动：

```bash
npm install
npm run dev
```

日常局部改动（定向快验）：

```bash
npm test
```

跨模块核心改动或发布前（全量校验）：

```bash
npm test
npm run build
```
