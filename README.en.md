# Sidebar file annotations

[简体中文](https://github.com/superltmajor-pixel/dsh-preview-annotate#readme)

Quote text, mark visual regions for edits, and see the latest request for the file you are previewing in the DeepSeek Harness sidebar.

## Install

This release targets the Web interface in **DeepSeek Harness 0.2.2-rc.5**, including the desktop app. Install `dsh-preview-annotate` from npm in Plugin Manager, or use the desktop profile from the command line.

```sh
dsh plugin --profile desktop add dsh-preview-annotate
```

If you use the local `@local/dsh-annotate` build, disable it before enabling this package to avoid duplicate controls.

## Use

- **Quote text.** Select text in a file preview and choose the quote action. The composer shows the selected text and sends it with the file reference.
- **Request a change.** Choose the change request action in the preview toolbar, click a visual element or drag a rectangle, and add your note to the draft. Send it manually. The chat card shows a file link, an available crop, and your note. The agent also receives location details.
- **Follow the latest request.** In a fullscreen preview, the floating composer shows the latest tracked request for the current file. Expand the status row for progress and replies. Changing files switches the activity to the newly viewed file.

## Scope

The plugin works in official DSH file previews. It uses rendered PDF, supported Office preview, or image pixels for crops. Sandboxed HTML supports region coordinates. Thumbnails are stored in the current browser under the current address, including its port. Activity uses the conversation history loaded by DSH.

Run `npm test` from the source package for registration and focused regression checks. The full signed-in desktop interaction has yet to be verified with the public build.
