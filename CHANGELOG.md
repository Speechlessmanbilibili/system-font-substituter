# 更新日志

根据 Git 提交、版本标签及 GitHub Release 记录整理。版本标题链接到对应 Release，日期采用首次发布时的北京时间；同版本安装包的后续更新另行标注日期。

## [v2.3.6](https://github.com/Speechlessmanbilibili/system-font-substituter/releases/tag/v2.3.6)（2026-12-30）

- 内置无条件保护 MathML（`<math>` 命名空间）、KaTeX 与 MathJax 公式容器，以及 `math` 通用字体族、`Cambria Math` 等常见数学公式字体，避免普通模式与强制替换站点破坏公式排版。
- 内置无条件保护 `emoji` 通用字体族及各平台 Emoji 字体、纯符号与乐谱和条形码字体，以及国际音标（IPA）与古文字专用字体。
- 扩展“保护代码字体”范围，纳入 `<tt>`、`<xmp>`、`<listing>`、`<plaintext>`、常见网页代码编辑器与终端容器（Monaco、CodeMirror、Ace、xterm.js），以及 `monospace`、`ui-monospace` 和常见编程等宽字体，并同步更新设置页说明文案。
- 扩充“保护图标字体”对 `Google Symbols`、`Material Symbols`、`Segoe Fluent Icons`、`Segoe MDL2 Assets`、`iconfont`、`anticon`、`codicon` 等高频图标库的识别，并改为仅按首选字体匹配图标家族，避免正文末尾回退链触发误保护。
- 强制站点零采样快路径在静态扫描中纳入受保护首选字体、`font` 简写（含 `var()` 待替换简写与 `clamp()`、`calc()` 表达式）及 CSS 嵌套声明，常规页面继续保持零采样，命中受保护声明或动态变更时自动退出快路径并准确采样保护。

## [v2.3.5](https://github.com/Speechlessmanbilibili/system-font-substituter/releases/tag/v2.3.5)（2026-10-28）

- 启用新的扩展公钥与 ID：`doefliheofmpeflkdhphilngfnkjbnad`，后续版本沿用此身份。
- 本版作为新扩展安装，配置需重新填写；安装前停用旧版，配置完成后刷新网页。
- README 补充独立私有密钥仓库 `font-extension-signing-keys` 的说明与链接。

## [v2.3.4](https://github.com/Speechlessmanbilibili/system-font-substituter/releases/tag/v2.3.4)（2026-10-24）

- 统一源码、配置与文档的 LF 换行，通过 `.gitattributes` 和 `.editorconfig` 固定 Git 检出与编辑器保存格式。

## [v2.3.3](https://github.com/Speechlessmanbilibili/system-font-substituter/releases/tag/v2.3.3)（2026-10-20）

- 支持超过 32 个前置标点范围字体，继续按原正文首选字体判断替换与保护。
- 设置页、弹窗与重置统一在原生锁内更新配置，复用未修改的 CSS 分块。
- 跨域样式读取仅针对浏览器安全异常进入后备采样。

## [v2.3.2](https://github.com/Speechlessmanbilibili/system-font-substituter/releases/tag/v2.3.2)（2026-10-20）

- 弹窗全局开关与设置页共用写入锁，保留并发保存的独立修改。
- 字体选择器允许添加名称互为子字符串的字体。
- 跨域样式读取严格识别 CSS 媒体类型。
- 合并设置页详情动画与界面工具。

## [v2.3.1](https://github.com/Speechlessmanbilibili/system-font-substituter/releases/tag/v2.3.1)（2026-10-19）

- 保存设置时合并其他窗口的新配置，保留保存期间的新草稿。
- 工具栏弹窗按实际默认端口编辑原规则，全局开关仅更新对应字段。
- 较大站点规则采用 `siteRules#` 分块保存，未变化的全局及本站 CSS 复用原分块。
- 字体声明依赖聚焦、悬停、勾选等状态时，按状态变化重新判断字体。

## [v2.3.0](https://github.com/Speechlessmanbilibili/system-font-substituter/releases/tag/v2.3.0)（2026-10-18）

- 将设置页重构为三栏工作台：固定应用栏、章节目录、常驻试样与分区设置，统一开关、按钮、站点规则和保存状态。
- 重新设计站点规则与 CSS 子页，保留草稿、返回定位和撤销删除。
- 添加工具栏弹窗，可直接切换全局替换、当前站点的沿用全局、强制替换或关闭覆盖。
- 添加本机字体选择器，按名称搜索并追加带引号的字体族；新增 `fontSettings` 权限。
- 使用 `unicode-range` 分离中西文字体，中文引号、破折号与省略号由中文字体排，西文与数字仍用西文字体。
- 界面文案改用 `text-autospace`，移除中西文之间的手动空格；最低支持 Chrome 120。
- 适配明暗主题、窄屏、强制色彩与减少动效偏好。

