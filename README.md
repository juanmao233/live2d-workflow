# Live2D 三道工序

> **稳定版 [v1.1.0](https://github.com/juanmao233/live2d-workflow/releases/tag/v1.1.0)　·　教学预发布版 [v1.2.0-rc.3](https://github.com/juanmao233/live2d-workflow/releases/tag/v1.2.0-rc.3)**　已有 Camellia 项目保留原环境。新工具另解压到独立目录。

## 白山茶第 4 讲 · 从高清线稿到分层平涂

**关掉右肩前的两束头发，花边肩带还完整吗？** 下载 [Camellia-EP04-Study.zip](https://github.com/juanmao233/live2d-workflow/releases/tag/v1.2.0-rc.3)，解压后先读「00_先看这里.txt」。在「04_工程对照」里对比两张右肩图，或打开「右肩分件.psd」的副本，给滚边单独换一次颜色。

- **跟着做**　用包内 7 张起始图和 8 段指令，先画完整上衣，再从同一张图取出胸襟、两条肩带和立领。详见[第 4 讲使用步骤](docs/teaching.md#ep04)。
- **想试钢笔工具**　另取本期便携包，先看[钢笔勾线与分层平涂](manual/04_钢笔勾线与分层平涂.md)。命令可读取黑线交点、计算位置和生成 Photoshop 脚本。换角色要重新判断发流和遮挡。

## 白山茶第 3 讲 · 一绺头发画大了，放回去怎么对不上？

第一次来，选 [Camellia-EP03-Study.zip](https://github.com/juanmao233/live2d-workflow/releases/tag/v1.2.0-rc.2) 这一份就够了。完整解压后打开 **00_先看这里.html**。把同一束头发的上段、肩前转折和卷尖分别对一遍，就能看出应该挪整束，还是只改其中一个弯。

- **先看结果**　打开「01_双长鬓回装.html」拖动分界线。浏览器可以离线看原图、七处修改和六次原始回图。
- **边看边画**　打开「跟做指令.html」，从三张参考图开始。第 06 步分成两次操作，一次选择一组图片、发送一段指令。
- **复核坐标**　需要时再取同一预发布页的便携包，使用 Node.js 24 或更高版本。详见[第 3 讲使用步骤](docs/teaching.md#ep03)。

## 展示片 · 关掉刘海看看

**关掉刘海，看看你和 AI 想的是不是同一张脸。**

[稳定版工具和角色包](https://github.com/juanmao233/live2d-workflow/releases/tag/v1.1.0)　·　[第一期跟做](docs/first-review.md)　·　[两套教学素材](docs/teaching.md)　·　[为什么 45 项通过还会退稿](docs/cases.md)　·　[制作手册](manual/02_三道工序制作手册.md)　·　[命令与交接](manual/自动验收操作.md)

这是白山茶和赤镰流焰项目用过的一套本地制作流程。它把立绘从拆件、上色到绑定的工作拆成 **14 个阶段**，用 **45 项检查** 记录哪些问题已经核对过。你可以只用审片工具和表格，也可以让能读本地文件、看图、执行命令的 AI 逐步接手。

## 作者与学习交流群

**苔吟工作室** 欢迎大家一起研究、修改和集成这套工作流。白山茶与赤镰流焰的原画、模型及分层 PSD 均开放教学使用，分享时请保留原作者署名。

| 联系方式 | 信息 |
| --- | --- |
| QQ 交流群 | **459478566** |
| 进群问题 | 工作室名字是什么？请填两个字。 |
| 进群答案 | **苔吟**　（用于减少广告机器人） |
| 商用联络与技术支持 | **[18814373745@163.com](mailto:18814373745@163.com)** |

使用本项目内容请保留原作者署名。开发者可自由修改或集成。**商用工作流功能只需保留署名并发一封联络邮件，发出即可，无需等待批准。** 有技术支持需求也欢迎来信。详见[使用许可](LICENSE.md)。

## 跟着 B 站第一期做撤发对照

下载 [工作流便携包](https://github.com/juanmao233/live2d-workflow/releases/download/v1.1.0/live2d-workflow-1.1.0-deps.zip) 和 [赤镰流焰原画与模型](https://github.com/juanmao233/live2d-workflow/releases/download/v1.1.0/C008-RedMoon-V11-model.zip)，合计约 26 MiB。完整解压，双击工作流里的 `00_从这里开始.html`，从角色包的 `03_Study` 依次选入 `A_188.png` 和 `B_188.png`。把滑杆拖到下巴，看看带发时想象的脸型和实际做出的脸型是否一致。

| 教学角色 | 原画与运行模型 | 分层 PSD 与绑定学习资料 |
| --- | --- | --- |
| 赤镰流焰 V11 | [C008-RedMoon-V11-model.zip](https://github.com/juanmao233/live2d-workflow/releases/download/v1.1.0/C008-RedMoon-V11-model.zip) · 约 25 MiB | [C008-RedMoon-V11-psd.zip](https://github.com/juanmao233/live2d-workflow/releases/download/v1.1.0/C008-RedMoon-V11-psd.zip) · 约 174 MiB |
| 白山茶 V57 | [C045-Camellia-V57-model.zip](https://github.com/juanmao233/live2d-workflow/releases/download/v1.1.0/C045-Camellia-V57-model.zip) · 约 83 MiB | [C045-Camellia-V57-psd.zip](https://github.com/juanmao233/live2d-workflow/releases/download/v1.1.0/C045-Camellia-V57-psd.zip) · 约 800 MiB |

[工作流源码包](https://github.com/juanmao233/live2d-workflow/releases/download/v1.1.0/live2d-workflow-1.1.0-source.zip)　·　[六份附件的 SHA-256 校验值](https://github.com/juanmao233/live2d-workflow/releases/download/v1.1.0/SHA256SUMS.txt)

**VTube Studio 用户请用 v1.1.0 的模型包。** 旧版有 7 处未分配的屏幕按钮写成了 `0`，本版已改为 `-1`。白山茶的 **键盘 `N5` 招手，屏幕第 5 钮眨单眼**。视频拍摄时临时调过按钮。赤镰流焰的圆口保留键盘 `N7`。详见[按键对照和旧版升级说明](docs/teaching.md#vts)。

两套 PSD 包与 [preview.2](https://github.com/juanmao233/live2d-workflow/releases/tag/v1.1.0-preview.2) 相同，已下载的可以沿用。[教学包导览](docs/teaching.md)列出了各版 PSD、运行模型和编辑副本的对应关系。

## 第一次用，从这里选一条

| 手里有什么 | 先做什么 | 将得到什么 |
| --- | --- | --- |
| 一张正面立绘 | [跟做前三步](docs/first-review.md)，列出看得见和猜出来的轮廓 | 一份带原画、保留项、首件计划的项目记录 |
| 已有分层稿或两张同位图 | 解压，在电脑上双击 `00_从这里开始.html`，导入带发和撤发两张图 | 拖动分界线看脸形，导出自己的审片笔记 |
| 想跑三道工序 | 安装依赖并创建项目，按[操作手册](manual/自动验收操作.md)逐步提交 | 每步所需文件、检查报告、复核意见、可回看的版本 |
| 只想了解视频里的结果 | [白山茶 V57 与赤镰流焰 V10、V11](docs/cases.md) | 第 188 帧、第 23 项、招手和蕾丝分别说明了什么 |

**只做练习不需要 Node.js、AI 账号或 Cubism。** 网页只显示自行选择的图片。单张合成图没有可开关的图层，撤发图需要从分层稿导出或另行制作。GitHub 浏览文件时可直接阅读上面的 Markdown，互动页面请下载完整目录后本地打开。

## 用自己的角色建一个项目

建议使用 Windows x64 和 Node.js 24。在仓库根目录打开终端。下载的是源码 ZIP 或通过 Git 获取时，先安装三个锁定的 JavaScript 依赖。文件名含 `-deps.zip` 的便携包已带依赖，可跳过第一行。

```powershell
npm ci --ignore-scripts
npm run selftest
node flow.mjs doctor
```

把自己的全身图放到 `inbox`，将下方文件名替换为实际文件名。也可以直接拖到 Windows 的 `启动.cmd` 上，使用程序给出的目录名。

```powershell
node flow.mjs start "./inbox/角色.png" --name FaceStudy01
node flow.mjs audit --run FaceStudy01
```

打开 `runs/FaceStudy01/审片.html`。第一次应看到 **G00 确定原设与首件**，没有任何已通过的检查。相同输入和项目名可恢复进度。需要换图时用另一个项目名。生产资料在本地的 `runs/` 中，请自行备份。

将项目目录与其中的 `交给AI.txt` 交给制作助手，第一轮可以直接这样说。

> 只读册和看图。用自己的身份完成核验，告诉我三处不能改的设计，眼口、遮挡件、跨关节衣料各选什么来试做。分开写出原画证据和对隐藏面的推测，说明哪些工具现在用不了。到这里停下。

[完整提示及撤发练习](docs/first-review.md)　·　[新角色任务书](manual/03_新角色模板/00_新角色制作任务书.md)　·　[45 项空表](manual/03_新角色模板/01_三道工序验收表.csv)

## 从哪里接手，出了问题回哪一步

| 阶段 | 要交的内容 | 建议创作者先看 |
| --- | --- | --- |
| G00–G04 立项与三类小样 | 素体与脸、绘制回装与分组、精线平涂试摆、二分、静态复核与三组独立最小动作 | 挡住的部分，大家的假设一致吗？ |
| G05 工序一 | 素体、分色、精线、分层平涂和坐标 | 移开前发后，额头、侧发和耳根能否接上？ |
| G06–G08 工序二 | 明暗依据、材质回装、独显图和静态母稿 | 原设、平涂和精修哪一步开始走样？ |
| G09–G11 工序三 | 眼口、三维支撑与二维投影、关键形、动作与物理 | 戴发前先看裸头，比较侧转、抬头和中间帧 |
| G12–G13 交接 | 运行包与复建对照、离屏实测、独立复核及创作者决定 | 有无未测设备？形象和表演是否值得采用？ |

工序中记录证据，制作方提交后交给独立复核者。G13 留给创作者签收。`release` 只在本地写出交付副本。案例中的 **45/45** 也可能停在这里。

## 下载前需要知道的限制

- 本项目提供任务调度、操作方法、模板、图片和工程文件核对、审片与交接记录。绘画、PSD 编辑、三维建模、绑定与编译需要自行准备制作能力。仓库不会自动调用外部模型或运行提交的脚本。
- [运行核验环境](docs/runtime.md)只在 G12 实模检查时需要。该步骤目前使用 Windows x64、指定版本的 Cubism Core、ANGLE、FFmpeg 和 .NET Framework 编译器。未配置仍能做前面的练习。工具包不含 SDK 或绘图模型。角色原画、PSD 与运行模型另放在教学包。
- 单张图里看不见的头型、衣褶和遮挡需要创作者判断。手册上的建议审查点由人执行。本版增加屏幕按钮位置核对，未合入逐关人工审核提案。
- 各版项目会锁定手册和执行代码。请保留原目录，使用本版另开项目。网页笔记、手册自查与正式审片记录分开保存。

## 继续阅读

[完整目录与工具分工](docs/layout.md)　·　[验收规则](manual/视觉验收.md)　·　[文件格式](manual/工程证据.md)　·　[已知问题](docs/limitations.md)　·　[如何反馈与测试](CONTRIBUTING.md)　·　[依赖与授权范围](THIRD_PARTY_NOTICES.md)

苔吟工作室 · 工作流 1.2.0-rc.3 候选版。原工作流 1.1，案例手册 1.0。独立制作项目，未随附官方软件。
