# G12 实模复核环境

可以先完成投图、读册、分件记录和文件检查。只有走到 **G12 候选交付** 并复核运行包时，这套工作流才会编译并调用 Windows 原生渲染器。制图、生成、PSD 编辑、建模和模型导出需要各自的工具。仓库只提供校验代码，不附带这些工具、DLL、模型或摄像头数据。

## 先看本机状态

在工作流根目录安装锁定的 JavaScript 依赖后，用 PowerShell 执行以下命令。

```powershell
node flow.mjs doctor
```

查看 `core` 下的 `core`、`egl`、`gles`、`ffmpeg` 和 `csc` 五项。每项报告变量名和路径，缺件时另有 `reason`。**能看到 14 步和 45 项检查，只说明工作流已载入。** 五项均显示 `ok: true` 时，路径和 Core 文件摘要通过预检。实际的编译、图形驱动、离屏绘制和模型兼容性仍由 G12 验证。

若只跟练第一期的原画和头部审查，出现未配置项时可以继续使用基础流程。若需要完整运行验收，建议立项时就确认以下条件。在补齐缺项前保留当前步骤及已完成证据，不签收实模。

## Windows x64 配置

使用 64 位 Node.js。请在本机准备已获授权且来源可信的组件，将它们放在仓库外。除 `L2D_CSC` 可自动定位外，其他项需要显式设置。使用本地盘符开头的绝对路径，变量值本身不含引号。

| 变量 | 值 | 用途 |
| --- | --- | --- |
| `L2D_CORE` | 受测的 64 位 Live2D Cubism Core DLL 文件 | 读取 MOC3，检查网格与参数 |
| `L2D_ANGLE` | 含同版 64 位 `libEGL.dll` 和 `libGLESv2.dll` 的文件夹 | 建立离屏绘制环境 |
| `L2D_FFMPEG` | 支持 RGBA 原始帧、缩放和 PNG 编码的 `ffmpeg.exe` 文件 | 输出同机位抽帧 |
| `L2D_CSC` | 支持 .NET Framework、System.Drawing、System.Web.Extensions 的 `csc.exe` 文件 | 编译 x64 校验程序。未指定时尝试 `%WINDIR%\Microsoft.NET\Framework64\v4.0.30319\csc.exe` |

在同一个 PowerShell 窗口中可按以下方式逐项输入路径。直接粘贴文件或文件夹完整路径。变量只在这个会话及其子进程生效。

```powershell
$env:L2D_CORE = Read-Host 'Core DLL 文件'
$env:L2D_ANGLE = Read-Host 'ANGLE 文件夹'
$env:L2D_FFMPEG = Read-Host 'ffmpeg.exe 文件'
# 系统默认编译器不可用时才需要下一行
# $env:L2D_CSC = Read-Host 'csc.exe 文件'
node flow.mjs doctor
```

之后在这个窗口里执行工作流命令。另开终端或通过资源管理器双击启动时，临时变量可能不会传过去。分享检查结果前请隐去个人安装路径。

## 版本与验收边界

本版沿用原项目受测 Core 的 SHA-256。配置了其他版本时，即使文件同名，`doctor` 仍会提示摘要不符。以下值来自 [CorePlayer.cs](../tools/CorePlayer.cs) 中的 `expectedCore`。

```text
c265e8c1442afb2a73613844c3c3667ac5f8e0795ccf85e81276ad30452ec502
```

可用 `Get-FileHash -LiteralPath $env:L2D_CORE -Algorithm SHA256` 本地复核。没有可用的受测版本时，请说明 G12 未测，不用别的组件覆盖正式结果。新增受测版本需要另作兼容性验证。

[原生复核器](../lib/native.mjs) 将三个 DLL 路径写入临时 C# 副本并调用编译器。运行包只提供模型、纹理和描述数据。使用原浅底轨迹检查模型，并用同一机位的黑底和白底默认帧恢复透明图。校验内容包括模型摘要、关键参数、网格翻转或塌缩、不同底色下的一致性以及同位画面对照。执行失败时优先核对报告中的变量名、编译错误或驱动错误。

这一步仅覆盖给定轨迹和模型文件。真人追踪、动作表现以及原画被遮挡部分的造型，需要另行检查。参见[操作手册](../manual/自动验收操作.md)和[视觉验收](../manual/视觉验收.md)。