## [v2.2.0](https://github.com/Speechlessmanbilibili/system-font-substituter/releases/tag/v2.2.0)（2026-10-15）

- 重构设置页为书页式布局，使用纸色、衬线标题、朱砂控件与章节目录，适配明暗主题和窄屏。
- 重新设计试排区、站点条目、自绘下拉菜单、CSS 编辑子页和保存栏，保留草稿与返回定位。
- 将代码编辑区的首选字体调整为 `Consolas`，保留菜单与折叠内容的过渡动画。
- 更新扩展图标、页面标识和标签页图标，统一为字体书籍印记。

## [v2.1.9](https://github.com/Speechlessmanbilibili/system-font-substituter/releases/tag/v2.1.9)（2026-10-08）

- 兼容共用标点字体替换的多个标点范围字体，按其后的正文首选字体进行名单与保护判断。
- 在标点后备字体配置变化后更新识别与快照，保留未注册及全字符同名字体的原判断。

## [v2.1.8](https://github.com/Speechlessmanbilibili/system-font-substituter/releases/tag/v2.1.8)（2026-10-06）

- 在网站移除扩展样式或替换 `head` 后恢复已启用的自定义 CSS，保持普通样式与自定义样式的顺序。
- 跟踪字体及相关变量中的 `attr()` 属性依赖，支持原有元素、后来添加的内联声明与新增子树，保留无关属性过滤。
- 保留 SVG 属性名大小写，更新字体变化后的保护快照。
- 与共用标点字体替换同时启用时，按专用标点字体之后的正文首选字体判断名单；分别开关两个扩展时同步更新标记和字体快照。
- 识别跨域 CSS 中转义的 `@import` 声明，保留导入字体的真实采样，修复设计字体误替换。
- 向 `about:blank`、`srcdoc`、`blob` 和 `data` 框架注入，按创建来源匹配站点域名与端口规则，保留普通跨站框架的独立匹配。
- 在 `document.open/write` 重写或替换页面根元素后恢复扫描及输入、拖选、媒体和样式加载监听，取消旧页面任务。
- 按 BOM、HTTP charset、`@charset` 和引用页面编码读取跨域 CSS，保留中文字体名与变量；按 URL 和规范化编码合并请求。
- 校验站点域名中的通配符，保留标准通配前缀的匹配行为。

## [v2.1.7](https://github.com/Speechlessmanbilibili/system-font-substituter/releases/tag/v2.1.7)（2026-10-06）

- 识别中文、转义及大小写敏感的字体变量名，支持 `var()` 函数的大写、转义、注释和嵌套回退写法。
- 跟踪初始及新增元素的内联字体变量，引用关系改变时更新依赖图和相关样式规则，保留循环终止与无关布局变量过滤。

## [v2.1.6](https://github.com/Speechlessmanbilibili/system-font-substituter/releases/tag/v2.1.6)（2026-10-06）

- 区分属性选择器运算符、引号内容与真实关系和状态条件，保留静态字体规则缓存，减少重复采样及无关属性变化引起的整页检查。
- 对单个转义类名或 ID 按解码后的名称精确索引，减少字体规则的重复匹配；复合选择器继续使用浏览器判断。
- 直接过滤没有字体声明的内联布局样式，减少位置、尺寸和透明度更新时的临时元素创建与 CSS 解析。
- 在强制站点使用自定义 CSS、保留原生连字并关闭图标保护时直接应用替换标记，省去原字体采样；保护及连字设置变化后恢复对应判断。
- 按元素类名、ID 和标签筛选字体规则，将祖先条件、复合选择器和逗号列表纳入候选筛选，优先选择出现较少的必要条件，减少通用标签及类名前缀造成的重复匹配；保留复合选择器和怪异模式的浏览器判断。
- 将小分支字体变化、移动和移除引起的继承缓存失效限定在对应分支，保留未变化区域的缓存，并限制大分支清理开销。
- 合并同批字符写入和纯文字节点替换的最终检查，省去截取长文本的非空判断，减少百万字符文本更新时的重复读取。
- 在增量扫描中复用共同祖先的覆盖结果，减少深层区域多个兄弟节点同时变化时的重复路径遍历。
- 比较当前页面实际生效的配置，省去其他站点规则修改及相同 CSS 重新分块引起的整页扫描，保留已有延迟任务与新分块的正文更新检测。
- 在同批兄弟元素之间共享代码保护、图形保护和自动方向的祖先查询，每个方向区域只检查一次实际方向，减少长页面及深层 DOM 的重复查找。
- 相同原字体共享名单判断、连字声明和保护样式，减少长页面及大量 OpenType 特性下的重复生成。
- 使用游标消耗分片队列，及时释放已处理节点，并跳过已移除节点，缩短视频播放期间大段内容移除后新文字的等待。
- 将完整祖先路径字符串改为有容量上限的继承上下文编号，使用迭代方式处理深层 DOM，并复用每批采样的媒体条件。
- 按依赖图分析字体相关 CSS 变量，减少多层变量反复遍历全部样式声明的开销。
- 批量新增主要内容时合并兄弟节点收集，直接处理叶子节点文字，减少菜单和大型页面更新时的 DOM 查询与遍历器创建。
- 补齐初次整页扫描中的空输入框、按钮和可编辑区域；补充字体属性、控件类型、媒体条件、容器条件及关系选择器变化的重检。
- 为跨域 CSS 读取增加有容量和超时限制的等待队列，保持最多 32 个并发读取，避免同时加载较多样式表时丢弃后续请求。
- 批量初始化站点规则后统一挂入设置页，复用规则字段引用，并延后屏外规则的排版，减少大量规则加载、编辑和保存的开销。
- 按版本归档四轮性能报告、完整样本与比较基线，按运行时间保存新报告，支持长期查阅与复现。

