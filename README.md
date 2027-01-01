# 造梦间 · zaomengjian-next

把「造梦间」高保真原型（artifact: `tong-feng-ge-shou-ye-yuan-xing`）逐步迁移为 React + Next.js + TypeScript 工程。品牌、文案、图片与资产原创；图标同语义重绘，不复制任何第三方站点资产/文案/素材库内容。商业功能不进范围，只保留生成成本/积分反馈。

## 运行
```bash
npm install
npm run dev        # 开发
npm run typecheck  # 类型检查
npm run build      # 生产构建
```

## DDD 结构
`src/contexts/<context>/{domain,application,infrastructure,presentation}`，bounded contexts：
`canvas` 节点/连线/拖动/框选 · `generation` 模型/成本/状态机 · `materials` 素材库 · `workshop` 工坊工具 · `director3d` 3D 预演台 · `editing` 剪辑 · `agent` · `skills` 技能 · `projects` 项目 · `home` 首页入口。

分层规则（依赖只能向内）：
- `domain/` 纯 TypeScript，零 React/Next/浏览器依赖：实体、值对象、领域事件、仓储接口（端口）。
- `application/` 用例编排，依赖 domain 端口，不碰 UI 与具体存储。
- `infrastructure/` 端口适配器（内存/本地/API），实现 domain 仓储接口。
- `presentation/` React 组件与 hooks，只调用 application 用例、渲染 domain 状态。
- `src/shared/` 设计系统 tokens 与 24 网格 SVG 图标库；跨 context 共享只走 shared 或领域事件，禁止 context 间直接 import 对方 domain 内部实现（需要协作时经 application 层端口/事件）。

## 迁移路线图（垂直切片，loop 每轮一个）
每轮 loop 只交付**一个垂直切片**：原站只读实测一个主题 → 对照原型找差距 → 在对应 context 内 domain→application→infrastructure→presentation 全链落地 → 打开态验证 → 记录未决残留。不并发改同一 context，不拿审计通过冒充保真完成。

1. canvas：节点/连线/拖动（3px 阈值、箭头光标、拖中白框端口、松手选中恢复、无吸附无边缘平移）/框选组工具条/添加菜单。
2. generation：模型目录、成本重算、排队→生成→完成/失败状态机、取消。
3. materials：本项目/资产/历史三层、文件夹、选择器、多选。
4. workshop：工具分组、选节点模式、工具面板。
5. director3d：人物/机位/灯光/模型放置、六处同步（视口/图层/检查器/PiP/名牌/保存）。
6. editing：时间轴、素材面板、预览、导出参数。
7. agent：抽屉挤压画布、建议卡、/技能 @素材、确认模式。
8. skills：广场、详情回放、立即使用预载。
9. projects / home：项目列表、首页入口与跳动感（轮播/倒计时/hover 联动）。

## 与原型对照的 95% 标准
目标高保真直逼 95%，不虚报百分比。逐页逐状态（空/生成中/完成/失败/禁用/hover/选中/拖动/框选/连线/移动端）排查：
- 无可见占位符、纯文本菜单、字形图标（字符加号/对勾/箭头/叉充图标）、灰块封面、同图复用、hover 遮字遮挡（原站实测的文本替换钮遮首字除外，按实测保留）。
- 图标：24 网格、1.5–2px 圆头描边、灰白、hover 白/深圆底、选中白底黑、禁用约 35%；fill 仅播放/发送/选中/品牌渐变/积分闪电/会员钻/通知/NEW-HOT-PRO；同语义同图，16px 可辨。
- 交互时序与状态机以原站实测为准，推测/补全标注待校准；实测与臆测冲突时改回实测。
- 数字联动（成本/比例/焦距/缩放/撤销/配额）同帧更新不抖动；打开态探针/截图验证，能测的测，不能测的明确未决。
