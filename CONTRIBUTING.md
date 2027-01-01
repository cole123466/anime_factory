# Git 与 PR 细分规范

本项目用 Git 管理，PR 必须细分。一个 PR 只做一件事，能独立 review、独立回滚。

## 分支

- `main`：可运行基线，不直接提交功能。
- 功能分支：`feat/<context>-<slice>`，如 `feat/canvas-drag-node`、`feat/generation-cost-panel`。
- 修复：`fix/<context>-<issue>`；文档：`docs/<topic>`；杂务：`chore/<topic>`；重构：`refactor/<context>-<topic>`。
- 一个 loop 轮次最多开一个功能分支；同 context 不并发两个 PR。

## PR 细分粒度

按垂直切片拆，但单 PR 过大时再按层拆成 stacked PR，顺序固定：

1. `domain`：实体 / 值对象 / 聚合 / 领域事件 / 仓储接口 + 领域测试。纯 TS，不依赖 React/Next。
2. `application`：用例编排 + 端口接口 + 用例测试。
3. `infrastructure`：适配器实现（内存/模拟/API）+ 契约测试。
4. `presentation`：React 组件 + 视图模型 + 交互/视觉验证。
5. `docs`：路线图、检查点、对照记录单独 PR，不混进功能 PR。

硬规则：

- 单 PR 只碰一个 bounded context（shared 设计系统/图标库单独 PR，先行合并）。
- 单 PR 目标 ≤ 400 行有效改动（生成文件、lockfile 除外）；超了就拆。
- 原型对照修复与 Next 迁移分开 PR；图标重绘单独 PR，不混业务逻辑。
- 不把格式化、重命名、依赖升级混进功能 PR。
- 每个 PR 可独立 build/typecheck/test 通过，不依赖未合并的兄弟 PR（stacked 除外并标注依赖）。

## Commit

Conventional Commits，scope 用 context 名：

- `feat(canvas): add drag threshold domain rule`
- `feat(generation): add cost estimation use case`
- `fix(canvas): keep selection after drag release`
- `docs: update migration roadmap`
- `chore: add CI workflow`

一个 commit 一个逻辑变更；WIP 不进 PR。

## PR 描述必填

用 `.github/pull_request_template.md`：背景（原站实测/推测标注）、切片范围、未做事项、验证（typecheck/build/test/截图）、95% 对照检查（占位/纯文本菜单/字形图标/同图复用/遮挡）、回滚方式。

## 合并

- CI 绿 + 自审 diff 后 squash merge，合并信息保留 PR 标题。
- 合并后删分支；loop 检查点记录 PR 编号/分支/commit。
- 无远程仓库时，先本地分支 + commit 系列按上述粒度准备，远程确定后逐个推 PR，不一次性大包推送。