## [v2.1.5](https://github.com/Speechlessmanbilibili/system-font-substituter/releases/tag/v2.1.5)（2026-10-05）

- 视频播放期间合并动画属性与弹幕变化引起的字体检查，放到浏览器空闲时段处理，并缩小每批采样量，减少停用自定义 CSS 造成的播放干扰。
- 视频暂停或结束后恢复普通扫描调度；禁用或重新加载配置时取消尚未执行的播放检查。
- 补充整段子树新增、移除时的样式表检测，保留动态字体规则的重新判断。
- 通过原生媒体事件跟踪播放状态，省去字体任务调度时反复查询全页视频；移除最后一个播放视频后及时恢复普通调度。
- 自定义 CSS 模式下跳过受保护 SVG 动画属性引起的重复遍历，保留 SVG 内样式表和结构变化的检测。
- 合并多张跨域样式表读取完成后的整页补扫，减少加载期间的重复采样。
- 排除图标等伪元素字体规则对宿主元素的无关依赖，减少播放器控件、搜索栏切换状态时的重复子树遍历，保留混合选择器列表中的实际字体规则。

## [v2.1.4](https://github.com/Speechlessmanbilibili/system-font-substituter/releases/tag/v2.1.4)（2026-10-05）

- 减少流式回答更新时的字体重检：已有非空文字的修改或文本节点替换复用采样结果，保留字体属性、结构、语言与自动文字方向变化的重检。
- 合并同一帧多个独立区域的字体采样，减少反复停用扩展样式表造成的全页样式重算。
- 跳过同值属性和标记写入，减少重复样式生成；自定义 CSS 接管时省去未使用的原样式快照。
- 避免字体已加载时再次整页补扫，并补充样式表关系变化的检测。
- 根据网站的字体声明及 CSS 变量依赖筛选属性变化，避免悬停类名、输入框高度、位置和布局变量变化触发字体扫描。
- 缓存相同字体规则及继承路径的原始样式快照，让重复出现的菜单和弹层文字复用采样，减少停用全页自定义 CSS 造成的样式重算。
- 增加跨域 CSS 的后台读取与本地分析；读取失败或字体来源无法确定时保留完整采样。
- 保留真实字体变化、保护规则、语言和自动文字方向变化的重新判断。
- 复用自动文字方向未变化的字体判断，避免在富文本编辑框内逐字停用全页样式表；实际方向改变时重新检查整个区域。
- 将连续输入期间的新节点、属性和样式表重检延后至停顿后合并处理，输入法组词期间暂停扫描，组词结束或失焦后恢复。
- 合并同一元素属性的密集写入，减少输入期间反复分析字体依赖和遍历子树。
- 补充 textarea 值变化引起的自动方向重检，并在禁用或重新加载配置时取消旧的延迟任务。
- 拖动文字选区时暂停字体扫描，松开鼠标后合并重检；指针取消、窗口失焦或返回窗口时恢复调度。
- 跳过注释节点变动造成的扫描，保留新增节点的祖先匹配缓存，移动已有节点时重建继承路径。
- 自定义 CSS 接管时，省去对已由元素结构或类名确定受保护的代码、图标等元素的字体采样。
- 从 Apple UI Mix 模板移除 Hiragino Sans、Apple SD Gothic Neo 与霞鹜新晰黑回退项，同步更新内置模板和独立 CSS 文件。

