# 仓库结构与资料流向

[项目首页](../README.md) · [操作手册](../manual/自动验收操作.md) · [已知限制](limitations.md)

## 给使用者

| 文件或目录 | 用途 |
| --- | --- |
| `00_从这里开始.html` | 不启动服务的本地审片练习，图片留在当前浏览器页面 |
| `manual/00_三道工序制作与验收.html` | 按章阅读，展开 14 个阶段，定位 45 个检查项，导出个人笔记 |
| `manual/02_三道工序制作手册.md` | 白山茶的方法与交接实例，供人和 AI 阅读 |
| `manual/03_新角色模板/` | 任务书和 8 张空表，建项时会复制进项目 |
| `docs/` | 跟做、双案例、环境和适用范围 |
| `inbox/` | 自备或来自[教学包](teaching.md)的全身立绘，可另附一张头像 |
| `runs/<项目名>/` | 运行时产生的私有项目，默认不进入 Git 或工具包 |
| `dist/` | 面向分发的程序压缩包。两套角色教学包单独作为 Release 附件提供 |

## 给维护者

| 入口 | 负责什么 |
| --- | --- |
| [flow.mjs](../flow.mjs) | 参数解析、投图、新建或恢复、派发命令 |
| [contract](../lib/contract.mjs) · [learning](../lib/learning.mjs) | 工序定义、检查编号、证据字段与读册登记 |
| [work](../lib/work.mjs) · [state](../lib/state.mjs) | 任务单、历次提交、复核、退回、签收、事件记录与文件摘要 |
| [material](../lib/material.mjs) · [vision](../lib/vision.mjs) | 材质任务和返回图、同位轮廓、色差、重点区域及空隙 |
| [verify](../lib/verify.mjs) · [assets](../lib/assets.mjs) | 各阶段提交约束、工程文件及运行包结构 |
| [native](../lib/native.mjs) · [matte](../lib/matte.mjs) · [CorePlayer](../tools/CorePlayer.cs) | 本机离屏实模核对、三底与透明度 |
| [ui](../ui/) · [test](../test/) · [scripts](../scripts/) | 浏览和审片、测试、轻量手册与分发包构建 |

## 一个项目如何流转

1. `start` 复制输入至 `originals`，生成模板、项目入口和看板。每位实际执行者用 `read` 和 `qualify` 单独登记。先看工具缺口和能力范围。
2. `next` 领取本步任务。当前 `work` 子目录里的 `inputs.json` 列出依据，`submission.json` 指定应交的文件。工具与执行者另行制作这些文件。
3. `check` 预检，`submit` 重新检查并冻结证据。独立复核者读图、看回放和审查数据，用 `review-packet` 与 `review` 留下本次决定。
4. 在 `审片.html` 查看可见结果。以 `audit` 的证据复核和当期事件记录为准。修订回到最早出现问题的工序。静态未通过时，不用运动去掩盖问题。
5. 创作者确认具体候选后才执行 `accept`。之后用 `release` 另存本地交付。工作流发行包由维护者另用 `npm run bundle` 生成。

备份时保留当时的程序和项目之间的相对位置。`manual` 中原册、操作、视觉及工程文档、模板，连同 `AGENTS.md`、执行文件、库、报告器、原生源码和锁文件会影响活动项目的版本核对。请勿在已有项目目录直接替换。
