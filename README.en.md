# Sidebar file annotations

[![npm](https://img.shields.io/npm/v/dsh-preview-annotate?color=2b7fff&label=npm)](https://www.npmjs.com/package/dsh-preview-annotate) · [简体中文](https://github.com/superltmajor-pixel/dsh-preview-annotate#readme)

Quote text, mark visual regions for edits, and see the latest request for the file you are previewing in the DeepSeek Harness sidebar.

## Install

If the plugin stopped loading with DSH 0.3.0-rc.5, update to 0.3.13 or later and enable it again. Version 0.3.13 declares `0.2.2-rc.5 || ^0.3.0-rc.4`. Install `dsh-preview-annotate` from npm in Plugin Manager, or use the desktop profile from the command line.

```sh
dsh plugin --profile desktop add dsh-preview-annotate
```

Disable any earlier copy of this plugin before enabling this package to avoid duplicate controls.

## Use

- **Quote text.** Select text in a file preview and choose the quote action. The composer shows the selected text and sends it with the file reference.
- **Request a change.** Choose the change request action in the preview toolbar, click a visual element or drag a rectangle, and add your note to the draft. Send it manually. For workspace files, the chat card shows a link that opens the preview, an available crop, and your note. The agent also receives location details.
- **Follow the latest request.** In a fullscreen preview, the floating composer rests as a compact capsule with only the add and send actions; permissions, model, microphone, context meter, and an empty dock are hidden. It shows the latest tracked request for the current file. Expand the status row for progress and replies. Direct and nested PTC questions show a waiting state, and questions with a host call ID offer a button to view the question; legacy blocking questions without a call ID only report waiting and are answered in the native composer panel. Clicking blank preview space steps the capsule down: first into a slim toolbar strip, then into a small conversation icon in the bottom-right corner, keeping the draft and attachments. Click the strip to expand and focus the editor again, or the icon to restore the capsule; using add or send reopens it too. Clicking blank space closes an expanded activity section first. Changing files switches the activity to the newly viewed file.

## Scope

The plugin works in official DSH file previews. It uses rendered PDF, supported Office preview, or image pixels for crops. Sandboxed HTML supports region coordinates. Thumbnails are stored in the current browser under the current address, including its port. Activity uses the conversation history loaded by DSH. `sidebar.right.tab.document.actions` is mounted only in official file previews; in DSH 0.3.0-rc.4, Browser tabs do not mount the change-request action and a request card cannot return to such a tab. Browser tabs and external sites are outside this entry point. HTTP(S) addresses in old or forwarded requests are not turned into workspace file links; quote attribution and activity lookup keep the URL as written.

Run `npm test` from the source package for registration, waiting-question state, and focused regression checks. Verified in the DeepSeek Harness 0.3.0-rc.4 desktop app: text quotes insert into the native composer, and the new-conversation title and workspace/mode controls stay hidden behind a fullscreen sidebar preview.

[![](https://img.shields.io/badge/powered_by-dsh-4D6BFE?style=flat-square&logo=deepseek&logoColor=white)](https://github.com/deepseek-ai/deepseek-harness)
