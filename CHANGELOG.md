# Changelog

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