## [v2.1.2](https://github.com/Speechlessmanbilibili/system-font-substituter/releases/tag/v2.1.2)（2026-10-04）

- 重做站点规则条目，常驻显示 Auto Spacing、自定义 CSS 和连字程度，将代码保护、图标保护与站点字体收进“其他设置”。
- 新增“沿用全局策略”站点行为，并作为新条目的默认选项；继承设置显示当前全局值，关闭覆盖时保留原配置。
- 新增本站 CSS 编辑子界面，支持替换全局内容、复制全局内容、保留草稿及分块保存；显式空内容不回退至全局 CSS。
- 将连字设置扩展为“保持网站设置 / 关闭可选连字 / 标准连字 / 扩展连字”四档，保留其他 OpenType 特性与旧配置兼容。
- 将原生下拉框替换为自绘菜单，支持浅色/深色主题、键盘操作、窄屏定位及展开过渡动画。
- 为“工作方式”和“域名匹配与规则优先级”加入展开/收起动画，并尊重系统减少动态效果的设置。
- 增加站点删除撤销和字段错误提示，修正未保存状态判断，统一示例域名为 `example.com`。
- 修复 ZIP 本地文件头中的反斜杠路径，统一文件头与中央目录的文件名，解决 Edge 拖入安装失败。
- 整理 CSS 注释并统一中文表述与标点，同步内置模板和独立 CSS 文件。
- 新增本更新日志，集中维护历史版本记录。

## [v2.1.1](https://github.com/Speechlessmanbilibili/system-font-substituter/releases/tag/v2.1.1)（2026-10-04）

- 修复站点规则忽略端口的问题，支持默认端口、IPv6 和国际化域名，并优先采用更具体的主机及端口规则。
- 统一设置页与内容脚本的默认配置，保留 OpenAI Sans/SC。
- 修复空 CSS 恢复模板、保存失败丢失旧内容及新旧分块混合的问题，按序列化字节分块并一次发布内容引用。
- 修复已替换祖先污染动态节点与后续扫描的字体判断，以及字体变化后标记未更新的问题。
- 修复代码、图标、SVG 与独立设计字体被继承样式影响的问题，让连字与 Auto Spacing 作用于直接标记。
- 修复禁用后残留扫描、网站内联属性被删除、异步样式表漏检和设置页保存竞争。
- 补齐双语文案，保留恢复 CSS 按钮图标，并按平台显示保存快捷键。
- 新增构建脚本，将版本 ZIP 同步至系统下载目录。

## [v2.1.0](https://github.com/Speechlessmanbilibili/system-font-substituter/releases/tag/v2.1.0)（2026-09-07）

- 重构设置页，统一浅色/深色主题、卡片、圆角与阴影。
- 新增可编辑字体预览，提供排版预设和四档字重切换。
- 将保护与排版规则改为卡片网格，新增站点规则空状态和 CSS 编辑区域。
- 新增悬浮保存栏、未保存提示与 `Ctrl+S` / `Cmd+S` 快捷键。

### 2026-10-04 安装包更新

- 将保护与排版规则卡片改为纵向全宽列表，允许说明文字换行，修复不同窗口宽度下的水平溢出。

## [v2.0.3](https://github.com/Speechlessmanbilibili/system-font-substituter/releases/tag/v2.0.3)（2026-09-06）

- 将全局回退链的苹方港繁变体改为 PingFang UI HK/TC/MO。
- 将日文与韩文回退字体分别改为 Hiragino Sans 和 Apple SD Gothic Neo。

## [v2.0.2](https://github.com/Speechlessmanbilibili/system-font-substituter/releases/tag/v2.0.2)（2026-09-06）

- 将西文段改为 SF Pro Text 静态套件，避免光学尺寸自动切换带来的窄紧观感。
- 移除 v2.0.1 的 JavaScript 逐元素光学尺寸映射。

## [v2.0.1](https://github.com/Speechlessmanbilibili/system-font-substituter/releases/tag/v2.0.1)（2026-09-06）

- 将自定义 CSS 改为检测命中后注入，保留未命中网页的原有字体设置。
- 将站点强制覆盖升级为站点特殊规则，新增“关闭覆盖”动作。
- 按 CSS 字号逐元素设置光学尺寸，以改善高缩放下的西文字形。

## [v2.0.0](https://github.com/Speechlessmanbilibili/system-font-substituter/releases/tag/v2.0.0)（2026-09-06）

