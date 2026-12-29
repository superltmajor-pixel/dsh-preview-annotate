# Changelog

## 0.3.14 — 2026-12-29

- 兼容 DeepSeek Harness 0.4.0-rc.1 和 0.4.0-rc.2，兼容范围改为 `^0.4.0-rc.1`；文件定位与资源地址支持执行主机 `hostId`。
- 修复滚动或缩放预览时丢失未提交批注文字、提交中静默取消、同一条消息对同一文件的多处批注未合并展示的问题。
- 修复点击「请求修改」收起时清空未提交批注、中文输入法组字时 Esc 误取消、提交期间 Esc 中断写入、提交时预览尺寸变化导致写入失败却没有明确提示的问题。
- 批注草稿、活动记录、文字引用归属和请求卡片回跳链接按 `hostId` 隔离，回跳地址携带 `?host=`。
- 切换文件、会话或执行主机后，引用按钮会重新核对选区归属，避免把旧文件的文字写入当前草稿或剪贴板。
- 更新插件图标为固定配色的 36×36 自包含 SVG，修复深色主题下不可见。
- 许可证改为 MIT + NO CLAUDE License（MITNC-1.0）；此前已按 MIT 发布的版本仍为 MIT。

## 0.3.13 — 2026-12-23

- 修复 DSH 0.3.0-rc.5 拒绝加载的问题。兼容范围改为 `0.2.2-rc.5 || ^0.3.0-rc.4`。
- 流式回复和工具输出更新时，跳过与全屏侧栏布局无关的同步。切换标签、挂载输入框和移除面板仍会更新布局。

## 0.3.12 — 2026-12-21

- 预览模式的输入框改为紧凑的悬浮胶囊，只保留加号和发送按钮，隐藏权限、模型、麦克风、活动环和空的活动区；点击预览空白分两档收起：先收成只露工具栏的细条，再缩为右下角的小会话图标，草稿与附件保留。点细条重新展开并聚焦输入框，点图标恢复胶囊，加号和发送仍可用。有文件活动时在胶囊下方保留活动条。
- 预览加载完成后重新检测「请求修改」入口。
- 隔离 HTML 预览支持 Esc 退出框选。在预览上滚动滚轮先取消框选，其他区域滚动保留填写内容。
- 全屏主聊天隐藏浮动预览，切回文件后恢复。浮动预览也参与当前文件识别。
- 修复在右侧栏全屏预览中，新会话的标题与工作区、模式选择透出到文件上方的问题。
- 兼容 DeepSeek Harness 0.3.0-rc.4，同时保留对 0.2.2-rc.5 的支持。
- 修复默认 `ask_user_question` 与 PTC 嵌套提问在展开预览活动条中不显示「等待你回应」的问题；带 `callId` 的直接提问和 PTC 子调用会显示「查看问题」，旧式无 `callId` 的阻塞提问只显示等待状态，继续由原生输入框面板作答。
- 明确网址预览边界：0.3.0-rc.4 的 Browser 标签页不挂载文件预览的「请求修改」入口，请求卡片也不能回到该标签页；旧消息或转发请求中的 http(s) 地址不再被拼成工作区文件链接。0.3.11 条目中的「网址型预览」不表示原生 Browser 标签页受支持；只有宿主在文件预览中提供可定位路径时，定位逻辑才适用。文字引用的网址出处和活动定位保持不变。

## 0.3.11 — 2026-12-09

- 收起输入框的过渡被浏览器取消（`transitioncancel`）或输入框节点被宿主替换时立即复位动画状态，不再卡在「动画中」无法继续点按。
- 两个实例共用一张样式表时改用引用计数，先卸载的实例不再删掉仍在使用的样式。
- 网址型预览（没有本地路径）的「请求修改」改用预览自带路径，不再写入「文件：undefined」，活动区定位和打开文件恢复正常。
- 多列或浮动的工具条布局下会话标签优先取主列，不再挂到错误的列。
- 超过 4000 字的选区截断不再切断表情等代理对字符。
- 控制器在多次挂载间交接时改用节点存活和已选文件集合判断，不再因节点引用变化丢失展开/收起状态。

## 0.3.10 — 2026-12-05

First public release of Sidebar file annotations for DeepSeek Harness 0.2.2-rc.5.

- Quote text with its source, request changes with a visual selection, and keep the file preview open while following the latest request.
- Use the rendered PDF canvas for selection coordinates at different zoom levels.
- Share progress among requests handled in the same agent step and distinguish paths containing regular and non-breaking spaces.
- Keep preview controls independent of click-to-collapse behavior and finish pointer and animation cleanup when an interaction is interrupted.
