# Sidebar file annotations

[![npm](https://img.shields.io/npm/v/dsh-preview-annotate?color=2b7fff&label=npm)](https://www.npmjs.com/package/dsh-preview-annotate) · [简体中文](https://github.com/superltmajor-pixel/dsh-preview-annotate#readme)

Quote text, mark visual regions for edits, and see the latest request for the file you are previewing in the DeepSeek Harness sidebar.

## Install

Supports DSH `^0.4.0-rc.1`, including **0.4.0-rc.2**. For DSH 0.3.0-rc.5, install `dsh-preview-annotate@0.3.13`.

Scrolling or resizing the preview keeps unsent annotation text (reselect to apply it); text is cleared after submission or pressing Esc. Multiple edits to the same file in one message are all shown in the activity view. Install `dsh-preview-annotate` from npm in Plugin Manager, or use the desktop profile from the command line.

```sh
dsh plugin --profile desktop add dsh-preview-annotate
```

Disable any earlier copy of this plugin before enabling this package to avoid duplicate controls.

## Use

- **Quote text.** Select text in a file preview and choose the quote action. The composer shows the selected text and sends it with the file reference.
- **Request a change.** Choose the change request action in the preview toolbar, click a visual element or drag a rectangle, and add your note to the draft. Send it manually. For workspace files, the chat card shows a link that opens the preview, an available crop, and your note. The agent also receives location details.
- **Follow the latest request.** In a fullscreen preview, the floating composer rests as a compact capsule with only the add and send actions; permissions, model, microphone, context meter, and an empty dock are hidden. It shows the latest tracked request for the current file. Expand the status row for progress and replies. Direct and nested PTC questions show a waiting state, and questions with a host call ID offer a button to view the question; legacy blocking questions without a call ID only report waiting and are answered in the native composer panel. Clicking blank preview space steps the capsule down: first into a slim toolbar strip, then into a small conversation icon in the bottom-right corner, keeping the draft and attachments. Click the strip to expand and focus the editor again, or the icon to restore the capsule; using add or send reopens it too. Clicking blank space closes an expanded activity section first. Changing files switches the activity to the newly viewed file.

## Scope

The plugin works in official DSH file previews. It uses rendered PDF, supported Office preview, or image pixels for crops. Sandboxed HTML supports region coordinates. Thumbnails are stored in the current browser under the current address, including its port. Activity uses the conversation history loaded by DSH. `sidebar.right.tab.document.actions` is mounted only in official file previews; native Browser tabs do not mount the change-request action and a request card cannot return to such a tab. Browser tabs and external sites are outside this entry point. HTTP(S) addresses in old or forwarded requests are not turned into workspace file links; quote attribution and activity lookup keep the URL as written.

Run `npm test` from the source package for registration, waiting-question state, quote and card rendering, annotation draft preservation, IME Escape handling, resize-during-submit failures and host-isolated drafts and links. DSH 0.4.0-rc.2 has package regressions and runtime compatibility checks, while real desktop interaction and remote-host scenarios remain to be tested.

## License

Starting with 0.3.14, this package is licensed under the [MIT + NO CLAUDE License (MITNC-1.0)](LICENSE). In addition to the MIT-style terms, it excludes Anthropic, PBC, its affiliates and Claude products/services from using the Work; commercial use by non-excluded parties is allowed. It is source-available and not an OSI-approved open-source license. Versions already released under MIT remain MIT.

[![](https://img.shields.io/badge/powered_by-dsh-4D6BFE?style=flat-square&logo=deepseek&logoColor=white)](https://github.com/deepseek-ai/deepseek-harness)