- 更新 Apple UI Mix 模板，适配 SF Pro 与 PingFang UI SC 变量字体。
- 将字体权重映射简化为两段，移除静态字体时代的兼容规则。
- 保留共有标点、带圈数字与私用区字符的 Unicode 范围分配。

## [v1.9.1](https://github.com/Speechlessmanbilibili/system-font-substituter/releases/tag/v1.9.1)（2026-09-05）

- 让非空自定义 CSS 接管替换字体链，关闭时恢复普通替换。
- 扩展模板选择器至已标记元素与占位文字，并归一字体变体设置。
- 修复苹方 Regular 的本机字体匹配，补充全名、PostScript 名及高字重回退。
- 精简模板回退链，移除网站专用兼容段。
- 将自定义 CSS 改为分块存储，兼容旧版单键内容。

## [v1.9.0](https://github.com/Speechlessmanbilibili/system-font-substituter/releases/tag/v1.9.0)（2026-09-05）

- 新增自定义 CSS 注入与 Apple UI Mix 模板，并提供独立 CSS 文件。
- 将自定义 CSS 放在扩展样式之后，优先应用其排版规则。
- 为站点规则增加代码保护、图标保护、连字、Auto Spacing 与自定义 CSS 的三态覆盖。
- 将默认替换字体改为 Em Dash Bridge、HarmonyOS Sans SC、Noto Sans SC 与霞鹜新晰黑。

## [v1.8.0](https://github.com/Speechlessmanbilibili/system-font-substituter/releases/tag/v1.8.0)（2026-08-29）

- 新增全局 Auto Spacing 开关，对已替换文字应用 `text-autospace: normal`。
- 新增站点独立 Auto Spacing 开关。
- 将简体中文文案中的全角斜线统一为半角 `/`。

## [v1.7.2](https://github.com/Speechlessmanbilibili/system-font-substituter/releases/tag/v1.7.2)（2026-08-26）

- 将替换规则扩展至 `::placeholder`，覆盖声明独立字体的占位文字。
- 将空 `contenteditable` 区域纳入扫描范围。

## [v1.7.1](https://github.com/Speechlessmanbilibili/system-font-substituter/releases/tag/v1.7.1)（2026-08-26）

- 修复字体加载后补扫造成的整页字体闪回与持续卡顿，保留已替换标记。
- 限制扩展样式表重新排序的频率，减少动态样式引发的级联重算。

## [v1.7.0](https://github.com/Speechlessmanbilibili/system-font-substituter/releases/tag/v1.7.0)（2026-08-26）

- 新增站点强制覆盖与站点专属字体配置。
- 提高替换规则的优先级，并在动态样式插入后维护声明顺序。
- 将大页面扫描改为分帧处理，为增量扫描增加祖先去重。
- 在没有 WebFont 的页面跳过字体加载后的整页补扫。

## [v1.6.1](https://github.com/Speechlessmanbilibili/system-font-substituter/releases/tag/v1.6.1)（2026-08-26）

- 减少大型动态网页的运行开销，缩小扫描范围并取消全站属性监听。
- 将标准连字改为已替换区域的纯 CSS 规则，保留两阶段字体判断。
- 增加扩展图标、英文/简体中文 Manifest 本地化与公开隐私政策。

## [v1.5.5](https://github.com/Speechlessmanbilibili/system-font-substituter/releases/tag/v1.5.5)（2026-08-24）

- 回退会导致动态页面卡顿的标记暂停与周期校正逻辑。
- 恢复两阶段扫描，将连字补强改为已替换区域及其后代的纯 CSS 规则。
- 移除周期性整页遍历。

## [v1.5.2](https://github.com/Speechlessmanbilibili/system-font-substituter/releases/tag/v1.5.2)（2026-08-24）

- 改用可恢复的内联 `!important` 强制开启目标元素的标准连字。
- 保留其他 OpenType 特性，并在动态样式变化后重新应用连字规则。

## [v1.5.1](https://github.com/Speechlessmanbilibili/system-font-substituter/releases/tag/v1.5.1)（2026-08-24）

- 增加默认关闭的标准连字开关，仅对已替换元素生效。
- 在 Manifest 中加入固定公钥，使扩展 ID 不随解压目录变化。

## [v1.4.0](https://github.com/Speechlessmanbilibili/system-font-substituter/releases/tag/v1.4.0)（2026-08-24）

- 发布首个公开版本，按首选字体名单替换常见西文与简体中文系统/UI 字体。
- 配置 CJK Punct Bridge、Hanken Grotesk 与 HarmonyOS Sans SC 默认字体链。
- 增加代码与图标字体保护，以及支持深色模式的中文/英文设置页。
