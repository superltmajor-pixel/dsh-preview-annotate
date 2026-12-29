// Send text quotes and visual change requests from the file preview to the draft.
//
// The official preview owns file IO, paging, rendering and errors. Both
// actions use native inputActions. The expanded sidebar reuses the main chat
// and composer in place, keeping the preview's tab and scroll state alive.
window.__ModuleLoader__.load({
  id: 'dsh-preview-annotate',
  factory(require) {
    'use strict';
    const React = require('react');
    const h = React.createElement;
    // Shared across every mounted instance of this plugin in the page.
    const annotateStyleRefs = new WeakMap();

    const ENTRY_ID = 'local-annotate-quote';
    const SLOT = 'sidebar.right.tab.document.actions';
    // Keep very large selections from flooding the composer.
    const MAX_QUOTE = 4000;
    const DRAFT_ADDED = 'ann-preview-draft-added';
    const REQUEST_OPENED = 'ann-request-file-opened';
    const REQUEST_NODE = 'local-annotate-change-request';

    const CSS = `
.ann-change-button,.ann-change-form button{
  border:1px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-sm,6px);
  background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);
  padding:4px 8px;font:inherit;font-size:12px;white-space:nowrap;cursor:pointer;
}
.ann-change-button:hover,.ann-change-form button:hover{background:var(--dsw-alias-bg-layer-2)}
.ann-change-button[aria-pressed=true]{border-color:var(--dsw-alias-brand-primary)}
.ann-change-layer{position:fixed;z-index:2147483000;cursor:crosshair;touch-action:none;user-select:none}
.ann-change-hint{
  position:absolute;left:50%;top:8px;transform:translateX(-50%);pointer-events:none;
  white-space:nowrap;border-radius:6px;padding:5px 9px;font-size:12px;
  background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);
}
.ann-change-box{
  position:fixed;box-sizing:border-box;z-index:2147483000;pointer-events:none;
  border:2px solid #fff;
  box-shadow:0 0 0 2px #111;
  background:rgb(0 0 0 / 8%);
}
.ann-change-form{
  position:fixed;z-index:2147483001;box-sizing:border-box;width:min(320px,calc(100vw - 16px));
  display:grid;gap:8px;padding:10px;border-radius:8px;border:1px solid var(--dsw-alias-border-l2);
  box-shadow:0 6px 18px #0004;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);
  font-size:12px;
}
.ann-change-form textarea{box-sizing:border-box;width:100%;min-height:65px;resize:vertical;font:inherit;
  padding:7px;border:1px solid var(--dsw-alias-border-l2);border-radius:6px;
  color:inherit;background:var(--dsw-alias-bg-layer-2)}
.ann-change-form footer{display:flex;justify-content:space-between;gap:8px}
.ann-change-form button:disabled{opacity:.5;cursor:default}
.ann-change-form button[type=submit]{border-color:var(--dsw-alias-brand-primary)}
.ann-request-card{
  display:inline-grid;vertical-align:top;text-align:start;gap:8px;max-width:100%;min-width:0;
  padding:9px 11px;border:1px solid var(--dsw-alias-border-l2);border-radius:9px;
  background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);
}
.ann-request-file{min-width:0;overflow-wrap:anywhere;font-size:13px;font-weight:600;color:inherit}
.ann-request-file:where(a){text-decoration:underline;text-underline-offset:3px;cursor:pointer}
.ann-request-file:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}
.ann-request-image{display:block;max-width:min(100%,240px);max-height:140px;object-fit:contain;object-position:left;border-radius:5px}
.ann-request-unavailable{color:var(--dsw-alias-label-secondary);font-size:12px;white-space:normal}
.ann-request-note{min-width:0;white-space:pre-wrap;overflow-wrap:anywhere}
.ann-quote-action{
  position:fixed;z-index:2147483000;transform:translateX(-50%);height:30px;
  padding:0 11px;border:1px solid var(--dsw-alias-border-l1);border-radius:999px;
  background:var(--dsw-alias-bg-overlay,var(--dsw-alias-bg-layer-2));color:var(--dsw-alias-label-primary);
  box-shadow:0 2px 8px #0003;font:inherit;font-size:13px;white-space:nowrap;cursor:pointer;
}
.ann-quote-action:hover{background:var(--dsw-alias-interactive-bg-hover-solid,var(--dsw-alias-bg-layer-2))}
.ann-quote-action:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}
.ann-toast{position:fixed;z-index:2147483001;max-width:320px;padding:6px 10px;border-radius:8px;background:var(--dsw-alias-bg-overlay,var(--dsw-alias-bg-layer-2));border:1px solid var(--dsw-alias-border-l1);box-shadow:0 6px 18px rgba(0,0,0,.24);font-size:12px;color:var(--dsw-alias-label-primary);pointer-events:none}
[data-phase=hero]:has([data-ann-expanded-composer], [data-ann-expanded-chat], .ann-composer-restore){isolation:auto}
/* On an empty conversation the hero headline and workspace row live inside the composer seat.
   When the seat floats over an expanded preview, keep only the composer and its activity dock. */
[data-phase=hero] [data-composer-seat][data-ann-expanded-composer] .an3WzG_composerHero > :not([data-slot="conversation.input.dock"]):not([data-slot="conversation.composer.bar"]){display:none!important}
/* The transcript fade otherwise clips fixed descendants at the original column edge. */
[data-conversation-scroll]:has(> [data-ann-expanded-composer]){mask-image:none!important}
[data-composer-seat][data-ann-expanded-composer]{
  position:fixed!important;z-index:45!important;
  inset:auto var(--ann-frame-right) calc(var(--ann-frame-bottom) + 4px) var(--ann-frame-left)!important;
  width:min(760px,calc(100% - var(--ann-frame-left) - var(--ann-frame-right) - 24px));
  min-height:0!important;margin:0 auto!important;align-items:stretch;
  --dsh-composer-card-max-width:100%;--dsh-composer-side-clearance:0px;
  --dsh-composer-text-max-height:min(336px,35vh);
  background:none!important;pointer-events:none;
}
[data-ann-expanded-composer] :is([data-composer-card], [data-minimalui-todo-owner], [data-composer-dock] > *, button, [role=button], a){pointer-events:auto}
.ann-activity-dock:empty{display:none!important}
.ann-file-activity{
  min-width:0;overflow:hidden;pointer-events:auto;
  color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-layer-2,var(--dsw-alias-bg-base));
  border:1px solid var(--dsw-alias-border-l3);border-radius:var(--dsw-radius-md,10px);
  font:inherit;font-size:13px;line-height:1.45;
}
.ann-file-activity summary{
  display:flex;align-items:center;gap:10px;list-style:none;cursor:pointer;padding:6px 12px;min-height:22px;
}
.ann-file-activity summary::-webkit-details-marker{display:none}
.ann-file-activity summary:hover{background:var(--dsw-alias-interactive-bg-hover)}
.ann-file-activity summary:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:-2px}
.ann-file-activity summary::after{
  content:'';width:6px;height:6px;margin:0 2px 3px auto;border:solid var(--dsw-alias-label-secondary);border-width:0 1px 1px 0;
  transform:rotate(45deg);flex:none;
}
.ann-file-activity[open] summary::after{transform:rotate(225deg);margin-block:3px 0}
.ann-activity-state{display:inline-flex;align-items:center;gap:6px;white-space:nowrap;font-weight:600}
.ann-activity-state::before{content:'';width:6px;height:6px;border-radius:50%;background:var(--dsw-alias-label-tertiary,currentColor)}
.ann-file-activity:is([data-state=running],[data-state=waiting]) .ann-activity-state::before{
  background:var(--dsw-alias-brand-primary,currentColor);
}
.ann-activity-note{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--dsw-alias-label-secondary)}
.ann-file-activity[open] .ann-activity-note{display:none}
.ann-activity-body{max-height:min(350px,38vh);overflow:auto;overscroll-behavior:contain;padding:0 12px 12px}
.ann-activity-request{margin:0;color:var(--dsw-alias-label-secondary);white-space:pre-wrap;overflow-wrap:anywhere}
.ann-activity-main,.ann-activity-earlier{
  margin-top:10px;padding-top:10px;border-top:1px solid var(--dsw-alias-border-l3);
}
.ann-activity-heading{margin:0 0 5px;color:var(--dsw-alias-label-secondary);font-size:12px;font-weight:600}
.ann-activity-prose{max-width:42rem;font-size:14px;line-height:1.65;overflow-wrap:anywhere}
.ann-activity-prose :where(p,ul,ol,pre){margin:0}
.ann-activity-prose > * + *{margin-top:8px}
.ann-activity-prose p{white-space:pre-wrap}
.ann-activity-prose :is(ul,ol){padding-inline-start:1.4em}
.ann-activity-prose li + li{margin-top:3px}
.ann-activity-prose code{font-size:.91em;background:var(--dsw-alias-bg-layer-1);border-radius:4px;padding:1px 4px}
.ann-activity-prose pre{overflow:auto;padding:6px 8px;background:var(--dsw-alias-bg-layer-1);border-radius:6px}
.ann-activity-prose pre code{padding:0;background:none}
.ann-activity-earlier .ann-activity-prose,.ann-activity-tool{color:var(--dsw-alias-label-secondary);font-size:13px}
.ann-activity-tool{margin:8px 0 0;overflow-wrap:anywhere}
.ann-activity-question{
  margin-top:8px;padding:3px 8px;border:1px solid var(--dsw-alias-border-l3);border-radius:var(--dsw-radius-sm,6px);
  background:transparent;color:inherit;font:inherit;cursor:pointer;
}
.ann-activity-question:hover{background:var(--dsw-alias-interactive-bg-hover)}
.ann-activity-question:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}
[data-ann-expanded-composer] [data-composer-card]{
  box-shadow:0 8px 28px color-mix(in srgb,#000 26%,transparent),0 0 0 1px var(--dsw-alias-border-l3);
}
[data-composer-seat][data-ann-minimized-composer]{display:none!important}
/* The floating composer is one rounded box: the draft, attach (+) and send/stop.
   Reading the preview steps it down: first a slim toolbar bar, then the corner icon. */
[data-ann-expanded-composer] .GRgSLq_root{padding-bottom:0}
[data-ann-expanded-composer] .GRgSLq_card[data-composer-card]{
  --ann-bar:36px;--ann-end-space:48px;
  margin-bottom:var(--ann-bar);padding:8px 0;gap:0;border-radius:24px;min-height:48px;
  transition:margin-bottom 170ms cubic-bezier(.25,.7,.3,1),padding 170ms cubic-bezier(.25,.7,.3,1),min-height 170ms cubic-bezier(.25,.7,.3,1),border-radius 170ms ease;
}
[data-ann-expanded-composer] .GRgSLq_card[data-composer-card]:has(.GRgSLq_primary:not([aria-busy])):has(.GRgSLq_primary[aria-busy]){--ann-end-space:84px}
[data-ann-expanded-composer] .GRgSLq_card > [data-input-scroll]{
  display:block!important;margin:0 var(--ann-end-space) 0 48px;transition:none;
}
[data-ann-expanded-composer] .GRgSLq_input{min-height:32px;padding:4px 0}
[data-ann-expanded-composer] .GRgSLq_placeholder{inset:4px 0 auto}
[data-ann-expanded-composer] .GRgSLq_card .GRgSLq_row{
  position:absolute;inset:100% 0 auto;height:var(--ann-bar);min-height:0;
  box-sizing:border-box;flex-wrap:nowrap;padding:4px 6px;gap:6px;
  transition:top 170ms cubic-bezier(.25,.7,.3,1);
}
/* Permission, model, microphone and activity readouts stay out of this compact box. */
[data-ann-expanded-composer] .GRgSLq_tools > :not(.GRgSLq_add):not(:has(> .GRgSLq_add)),
[data-ann-expanded-composer] .GRgSLq_trailing > :not(.GRgSLq_primary):not(:has(> .GRgSLq_primary)){display:none!important}
[data-ann-expanded-composer] .GRgSLq_tools > :is(.GRgSLq_add,:has(> .GRgSLq_add)),
[data-ann-expanded-composer] .GRgSLq_trailing > :is(.GRgSLq_primary,:has(> .GRgSLq_primary)){
  position:absolute;top:-40px;width:32px;height:32px;display:grid;place-items:center;
  transition:top 170ms cubic-bezier(.25,.7,.3,1);
}
[data-ann-expanded-composer] .GRgSLq_tools > :is(.GRgSLq_add,:has(> .GRgSLq_add)){left:8px}
[data-ann-expanded-composer] .GRgSLq_trailing > :is(.GRgSLq_primary,:has(> .GRgSLq_primary)){right:8px}
[data-ann-expanded-composer] .GRgSLq_trailing > :is(.GRgSLq_primary,:has(> .GRgSLq_primary)):has(~ .GRgSLq_primary, ~ * > .GRgSLq_primary){right:44px}
[data-ann-expanded-composer] .GRgSLq_tools .GRgSLq_add,
[data-ann-expanded-composer] .GRgSLq_trailing .GRgSLq_primary{
  background:transparent;color:var(--dsw-alias-label-primary);
}
[data-ann-expanded-composer] .GRgSLq_tools .GRgSLq_add:is(:hover,:focus-visible,[aria-expanded=true]):not(:disabled){background:var(--dsw-alias-interactive-bg-hover)}
[data-ann-expanded-composer] .GRgSLq_trailing .GRgSLq_primary:hover:not(:disabled){background:color-mix(in srgb,currentColor 11%,transparent)}
[data-ann-expanded-composer] .GRgSLq_trailing .GRgSLq_primary:active:not(:disabled){background:color-mix(in srgb,currentColor 18%,transparent)}
[data-ann-expanded-composer] .GRgSLq_trailing .GRgSLq_primary:focus-visible{outline:1.5px solid currentColor;outline-offset:2px}
[data-ann-expanded-composer] .GRgSLq_trailing .GRgSLq_primary:disabled{color:var(--dsw-alias-label-tertiary)}
[data-ann-expanded-composer] [data-composer-dock]{min-height:0;padding-top:0}
[data-ann-expanded-composer] [data-composer-dock] .A6Bq1a_root{display:none!important}
[data-ann-expanded-composer] [data-composer-dock]:not(:has(.ann-activity-dock:not([hidden]))){display:none!important}
[data-composer-seat][data-ann-expanded-composer][data-ann-tucked-composer] [data-composer-card]{
  margin-bottom:0;padding:0;min-height:36px;border-radius:18px;
}
[data-composer-seat][data-ann-expanded-composer][data-ann-tucked-composer] [data-composer-card] > [data-input-scroll]{
  max-height:0;min-height:0;padding-block:0;overflow:hidden;opacity:0;
}
[data-composer-seat][data-ann-expanded-composer][data-ann-tucked-composer] [data-composer-card] .GRgSLq_row{top:0}
[data-composer-seat][data-ann-expanded-composer][data-ann-tucked-composer] [data-composer-card] .GRgSLq_tools > :is(.GRgSLq_add,:has(> .GRgSLq_add)),
[data-composer-seat][data-ann-expanded-composer][data-ann-tucked-composer] [data-composer-card] .GRgSLq_trailing > :is(.GRgSLq_primary,:has(> .GRgSLq_primary)){top:2px}
@keyframes ann-composer-in{from{opacity:0;transform:translateY(8px) scale(.95)}}
@keyframes ann-composer-out{to{opacity:0;transform:translateY(8px) scale(.95)}}
@keyframes ann-restore-in{from{opacity:0;transform:scale(.8)}}
[data-composer-seat][data-ann-expanded-composer]{
  transform-origin:right bottom;
  animation:ann-composer-in 180ms cubic-bezier(.2,.8,.2,1);
}
[data-composer-seat][data-ann-expanded-composer][data-ann-hiding-composer]{
  animation:ann-composer-out 180ms cubic-bezier(.4,0,.2,1) forwards;
  pointer-events:none;
}
.ann-composer-restore{
  animation:ann-restore-in 160ms cubic-bezier(.2,.8,.2,1);
  display:grid;place-items:center;padding:0;cursor:pointer;pointer-events:auto;
  position:fixed;z-index:45;right:calc(var(--ann-frame-right) + 16px);bottom:calc(var(--ann-frame-bottom) + 16px);
  width:42px;height:42px;border-radius:var(--dsw-radius-lg,12px);border:1px solid var(--dsw-alias-border-l1);
  color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-layer-2,var(--dsw-alias-bg-base));
  box-shadow:0 2px 8px #0003;
}
.ann-composer-restore:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}
.ann-composer-restore:hover{background:var(--dsw-alias-interactive-bg-hover-solid,var(--dsw-alias-bg-layer-2))}
.ann-composer-restore::before{content:'';width:16px;height:13px;box-sizing:border-box;border:1.5px solid currentColor;border-radius:5px 5px 5px 1px}
@media (prefers-reduced-motion:reduce){
  [data-composer-seat][data-ann-expanded-composer],
  [data-composer-seat][data-ann-expanded-composer][data-ann-hiding-composer],
  .ann-composer-restore{animation:none}
  [data-ann-expanded-composer] .GRgSLq_card[data-composer-card],
  [data-ann-expanded-composer] .GRgSLq_row,
  [data-ann-expanded-composer] .GRgSLq_tools > :is(.GRgSLq_add,:has(> .GRgSLq_add)),
  [data-ann-expanded-composer] .GRgSLq_trailing > :is(.GRgSLq_primary,:has(> .GRgSLq_primary)){transition:none!important}
}
[data-conversation-content][data-ann-expanded-chat]{
  position:fixed;z-index:45;
  inset:var(--ann-frame-top) var(--ann-frame-right) var(--ann-frame-bottom) var(--ann-frame-left);
  background:var(--dsw-alias-bg-base);
  --dsh-conversation-column-width:calc(100vw - var(--ann-frame-left) - var(--ann-frame-right));
}
[data-ann-expanded-panel] [data-dockkit-host=dock] [data-dockkit-pane] > :is([data-dockkit-strip], :has(> [data-dockkit-strip])) + div{visibility:hidden;interactivity:inert}
[data-ann-expanded-panel] [data-dockkit-host=float],
[data-ann-expanded-panel] [data-dockkit-float]{visibility:hidden;interactivity:inert;pointer-events:none}
[data-ann-expanded-panel] [data-dockkit-host=dock] [data-dockkit-tab][aria-selected=true]:not(:hover){background:transparent;color:var(--dsw-alias-label-secondary)}
.ann-chat-tab{
  flex:0 1 auto;min-width:0;max-width:clamp(72px,20vw,210px);height:28px;
  display:inline-flex;align-items:center;gap:7px;align-self:center;
  margin-inline-end:4px;padding:0 9px;border:0;border-radius:var(--dsw-radius-sm,6px);
  background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:13px;
  text-align:start;cursor:pointer;-webkit-app-region:no-drag;
}
.ann-chat-tab:is(:hover,:focus-visible){background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}
.ann-chat-tab[aria-pressed=true]{background:var(--dsw-alias-markdown-tag);color:var(--dsw-alias-label-primary)}
.ann-chat-tab:focus-visible{outline:1px solid var(--dsw-alias-brand-primary);outline-offset:-1px}
.ann-chat-tab::before{content:'';flex:none;width:12px;height:10px;box-sizing:border-box;border:1px solid currentColor;border-radius:4px 4px 4px 1px}
.ann-chat-tab > span{min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
`;

    function installStyle() {
      const head = document.head;
      let style = head.querySelector('style[data-annotate]');
      if (!style) {
        style = document.createElement('style');
        style.setAttribute('data-annotate', '');
        head.appendChild(style);
      }
      // Two mounted instances share one sheet; reference-count it so the first teardown
      // cannot strip styles out from under the one still alive.
      annotateStyleRefs.set(style, (annotateStyleRefs.get(style) || 0) + 1);
      style.textContent = CSS;
      return () => {
        const left = (annotateStyleRefs.get(style) || 1) - 1;
        if (left > 0) { annotateStyleRefs.set(style, left); return; }
        annotateStyleRefs.delete(style);
        style.remove();
      };
    }

    /** Line endings and stray spaces would travel into the sent message. */
    function normalize(text) {
      return String(text === null || text === undefined ? '' : text)
        .replace(/\r\n?/gu, '\n')
        .replace(/\u00a0/gu, ' ')
        .trim();
    }

    function previewSelection(anchor, view) {
      const frame = anchor?.closest('[data-textpreview-url]');
      const body = frame?.querySelector('[data-textpreview-body]');
      const selection = view.getSelection();
      if (!body || frame.closest(HIDDEN_REGION) || !selection?.rangeCount || selection.isCollapsed) return null;
      const range = selection.getRangeAt(0);
      if (!body.contains(range.startContainer) || !body.contains(range.endContainer)) return null;
      const text = normalize(selection.toString());
      if (!text) return null;

      const bounds = body.getBoundingClientRect();
      const rect = Array.from(range.getClientRects()).find(rect => rect.width > 0 && rect.height > 0
        && rect.bottom > Math.max(bounds.top, 0) && rect.top < Math.min(bounds.bottom, view.innerHeight)
        && rect.right > Math.max(bounds.left, 0) && rect.left < Math.min(bounds.right, view.innerWidth));
      if (!rect || view.getComputedStyle(body).visibility !== 'visible') return null;
      const left = Math.max(48, Math.min(view.innerWidth - 48,
        (Math.max(rect.left, bounds.left) + Math.min(rect.right, bounds.right)) / 2));
      const top = rect.top >= Math.max(bounds.top, 0) + 36
        ? rect.top - 36
        : Math.min(view.innerHeight - 34, rect.bottom + 6);
      // Never cut a surrogate pair (emoji / rare ideographs) in half at the limit.
      let clipped = text.length > MAX_QUOTE ? text.slice(0, MAX_QUOTE) : text;
      if (clipped.length && /[\uD800-\uDBFF]/.test(clipped.slice(-1))) clipped = clipped.slice(0, -1);
      return { text: clipped, truncated: clipped.length < text.length, left, top };
    }

    function previewPath(anchor, absolutePath) {
      return absolutePath || anchor?.closest('[data-textpreview-url]')?.querySelector('[data-textpreview-path]')?.textContent || '';
    }

    function attributionOf(anchor, absolutePath, hostId) {
      const path = previewPath(anchor, absolutePath);
      return path ? `（文件：${path}）` + (hostId ? `\n（主机：${hostId}）` : '') : '';
    }

    function quoteSource(anchor, sessionId, absolutePath, hostId) {
      const frame = anchor?.closest('[data-textpreview-url]');
      if (!anchor?.isConnected || !frame || frame.closest(HIDDEN_REGION)) return null;
      const owner = frame.closest('[data-sidebar-right-session]')?.dataset.sidebarRightSession;
      if (owner != null && owner !== sessionId) return null;
      return JSON.stringify([sessionId, hostId, previewPath(anchor, absolutePath), frame.dataset.textpreviewUrl]);
    }

    function AnnotateAction({ absolutePath, hostId, inputActions, sessionId }) {
      const anchor = React.useRef(null);
      const action = React.useRef(null);
      const [quote, setQuote] = React.useState(null);
      const [notice, setNotice] = React.useState(null);

      React.useLayoutEffect(() => {
        // RC2 can reuse the toolbar while a different document loads in the same tab.
        setQuote(null);
        setNotice(null);
        let frame = 0;
        let selecting = false;
        const doc = window.document;
        const schedule = () => {
          if (selecting || frame) return;
          frame = window.requestAnimationFrame(() => {
            frame = 0;
            if (selecting) return;
            const source = quoteSource(anchor.current, sessionId, absolutePath, hostId);
            const selected = source && previewSelection(anchor.current, window);
            setQuote(selected ? { ...selected, source } : null);
          });
        };
        const onPointerDown = event => {
          if (action.current?.contains(event.target) || !event.isPrimary) return;
          selecting = true;
          setQuote(null);
        };
        const onPointerEnd = event => {
          if (!event.isPrimary || !selecting) return;
          selecting = false;
          schedule();
        };
        const onKeyDown = event => {
          if (event.key === 'Escape') {
            window.cancelAnimationFrame(frame);
            frame = 0;
            setQuote(null);
          }
        };
        doc.addEventListener('selectionchange', schedule);
        doc.addEventListener('pointerdown', onPointerDown, true);
        window.addEventListener('pointerup', onPointerEnd, true);
        window.addEventListener('pointercancel', onPointerEnd, true);
        doc.addEventListener('keydown', onKeyDown, true);
        window.addEventListener('scroll', schedule, true);
        window.addEventListener('resize', schedule);
        return () => {
          window.cancelAnimationFrame(frame);
          doc.removeEventListener('selectionchange', schedule);
          doc.removeEventListener('pointerdown', onPointerDown, true);
          window.removeEventListener('pointerup', onPointerEnd, true);
          window.removeEventListener('pointercancel', onPointerEnd, true);
          doc.removeEventListener('keydown', onKeyDown, true);
          window.removeEventListener('scroll', schedule, true);
          window.removeEventListener('resize', schedule);
        };
      }, [sessionId, absolutePath, hostId]);

      React.useEffect(() => {
        if (!notice) return;
        const timer = window.setTimeout(() => setNotice(null), 2800);
        return () => window.clearTimeout(timer);
      }, [notice]);

      async function insert() {
        if (!quote) return;
        const from = anchor.current;
        if (quote.source !== quoteSource(from, sessionId, absolutePath, hostId)) {
          setQuote(null);
          return;
        }
        const attribution = attributionOf(from, absolutePath, hostId);
        const text = attribution ? quote.text + '\n\n' + attribution : quote.text;
        const summary = attribution ? { label: '', title: '', body: quote.text } : undefined;
        const notify = text => setNotice({ text, top: quote.top, left: quote.left });
        setQuote(null);
        let inserted = false;
        try {
          inserted = inputActions?.insertQuote?.(text, summary) === true;
        } catch {
          // The host can refuse a write while the current message is being sent.
        }
        if (!inserted) {
          try {
            const lines = text.split('\n').map(line => line ? '> ' + line : '>');
            await window.navigator.clipboard.writeText(lines.join('\n'));
            notify(quote.truncated ? '已复制引用的前 4000 字，可粘贴到输入框' : '引用已复制，可粘贴到输入框');
          } catch {
            notify('暂时无法加入引用，请稍后重试');
          }
          return;
        }

        if (previewSelection(from, window)) window.getSelection()?.removeAllRanges();
        from?.dispatchEvent(new CustomEvent(DRAFT_ADDED, { bubbles: true }));
        if (quote.truncated) notify('已引用前 4000 字');
      }

      return h(React.Fragment, null,
        h('span', { ref: anchor, hidden: true, 'data-ann-file-anchor': absolutePath ?? '', 'data-ann-host': hostId }),
        quote && h('button', {
          ref: action,
          type: 'button',
          className: 'ann-quote-action',
          style: { top: quote.top, left: quote.left },
          onMouseDown: event => event.preventDefault(),
          onClick: insert,
        }, '引用文本'),
        notice && h('span', {
          className: 'ann-toast',
          role: 'status',
          style: { top: notice.top, left: notice.left },
        }, notice.text));
    }

    const VISUAL_ELEMENT = 'img, svg, canvas, video, button, [role="img"], [role="button"]';

    function visualSurface(frame) {
      if (!frame) return null;
      const body = frame.querySelector('[data-textpreview-body]');
      if (!body || frame.dataset.textpreviewState === 'unsupported') return null;
      const candidates = `:is(${VISUAL_ELEMENT}):not([data-textpreview-failed] *)`;
      return body.querySelector('iframe[data-html-preview]') ?? (body.querySelector(candidates) ? body : null);
    }

    function visibleBounds(surface) {
      const rect = surface.getBoundingClientRect();
      const clip = surface.closest('[data-textpreview-body]')?.getBoundingClientRect() ?? rect;
      const left = Math.max(0, rect.left, clip.left);
      const top = Math.max(0, rect.top, clip.top);
      const right = Math.min(window.innerWidth, rect.right, clip.right);
      const bottom = Math.min(window.innerHeight, rect.bottom, clip.bottom);
      return { left, top, width: right - left, height: bottom - top };
    }

    function areaBetween(start, end) {
      return {
        left: Math.min(start.x, end.x), top: Math.min(start.y, end.y),
        width: Math.abs(end.x - start.x), height: Math.abs(end.y - start.y),
      };
    }

    function visualLabel(element) {
      const name = element.getAttribute('aria-label') || element.getAttribute('alt') || element.getAttribute('title');
      return element.localName + (element.id ? '#' + window.CSS.escape(element.id) : '')
        + (name ? '（' + normalize(name).replace(/\s+/gu, ' ').slice(0, 100) + '）' : '');
    }

    function intersection(a, b) {
      const left = Math.max(a.left, b.left), top = Math.max(a.top, b.top);
      const width = Math.min(a.left + a.width, b.left + b.width) - left;
      const height = Math.min(a.top + a.height, b.top + b.height) - top;
      return width > 0 && height > 0 ? { left, top, width, height } : null;
    }

    function pdfLocations(matches, area) {
      const pages = new Map();
      for (const canvas of matches) {
        if (!canvas.matches('canvas') || getComputedStyle(canvas).visibility !== 'visible') continue;
        const page = canvas.closest('[data-pdf-page]');
        if (page) pages.set(page, canvas);
      }
      return Array.from(pages).flatMap(([page, canvas]) => {
        const bounds = canvas.getBoundingClientRect();
        const part = intersection(bounds, area);
        if (!part) return [];
        const x = Math.round((part.left - bounds.left) / bounds.width * 1000) / 10;
        const y = Math.round((part.top - bounds.top) / bounds.height * 1000) / 10;
        const w = Math.round(part.width / bounds.width * 1000) / 10;
        const h = Math.round(part.height / bounds.height * 1000) / 10;
        return [`第 ${page.dataset.pdfPage} 页（距页面左 ${x}%，上 ${y}%，宽 ${w}%，高 ${h}%）`];
      });
    }

    async function cropPreview(area, matches) {
      try {
        const canvas = document.createElement('canvas');
        const scale = Math.min(2, 480 / area.width, 280 / area.height);
        canvas.width = Math.max(1, Math.round(area.width * scale));
        canvas.height = Math.max(1, Math.round(area.height * scale));
        const context = canvas.getContext('2d');
        if (!context) return null;
        let drawn = false;
        for (const element of matches) {
          if (!element.matches('canvas, img') || getComputedStyle(element).visibility !== 'visible') continue;
          const bounds = element.getBoundingClientRect();
          const part = intersection(bounds, area);
          const width = element.naturalWidth ?? element.width;
          const height = element.naturalHeight ?? element.height;
          if (!part || !width || !height) continue;
          const dx = (part.left - area.left) * scale, dy = (part.top - area.top) * scale;
          if (element.closest('[data-pdf-page]')) {
            context.fillStyle = '#fff';
            context.fillRect(dx, dy, part.width * scale, part.height * scale);
          }
          context.drawImage(element, (part.left - bounds.left) * width / bounds.width,
            (part.top - bounds.top) * height / bounds.height, part.width * width / bounds.width,
            part.height * height / bounds.height, dx, dy, part.width * scale, part.height * scale);
          drawn = true;
        }
        if (drawn) return await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
      } catch {
        // A protected or unloaded preview can still be referenced by its coordinates.
      }
      return null;
    }

    function thumbnailRequest(mode, operation) {
      return new Promise((resolve, reject) => {
        const open = indexedDB.open('dsh-annotate', 1);
        let blocked = false;
        open.onupgradeneeded = () => open.result.createObjectStore('thumbnails');
        open.onerror = () => reject(open.error);
        open.onblocked = () => { blocked = true; reject(new Error('Thumbnail storage is busy')); };
        open.onsuccess = () => {
          const db = open.result;
          if (blocked) { db.close(); return; }
          try {
            const tx = db.transaction('thumbnails', mode);
            const request = operation(tx.objectStore('thumbnails'));
            tx.oncomplete = () => { db.close(); resolve(request.result); };
            tx.onabort = () => { db.close(); reject(tx.error); };
          } catch (error) {
            db.close();
            reject(error);
          }
        };
      });
    }

    const requestHeader = /^(?<quoted>>[ \t]?)?请求修改 \[(?<id>[0-9a-f]{32})\][ \t]*\r?\n/gm;
    const requestFields = /^文件：(?<path>[^\n]+)\n(?:主机：(?<hostId>[^\n]+)\n)?预览选区：左 -?\d+px，上 -?\d+px，宽 \d+px，高 \d+px（预览 \d+ × \d+px）\n(?:页面定位：[^\n]+\n)?(?:选中元素：[^\n]+\n)?修改要求：(?<note>[\s\S]+)$/;

    function isWebPreviewPath(path) {
      return typeof path === 'string' && /^https?:\/\//i.test(path);
    }

    const requestRule = {
      id: REQUEST_NODE,
      order: -20,
      match(text, from) {
        requestHeader.lastIndex = from;
        for (let header; (header = requestHeader.exec(text));) {
          const { id, quoted } = header.groups;
          const prefix = quoted ? '>[ \\t]?' : '';
          const closing = new RegExp('^' + prefix + '请求修改结束 \\[' + id + '\\][ \\t]*(?=\\r?$)', 'gm');
          closing.lastIndex = requestHeader.lastIndex;
          const end = closing.exec(text);
          if (!end) continue;
          const lines = text.slice(requestHeader.lastIndex, end.index).split(/\r?\n/);
          lines.pop();
          if (quoted && !lines.every(line => line.startsWith('>'))) continue;
          const body = quoted ? lines.map(line => line.replace(/^>[ \t]?/, '')) : lines;
          const fields = requestFields.exec(body.join('\n'));
          if (fields) return { id: REQUEST_NODE, start: header.index, end: closing.lastIndex,
            data: { thumbnailId: id, ...fields.groups } };
        }
        // Earlier releases emitted a single unframed request. Only interpret that exact message shape.
        const legacy = /^(?:\r?\n)?请求修改\r?\n/.exec(text);
        if (!legacy) return undefined;
        const start = legacy[0].indexOf('请求修改');
        if (from > start) return undefined;
        const fields = requestFields.exec(text.slice(legacy[0].length).replaceAll('\r\n', '\n').trimEnd());
        if (fields) return { id: REQUEST_NODE, start, end: text.length, data: { ...fields.groups } };
      },
    };

    function activityPath(path, hostId) {
      const clean = (path ?? '').replace(/\\/g, '/').replace(/^(?:\.\/)+/, '');
      const normalized = /^(?:[a-z]:\/|\/\/)/i.test(clean) ? clean.toLowerCase() : clean;
      return hostId && normalized ? JSON.stringify([hostId, normalized]) : normalized;
    }

    function activityText(content) {
      if (typeof content === 'string') return content;
      return (content ?? []).filter(block => block.type === 'text').map(block => block.text).join('');
    }

    function fileRequests(text) {
      const requests = [];
      let ordinary = '';
      let cursor = 0;
      for (let frame; (frame = requestRule.match(text, cursor)); cursor = frame.end) {
        ordinary += text.slice(cursor, frame.start) + ' '.repeat(frame.end - frame.start);
        requests.push({ ...frame.data, offset: frame.start });
      }
      ordinary += text.slice(cursor);
      const quoted = /^(?:>[^\n]*(?:\n|$))+/gm;
      const note = normalize(ordinary.replace(quoted, ''));
      for (const block of ordinary.matchAll(quoted)) {
        const lines = block[0].trimEnd().split(/\r?\n/).map(line => line.replace(/^>[ \t]?/, ''));
        const hostId = /^（主机：(.+)）$/.exec(lines.at(-1))?.[1];
        if (hostId) lines.pop();
        const path = /^（文件：(.+)）$/.exec(lines.pop())?.[1];
        if (path) requests.push({ path, hostId, note: note || normalize(lines.join('\n')), offset: block.index });
      }
      return requests.sort((left, right) => left.offset - right.offset);
    }

    function isHumanInput(node) {
      return node?.kind === 'user' || node?.kind === 'steering';
    }

    // Keep the latest message as one unit, including every region it targets in this file.
    function requestForFile(content, path) {
      const requests = fileRequests(activityText(content)).filter(item => activityPath(item.path, item.hostId) === path);
      if (!requests.length) return;
      const notes = requests.map(item => item.note);
      if (notes.length === 1) return { note: notes[0] };
      return { note: notes.map((note, index) => `${index + 1}. ${note}`).join('\n'), summary: `(${notes.length}) ${notes[0]}` };
    }

    function latestFileInput(chat, path) {
      let latest;
      for (const key of chat.order) {
        const node = chat.nodes.get(key);
        if (!isHumanInput(node) || (latest && node.anchorSeq < latest.node.anchorSeq)) continue;
        const request = requestForFile(node.data.content, path);
        if (request) latest = { node, request };
      }
      return latest;
    }

    function queuedFileInput(inbox, submissions, path, delivered) {
      const since = delivered?.time ?? 0;
      const rpcId = delivered?.source?.rpcId;
      let latest;
      function consider(content, id, time) {
        if (id === rpcId || (time != null && time < (latest?.time ?? since))) return;
        const request = requestForFile(content, path);
        if (request) latest = { request, id, time };
      }
      // The durable inbox exposes lane order but no timestamps. New local submissions do have a time.
      for (const lane of ['next-turn', 'next-step']) {
        for (const item of inbox?.[lane] ?? []) {
          if (item.source?.kind === 'user' && item.id !== delivered?.messageId) {
            consider(item.content, item.source.rpcId ?? item.id);
          }
        }
      }
      for (const item of submissions) consider(item.text, item.requestId, item.time);
      return latest;
    }

    function ownsInteractionCall(callId, tools) {
      if (!callId) return false;
      return tools.some(tool => {
        const root = tool?.callId;
        if (typeof root !== 'string') return false;
        return root === callId
          || (callId.startsWith(root + ':ptc:') && /^(?::ptc:\d+)+$/.test(callId.slice(root.length)));
      });
    }

    function fileActivity(chat, path, current, inbox, submissions, interaction) {
      const node = current && (chat.nodes.get(current.node.key) ?? current.node);
      const queued = queuedFileInput(inbox, submissions, path, node?.data);
      if (queued) return { key: queued.id, ...queued.request, state: 'queued' };
      if (!node) return null;
      const { request } = current;
      const turnId = node.location?.turn?.turn;
      const turn = chat.timeline.turns.get(turnId);
      const key = node.data.source?.rpcId ?? node.key;
      const base = { key, ...request };
      if (!turn) return { ...base, state: 'queued' };
      const nodes = chat.locations.getTurn(turnId).map(key => chat.nodes.get(key));
      const step = node.location?.step?.step;
      // The host may deliver several human inputs to the same Agent step.
      const cutoff = nodes.find(entry => isHumanInput(entry) && entry.anchorSeq > node.anchorSeq
        && (step == null || entry.location?.step?.step !== step))?.anchorSeq ?? Infinity;
      const relevant = nodes.filter(entry => entry && entry.anchorSeq > node.anchorSeq && entry.anchorSeq < cutoff);
      const replies = relevant.filter(entry => entry.kind === 'assistant-step').map(entry => entry.data.blocks
        .filter(block => block.kind === 'text').map(block => block.text).join('\n').trim()).filter(Boolean).slice(-2);
      const tools = relevant.filter(entry => entry.kind === 'tool-call').map(entry => entry.data.root);
      const ownsInteraction = ownsInteractionCall(interaction?.callId, tools);
      const pendingQuestion = interaction?.kind === 'question';
      // A legacy blocking question has no callId and therefore no reveal key. Its card is
      // already owned by the native composer, so only the waiting status belongs here.
      const unnamedQuestion = pendingQuestion && !interaction.callId;
      const reason = turn.end?.data.reason.kind;
      const state = cutoff !== Infinity ? 'superseded'
        : turn.status === 'closed' ? (reason === 'completed' ? 'done' : reason === 'error' ? 'error' : 'stopped')
        : ownsInteraction || (unnamedQuestion && turn.status === 'open') ? 'waiting'
          : turn.status === 'open' ? 'running' : 'unknown';
      const question = pendingQuestion && ownsInteraction ? interaction.callId : undefined;
      const tool = state === 'running' && tools.findLast(item => ['start', 'preparing', 'update'].includes(item.phase));
      return { ...base, state, replies, tool: tool?.name, question };
    }

    const ACTIVITY_SLOT = 'conversation.input.dock';
    const ACTIVITY_ID = 'local-annotate-file-activity';
    const FILE_MARK = 'data-ann-activity-file';
    const FILE_ANCHOR = '[data-ann-file-anchor]';
    const ACTIVITY_NAMESPACE = 'local-annotate-activity';
    const activityCopy = {
      zh: {
        queued: '排队中', running: '执行中', waiting: '等待你回应', done: '已完成', error: '执行失败',
        stopped: '已结束', superseded: '已转到其他请求', unknown: '状态未更新',
        progress: '最新进展', result: '回复', earlier: '此前进展', tool: '正在使用工具', question: '查看问题',
        resume: '继续批注', reselect: '修改要求已保留，请重新框选', saving: '正在加入草稿…',
        retry: '当前无法写入草稿，请稍后重试。',
        retryRegion: '写入失败，请重新框选',
      },
      en: {
        queued: 'Queued', running: 'Running', waiting: 'Waiting for you', done: 'Completed', error: 'Failed',
        stopped: 'Ended', superseded: 'Moved to another request', unknown: 'Status unavailable',
        progress: 'Latest progress', result: 'Reply', earlier: 'Earlier progress', tool: 'Using tool', question: 'View question',
        resume: 'Resume annotation', reselect: 'Your note is saved. Select the region again.', saving: 'Adding to draft…',
        retry: 'Unable to add to the draft. Please try again.',
        retryRegion: 'Draft failed. Reselect region',
      },
    };

    function FileActivityDock(props) {
      const anchor = React.useRef(null);
      const [path, setPath] = React.useState('');
      React.useLayoutEffect(() => {
        const seat = anchor.current?.closest('[data-composer-seat]');
        if (!seat) return;
        const update = () => setPath(seat.getAttribute(COMPOSER_MARK) === null ? '' : seat.getAttribute(FILE_MARK) ?? '');
        const observer = new MutationObserver(update);
        observer.observe(seat, { attributes: true, attributeFilter: [COMPOSER_MARK, FILE_MARK] });
        update();
        return () => observer.disconnect();
      }, []);
      return h('div', { ref: anchor, className: 'ann-activity-dock', hidden: !path }, path ? h(FileActivity, { ...props, path }) : null);
    }

    function activityInline(text) {
      const tokens = /\\([*`\\])|(?<!`)`([^`\n]+)`(?!`)|(?<!\*)\*\*([^*\n]+)\*\*(?!\*)|(?<!\*)\*([^*\n]+)\*(?!\*)/g;
      const parts = [];
      let cursor = 0;
      for (const match of text.matchAll(tokens)) {
        if (cursor < match.index) parts.push(text.slice(cursor, match.index));
        const [, escaped, code, strong, emphasis] = match;
        const key = match.index;
        if (escaped) parts.push(escaped);
        else if (code) parts.push(h('code', { key }, code));
        else if (strong) parts.push(h('strong', { key }, strong));
        else parts.push(h('em', { key }, emphasis));
        cursor = match.index + match[0].length;
      }
      if (cursor < text.length) parts.push(text.slice(cursor));
      return parts;
    }

    function ActivityProse({ text }) {
      const lines = text.split(/\r?\n/);
      const blocks = [];
      const listItem = /^ {0,3}(?:([-*+])|(\d{1,9})[.)])[ \t]+(.+)$/;
      const fence = /^ {0,3}(`{3,}|~{3,})[^`~]*$/;
      const paragraph = [];
      function flushParagraph() {
        if (!paragraph.length) return;
        blocks.push(h('p', { key: blocks.length }, activityInline(paragraph.join('\n'))));
        paragraph.length = 0;
      }
      for (let index = 0; index < lines.length;) {
        const line = lines[index++];
        const opening = fence.exec(line);
        const item = listItem.exec(line);
        if (!line.trim()) {
          flushParagraph();
        } else if (opening) {
          flushParagraph();
          const marker = opening[1];
          const end = new RegExp('^ {0,3}' + marker[0] + '{' + marker.length + ',}[ \\t]*$');
          const code = [];
          while (index < lines.length && !end.test(lines[index])) code.push(lines[index++]);
          if (index < lines.length) index++;
          blocks.push(h('pre', { key: blocks.length }, h('code', null, code.join('\n'))));
        } else if (item) {
          flushParagraph();
          const ordered = item[2] !== undefined;
          const items = [];
          for (let next = item; next;) {
            items.push(h('li', { key: items.length }, activityInline(next[3])));
            const candidate = listItem.exec(lines[index] ?? '');
            next = candidate && candidate[1] === item[1] ? candidate : null;
            if (next) index++;
          }
          blocks.push(h(ordered ? 'ol' : 'ul', { key: blocks.length, start: ordered ? Number(item[2]) : undefined }, items));
        } else {
          paragraph.push(line);
        }
      }
      flushParagraph();
      return h('div', { className: 'ann-activity-prose' }, blocks);
    }

    function FileActivity({ useChat, useSession, useProjection, useSessionStatus, sessionId, path, t, getQuestionPanels }) {
      const chat = useChat(state => state);
      const submissions = useSession(state => state.pendingSubmissions);
      const inbox = useProjection('inbox');
      const interaction = useSessionStatus(state => state.get(sessionId)?.pendingInteraction);
      const current = React.useMemo(() => latestFileInput(chat, path), [chat.order, chat.nodes, path]);
      const activity = fileActivity(chat, path, current, inbox, submissions ?? [], interaction);
      if (!activity) return null;
      const label = key => t ? t(key) : activityCopy.zh[key];
      const heading = label(activity.state);
      const latest = activity.replies?.at(-1);
      const earlier = activity.replies?.at(-2);
      const questionPanels = activity.question && getQuestionPanels();
      return h('details', { className: 'ann-file-activity', key: path + ':' + activity.key, 'data-state': activity.state,
        onKeyDown: event => {
          if (event.key !== 'Escape' || event.defaultPrevented || !event.currentTarget.open) return;
          event.stopPropagation();
          event.currentTarget.open = false;
          event.currentTarget.querySelector('summary')?.focus({ preventScroll: true });
        },
      }, h('summary', null, h('span', { className: 'ann-activity-state', 'aria-live': 'polite' }, heading),
        h('span', { className: 'ann-activity-note' }, activity.summary ?? activity.note)),
      h('div', { className: 'ann-activity-body' },
        h('p', { className: 'ann-activity-request' }, activity.note),
        questionPanels && h('button', { type: 'button', className: 'ann-activity-question',
          onClick: () => questionPanels.reveal(sessionId, activity.question),
        }, label('question')),
        latest && h('div', { className: 'ann-activity-main' },
          h('p', { className: 'ann-activity-heading' }, label(activity.state === 'done' ? 'result' : 'progress')),
          h(ActivityProse, { text: latest })),
        activity.tool && h('p', { className: 'ann-activity-tool' }, label('tool'), ' ', activity.tool),
        earlier && earlier !== latest && h('div', { className: 'ann-activity-earlier' },
          h('p', { className: 'ann-activity-heading' }, label('earlier')),
          h(ActivityProse, { text: earlier }))));
    }

    function fileAddress(sessionId, path, hostId) {
      const segment = value => encodeURIComponent(value).replace(/%3A/gi, ':');
      const normalized = path.replace(/\\/g, '/').replace(/^(?:\.\/)+/, '');
      const query = hostId ? '?host=' + encodeURIComponent(hostId) : '';
      return 'dsh-resource://file/session/' + segment(sessionId) + '/' + normalized.split('/').map(segment).join('/') + query;
    }

    function requestFileAddress(sessionId, path, interactive, hostId) {
      // Browser tabs are not document-preview entry points in DSH 0.3.0-rc.4. Never turn
      // a web address carried by an old or forwarded request into a workspace file link.
      return interactive && sessionId && !isWebPreviewPath(path) ? fileAddress(sessionId, path, hostId) : null;
    }

    function RequestCard({ node, interactive, sessionId, openFile }) {
      const { thumbnailId, path, hostId, note } = node.data;
      const [image, setImage] = React.useState(null);
      const [failed, setFailed] = React.useState(null);
      const [failedPath, setFailedPath] = React.useState(null);
      React.useEffect(() => {
        if (!thumbnailId) return;
        let active = true, url;
        thumbnailRequest('readonly', store => store.get(thumbnailId)).then(blob => {
          if (!active || !blob) return;
          url = URL.createObjectURL(blob);
          setImage({ id: thumbnailId, url });
        }).catch(() => {});
        return () => { active = false; if (url) URL.revokeObjectURL(url); };
      }, [thumbnailId]);
      const name = path.split(/[\\/]/).pop() || path;
      const address = requestFileAddress(sessionId, path, interactive, hostId);
      const url = image?.id === thumbnailId && failed !== thumbnailId ? image?.url : null;
      const file = address ? h('a', { className: 'ann-request-file', href: address, title: hostId ? `${hostId} · ${path}` : path,
        onClick: event => {
          event.preventDefault();
          event.stopPropagation();
          try {
            openFile(address);
            setFailedPath(null);
            event.currentTarget.dispatchEvent(new CustomEvent(REQUEST_OPENED, { bubbles: true }));
          } catch {
            setFailedPath(path);
          }
        }, onAuxClick: event => event.preventDefault(),
      }, name) : h('span', { className: 'ann-request-file', title: path }, name);
      return h('span', { className: 'ann-request-card' }, file,
        interactive && failedPath === path && h('span', { className: 'ann-request-unavailable', role: 'status' }, '暂时无法打开文件'),
        url ? h('img', { className: 'ann-request-image', src: url, alt: '所选区域的缩略图', onError: () => setFailed(thumbnailId) })
          : h('span', { className: 'ann-request-unavailable' }, '无选区缩略图'),
        h('span', { className: 'ann-request-note' }, note));
    }

    // Only unfinished text survives a preview remount. Coordinates always require a fresh selection.
    const unfinishedNotes = new Map();

    function noteKey(sessionId, path, hostId) {
      return JSON.stringify([sessionId, hostId, path]);
    }

    function currentPreview(anchor, target, sessionId, absolutePath, hostId) {
      const frame = anchor?.closest('[data-textpreview-url]');
      const owner = frame?.closest('[data-sidebar-right-session]')?.dataset.sidebarRightSession;
      return !!anchor?.isConnected && frame === target.frame && !frame.closest(HIDDEN_REGION)
        && (owner == null || owner === sessionId) && frame.dataset.textpreviewUrl === target.url
        && noteKey(sessionId, previewPath(anchor, absolutePath), hostId) === target.key
        && getComputedStyle(target.surface).visibility === 'visible' && !!target.surface.getClientRects().length;
    }

    function RequestChange({ absolutePath, hostId, inputActions, sessionId, t }) {
      const trigger = React.useRef(null);
      const gesture = React.useRef(null);
      const pending = React.useRef(null);
      const label = key => t ? t(key) : activityCopy.zh[key];
      const [available, setAvailable] = React.useState(false);
      const [resume, setResume] = React.useState(false);
      const [saving, setSaving] = React.useState(false);
      const [target, setTarget] = React.useState(null);
      const [box, setBox] = React.useState(null);
      const [selection, setSelection] = React.useState(null);
      const [note, setNote] = React.useState('');
      const [error, setError] = React.useState('');

      function updateNote(value) {
        if (value) unfinishedNotes.set(target.key, value);
        else unfinishedNotes.delete(target.key);
        setNote(value);
      }

      function refreshResume() {
        setResume(unfinishedNotes.has(noteKey(sessionId, previewPath(trigger.current, absolutePath), hostId)));
      }

      function close(refocus = false) {
        // An explicit cancel discards the note, except while a write is still pending.
        if (refocus && !pending.current) unfinishedNotes.delete(target.key);
        gesture.current = null;
        pending.current = null;
        setSaving(false);
        setTarget(null);
        setBox(null);
        setSelection(null);
        setNote('');
        setError('');
        refreshResume();
        if (refocus) trigger.current?.focus({ preventScroll: true });
      }

      function invalidateRegion() {
        // A submitted request owns its original coordinates and crop, even if the page moves.
        if (!pending.current) return close();
        pending.current.moved = true;
        setBox(null);
      }

      React.useEffect(() => {
        const root = trigger.current?.closest('[data-textpreview-state], [data-textpreview-url], [data-sidebar-right-panel]');
        if (!root) return;
        const update = () => {
          const frame = trigger.current?.closest('[data-textpreview-url]');
          setAvailable(!!(frame && visualSurface(frame)));
          refreshResume();
        };
        const observer = new MutationObserver(update);
        observer.observe(root, {
          childList: true, subtree: true, attributes: true,
          attributeFilter: ['data-textpreview-state', 'data-textpreview-url'],
        });
        update();
        return () => observer.disconnect();
      }, [sessionId, absolutePath, hostId]);

      React.useEffect(() => {
        if (!target) return;
        const iframe = target.surface.matches('iframe');
        const madeInert = iframe && !target.surface.hasAttribute('inert');
        if (madeInert) target.surface.setAttribute('inert', '');
        if (iframe && document.activeElement === target.surface) trigger.current?.focus({ preventScroll: true });
        const onKey = event => {
          if (event.key !== 'Escape' || event.isComposing || event.keyCode === 229 || event.defaultPrevented) return;
          event.preventDefault();
          event.stopPropagation();
          if (!pending.current) close(true);
        };
        const onScroll = event => {
          if (event.target === document || event.target.contains?.(target.surface) || target.surface.contains(event.target)) invalidateRegion();
        };
        const onResize = invalidateRegion;
        const onWheel = event => {
          if (!iframe || event.target?.closest?.('.ann-change-form')) return;
          const { left, top, width, height } = target.bounds;
          if (event.clientX < left || event.clientX >= left + width
            || event.clientY < top || event.clientY >= top + height) return;
          invalidateRegion();
        };
        const onWindowBlur = () => {
          if (iframe && document.activeElement === target.surface) invalidateRegion();
        };
        const onPreviewChange = () => {
          if (!currentPreview(trigger.current, target, sessionId, absolutePath, hostId)
            || visualSurface(target.frame) !== target.surface) close();
        };
        const observer = new MutationObserver(onPreviewChange);
        observer.observe(target.frame, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-textpreview-url'] });
        const pane = target.frame.closest('[data-sidebar-right-session]');
        for (let ancestor = target.frame.parentElement; pane?.contains(ancestor); ancestor = ancestor.parentElement) {
          observer.observe(ancestor, { attributes: true, attributeFilter: [
            'hidden', 'inert', 'aria-hidden', 'data-ann-expanded-panel', 'data-sidebar-right-panel', 'data-sidebar-right-open',
          ] });
        }
        const resize = new ResizeObserver(() => {
          const bounds = visibleBounds(target.surface);
          if (Object.keys(bounds).some(key => bounds[key] !== target.bounds[key])) invalidateRegion();
        });
        resize.observe(target.surface);
        document.addEventListener('keydown', onKey, true);
        window.addEventListener('scroll', onScroll, true);
        window.addEventListener('resize', onResize);
        window.addEventListener('wheel', onWheel, { capture: true, passive: true });
        window.addEventListener('blur', onWindowBlur);
        target.surface.addEventListener('load', onResize, true);
        return () => {
          observer.disconnect();
          resize.disconnect();
          document.removeEventListener('keydown', onKey, true);
          window.removeEventListener('scroll', onScroll, true);
          window.removeEventListener('resize', onResize);
          window.removeEventListener('wheel', onWheel, true);
          window.removeEventListener('blur', onWindowBlur);
          if (madeInert) target.surface.removeAttribute('inert');
          target.surface.removeEventListener('load', onResize, true);
        };
      }, [target]);

      // Invalidate the old writer during commit, before any asynchronous continuation can run.
      React.useLayoutEffect(() => {
        close();
        return () => { pending.current = null; };
      }, [sessionId, absolutePath, hostId]);

      function start() {
        if (pending.current) return;
        if (target) return close();
        const frame = trigger.current?.closest('[data-textpreview-url]');
        const surface = visualSurface(frame);
        if (!surface) return;
        const bounds = visibleBounds(surface);
        if (bounds.width < 8 || bounds.height < 8) return;
        const previous = window.getSelection();
        if (previous?.anchorNode && frame.contains(previous.anchorNode)) previous.removeAllRanges();
        const path = previewPath(trigger.current, absolutePath);
        const key = noteKey(sessionId, path, hostId);
        setError('');
        setNote(unfinishedNotes.get(key) ?? '');
        setTarget({ frame, surface, bounds, url: frame.dataset.textpreviewUrl, path, key });
      }

      function point(event) {
        const { left, top, width, height } = target.bounds;
        return {
          x: Math.max(left, Math.min(left + width, event.clientX)),
          y: Math.max(top, Math.min(top + height, event.clientY)),
        };
      }

      function beginDrag(event) {
        if (event.button !== 0 || gesture.current) return;
        event.preventDefault();
        event.currentTarget.setPointerCapture(event.pointerId);
        gesture.current = { id: event.pointerId, start: point(event) };
      }

      function moveDrag(event) {
        const drag = gesture.current;
        if (drag?.id === event.pointerId) setBox(areaBetween(drag.start, point(event)));
      }

      function cancelDrag(event) {
        if (gesture.current?.id !== event.pointerId) return;
        gesture.current = null;
        setBox(null);
      }

      function endDrag(event) {
        const drag = gesture.current;
        if (drag?.id !== event.pointerId) return;
        gesture.current = null;
        const end = point(event);
        let area = areaBetween(drag.start, end);
        let elements;
        if (target.surface.matches('iframe')) {
          elements = [];
        } else {
          elements = Array.from(target.surface.querySelectorAll(VISUAL_ELEMENT));
        }
        if (Math.max(area.width, area.height) < 6) {
          const hit = document.elementsFromPoint(end.x, end.y)
            .map(element => element.closest(VISUAL_ELEMENT))
            .find(element => element && target.surface.contains(element));
          if (!hit) return setBox(null);
          area = visibleBounds(hit);
          elements = [hit];
        } else if (area.width < 6 || area.height < 6) {
          return setBox(null);
        }
        const base = target.surface.getBoundingClientRect();
        const matches = elements.filter(element => {
          const rect = element.getBoundingClientRect();
          return rect.width > 0 && rect.height > 0 && rect.left < area.left + area.width
            && rect.right > area.left && rect.top < area.top + area.height && rect.bottom > area.top;
        });
        setBox(area);
        setSelection({
          thumbnail: cropPreview(area, matches),
          id: Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join(''),
          pages: pdfLocations(matches, area),
          labels: [...new Set(matches.slice(0, 6).map(visualLabel))],
          x: Math.round(area.left - base.left + target.surface.scrollLeft),
          y: Math.round(area.top - base.top + target.surface.scrollTop),
          width: Math.round(area.width), height: Math.round(area.height),
          viewport: [Math.round(base.width), Math.round(base.height)],
        });
      }

      async function submit(event) {
        event.preventDefault();
        if (pending.current || !note.trim() || !selection) return;
        const active = () => currentPreview(trigger.current, target, sessionId, absolutePath, hostId)
          && visualSurface(target.frame) === target.surface;
        if (!active()) return close();
        const { x, y, width, height, viewport, labels, pages, id, thumbnail } = selection;
        const path = target.path;
        const text = [
          `请求修改 [${id}]`,
          '文件：' + path,
          ...(hostId ? ['主机：' + hostId] : []),
          `预览选区：左 ${x}px，上 ${y}px，宽 ${width}px，高 ${height}px（预览 ${viewport.join(' × ')}px）`,
          ...(pages.length ? ['页面定位：' + pages.join('；')] : []),
          ...(labels.length ? ['选中元素：' + labels.join('、')] : []),
          '修改要求：' + note.trim(),
          `请求修改结束 [${id}]`,
        ].join('\n');
        const write = { moved: false };
        pending.current = write;
        setSaving(true);
        setError('');
        let saved = false, inserted = false;
        try {
          const captured = inputActions?.captureInsertion?.();
          const span = captured && { ...captured };
          const blob = await thumbnail;
          if (blob && span && pending.current === write && active()) {
            saved = await thumbnailRequest('readwrite', store => store.put(blob, id)).then(() => true, () => false);
          }
          if (pending.current !== write) return;
          if (!active()) return close();
          const current = inputActions?.captureInsertion?.();
          if (span && current && span.draftRev === current.draftRev
            && span.start === current.start && span.end === current.end) {
            const fileName = path.split(/[\\/]/).pop() || path;
            inserted = !!inputActions.insertQuote?.(text, {
              label: '请求修改', title: fileName, body: note.trim(),
            });
          }
          if (inserted) {
            unfinishedNotes.delete(target.key);
            close();
            trigger.current?.dispatchEvent(new CustomEvent(DRAFT_ADDED, { bubbles: true, detail: { focus: true } }));
          }
        } catch {
          // Keep the request available when the composer refuses a write.
        } finally {
          if (saved && !inserted) await thumbnailRequest('readwrite', store => store.delete(id)).catch(() => {});
          if (pending.current === write) {
            pending.current = null;
            setSaving(false);
            if (write.moved) close();
            if (!inserted) setError(label(write.moved ? 'retryRegion' : 'retry'));
          }
        }
      }

      return h(React.Fragment, null,
        h('button', {
          ref: trigger, hidden: !available, type: 'button', className: 'ann-change-button',
          onClick: start, 'aria-pressed': !!target, disabled: saving, 'aria-live': 'polite',
          title: resume && !target ? label('reselect') : undefined,
        }, saving ? label('saving') : resume && !target ? error || label('resume') : '请求修改'),
        target && !selection && h('div', {
          className: 'ann-change-layer', style: target.bounds,
          onPointerDown: beginDrag, onPointerMove: moveDrag, onPointerUp: endDrag,
          onPointerCancel: cancelDrag, onLostPointerCapture: cancelDrag,
        }, h('span', { className: 'ann-change-hint', role: 'status' }, note ? label('reselect') : target.surface.matches('iframe')
          ? '拖动框选要修改的位置 · Esc 取消'
          : '单击选中元素，或拖动框选 · Esc 取消')),
        target && box && h('div', { className: 'ann-change-box', style: box, 'aria-hidden': true }),
        target && box && selection && h('form', {
          className: 'ann-change-form', onSubmit: submit,
          style: {
            left: Math.max(8, Math.min(box.left, window.innerWidth - 328)),
            ...(box.top + box.height + 160 <= window.innerHeight
              ? { top: box.top + box.height + 8 }
              : { bottom: Math.max(8, Math.min(window.innerHeight - box.top + 8, window.innerHeight - 180)) }),
          },
        },
        h('textarea', { autoFocus: true, 'aria-label': '修改要求', placeholder: '这里要怎么改？', maxLength: 4000,
          value: note, readOnly: saving, onChange: event => updateNote(event.target.value) }),
        error && h('span', { role: 'status' }, error),
        h('footer', null,
          h('button', { type: 'button', disabled: saving, onClick: () => { setSelection(null); setBox(null); setError(''); } }, '重新框选'),
          h('button', { type: 'submit', disabled: saving || !note.trim() }, '加入草稿'))));
    }

    const EXPANDED_PANEL = '[data-sidebar-right-session][data-sidebar-right-panel="fullscreen"][data-sidebar-right-open]';
    const PANEL_MARK = 'data-ann-expanded-panel';
    const COMPOSER_MARK = 'data-ann-expanded-composer';
    const MINIMIZED_MARK = 'data-ann-minimized-composer';
    const CHAT_MARK = 'data-ann-expanded-chat';
    const FRAME_EDGES = ['left', 'top', 'right', 'bottom'];
    const DOCK = '[data-dockkit-host="dock"]';
    const PANE = '[data-dockkit-pane], [data-dockkit-float]';
    const NATIVE_TAB = DOCK + ' [data-dockkit-tab]';
    const HIDDEN_REGION = '[hidden], [inert], [aria-hidden="true"]';
    const TUCKED_MARK = 'data-ann-tucked-composer';
    const HIDING_MARK = 'data-ann-hiding-composer';
    const CARD = '[data-composer-card]';
    const EDITOR = '[data-composer-input]';
    // ExpandedChat only lays out the fullscreen dock and its composer seat. Keep its
    // body observer from scheduling a full document sync for unrelated DOM churn
    // (streaming markdown, tool output, editor typing) in the transcript.
    const LAYOUT_MUTATION = [
      EXPANDED_PANEL, DOCK, '[data-dockkit-strip]', '[data-dockkit-tab]',
      '[data-ann-file-anchor]', '[data-textpreview-url]',
      '[data-conversation-content][data-conversation-session]', '[data-composer-seat]',
    ].join(',');
    const touchesLayout = node => node.nodeType === 1
      && (node.matches(LAYOUT_MUTATION) || !!node.querySelector(LAYOUT_MUTATION));
    function changesExpandedChatLayout(records) {
      for (const record of records) {
        if (record.type === 'attributes') return true;
        const added = record.addedNodes;
        const removed = record.removedNodes;
        // The composer seat can live inside the conversation scroll. Everything
        // else in that scroll is transcript content and cannot change our layout.
        if (record.target.closest?.('[data-conversation-scroll]')) {
          const seatAppeared = node => node.nodeType === 1
            && (node.matches('[data-composer-seat]') || !!node.querySelector('[data-composer-seat]'));
          for (let i = 0; i < added.length; i++) if (seatAppeared(added[i])) return true;
          for (let i = 0; i < removed.length; i++) if (seatAppeared(removed[i])) return true;
          continue;
        }
        for (let i = 0; i < added.length; i++) if (touchesLayout(added[i])) return true;
        for (let i = 0; i < removed.length; i++) if (touchesLayout(removed[i])) return true;
      }
      return false;
    }
    const FOLDED = 'data-minimalui-collapsed';
    const INTERACTIVE = 'button, a, input, textarea, select, [role="button"], [contenteditable="true"]';
    const PREVIEW_CONTROL = INTERACTIVE + ', summary, label, [role="link"], [role="menuitem"], [role="tab"], audio[controls], video[controls]';
    const TUCK_MS = 170;

    function previewDismissalBody(target) {
      if (target.closest?.(PREVIEW_CONTROL + ', .ann-change-layer, .ann-change-form')) return null;
      return target.closest?.('[data-textpreview-body]');
    }

    function labelChatTab(button, title) {
      const label = title?.trim() || '主聊天';
      button.firstChild.textContent = label;
      button.title = '主聊天 · ' + label;
      button.setAttribute('aria-label', button.title);
    }

    // Overlapping shell mounts share the same fullscreen dock. Only one controller
    // may own its tab, composer markers and document listeners at a time.
    const expandedChatMounts = new Map();

    function registerExpandedChat(start) {
      expandedChatMounts.set(start, null);
      if (expandedChatMounts.size === 1) expandedChatMounts.set(start, start());
      return () => {
        const stop = expandedChatMounts.get(start);
        expandedChatMounts.delete(start);
        if (!stop) return;
        const previous = stop();
        const next = expandedChatMounts.keys().next().value;
        if (next) expandedChatMounts.set(next, next(previous));
      };
    }

    function ExpandedChat({ useSessions }) {
      const sessionId = useSessions(state => Object.values(state.byId)
        .find(session => (session.retainedBy.mainView ?? 0) > 0)?.id);
      const title = useSessions(state => state.byId[sessionId]?.title);
      const titleRef = React.useRef(title);
      const tabRef = React.useRef(null);
      React.useLayoutEffect(() => {
        titleRef.current = title;
        if (tabRef.current) labelChatTab(tabRef.current, title);
      }, [title]);

      React.useLayoutEffect(() => {
        if (sessionId) return registerExpandedChat(mount);
      }, [sessionId]);

      function mount(previous) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'ann-chat-tab';
        button.setAttribute('data-window-drag-exclude', 'true');
        button.appendChild(document.createElement('span'));
        labelChatTab(button, titleRef.current);
        tabRef.current = button;
        const restoreButton = document.createElement('button');
        restoreButton.type = 'button';
        restoreButton.className = 'ann-composer-restore';
        restoreButton.title = '恢复侧栏输入框';
        restoreButton.setAttribute('aria-label', restoreButton.title);

        let panel = null;
        let strip = null;
        let conversation = null;
        let seat = null;
        let chatSelected = false;
        let minimized = false;
        let tucked = false;
        let hiding = false;
        let tuckAnimating = false;
        let tuckClamp = false;
        let tuckStyle = null;
        let previewPress = null;
        let activeFiles = '';
        let preferredPane = null;
        let frame = 0;
        const motion = window.matchMedia?.('(prefers-reduced-motion: reduce)');
        const resize = new ResizeObserver(schedule);
        const mutations = new MutationObserver(records => {
          if (records.every(record => record.target.closest?.('.ann-activity-dock'))) return;
          if (!changesExpandedChatLayout(records)) return;
          if (chatSelected && records.some(record =>
            record.attributeName === 'data-sidebar-right-flash'
            && panel?.contains(record.target)
            && record.target.closest(DOCK)
            && record.target.hasAttribute('data-sidebar-right-flash'))) {
            chatSelected = false;
          }
          schedule();
        });

        function clear() {
          resize.disconnect();
          panel?.removeAttribute(PANEL_MARK);
          conversation?.removeAttribute(CHAT_MARK);
          resetStages();
          seat?.removeAttribute(COMPOSER_MARK);
          seat?.removeAttribute(MINIMIZED_MARK);
          seat?.removeAttribute(FILE_MARK);
          preferredPane = null;
          restoreButton.remove();
          for (const edge of FRAME_EDGES) conversation?.style.removeProperty('--ann-frame-' + edge);
          panel = strip = conversation = seat = null;
        }

        function releaseTuck() {
          const node = tuckStyle;
          tuckStyle = null;
          if (!node) return;
          node.removeEventListener('transitionend', onTuckEnd);
          node.removeEventListener('transitioncancel', onTuckEnd);
          for (const name of ['max-height', 'overflow', 'opacity', 'transition']) node.style.removeProperty(name);
        }

        // The fold animation hands the collapsed height over to the tucked clamp.
        function onTuckEnd(event) {
          if (event.target !== tuckStyle) return;
          if (event.type === 'transitionend' && event.propertyName !== 'max-height') return;
          tuckAnimating = false;
          showSelection();
          releaseTuck();
        }

        function clearHiding() {
          hiding = false;
          seat?.removeEventListener('animationend', onHideEnd);
          seat?.removeEventListener('animationcancel', onHideEnd);
          motion?.removeEventListener('change', onMotionChange);
          seat?.removeAttribute(HIDING_MARK);
        }

        // Finish the minimize even if the browser interrupts the exit animation.
        function onHideEnd(event) {
          if (!hiding || event.animationName !== 'ann-composer-out' || event.target !== seat) return;
          clearHiding();
          showSelection();
        }

        function onMotionChange(event) {
          if (!hiding || !event.matches) return;
          clearHiding();
          showSelection();
        }

        function resetStages() {
          tucked = false;
          tuckAnimating = false;
          tuckClamp = false;
          clearPreviewPress();
          releaseTuck();
          clearHiding();
          seat?.removeAttribute(TUCKED_MARK);
        }

        function showSelection() {
          button.setAttribute('aria-pressed', String(chatSelected));
          panel?.toggleAttribute(PANEL_MARK, chatSelected);
          conversation?.toggleAttribute(CHAT_MARK, chatSelected);
          const floating = !chatSelected && (!minimized || hiding);
          const collapsed = !chatSelected && minimized && !hiding;
          const icon = !chatSelected && (minimized || hiding);
          seat?.toggleAttribute(COMPOSER_MARK, floating);
          seat?.toggleAttribute(TUCKED_MARK, floating && tucked && tuckClamp);
          seat?.toggleAttribute(MINIMIZED_MARK, collapsed);
          if (icon && conversation && restoreButton.parentElement !== conversation) conversation.append(restoreButton);
          if (!icon) restoreButton.remove();
        }

        /** The card child that carries the editor; clamping it folds the bar. */
        function editorOf(card) {
          return card?.querySelector(EDITOR)?.closest(CARD + ' > *') ?? null;
        }

        function tuck() {
          tucked = true;
          const card = seat?.querySelector(CARD);
          const editor = editorOf(card);
          const folded = !!card?.hasAttribute(FOLDED);
          // minimal-ui folds an empty draft with its own accordion; there the bar is what it
          // produces, so this plugin must not clamp on top of it.
          tuckClamp = !!editor && !folded;
          const height = tuckClamp && !motion?.matches ? editor.getBoundingClientRect().height : 0;
          if (height > 2) {
            tuckAnimating = true;
            tuckStyle = editor;
            editor.addEventListener('transitionend', onTuckEnd);
            editor.addEventListener('transitioncancel', onTuckEnd);
            editor.style.overflow = 'hidden';
            editor.style.transition = 'max-height ' + TUCK_MS + 'ms cubic-bezier(.25,.7,.3,1), opacity '
              + TUCK_MS + 'ms ease';
            editor.style.maxHeight = height + 'px';
            editor.getBoundingClientRect();
            editor.style.maxHeight = '0px';
            editor.style.opacity = '0';
          }
          showSelection();
        }

        function untuck(refocus) {
          tucked = false;
          tuckAnimating = false;
          tuckClamp = false;
          releaseTuck();
          showSelection();
          if (refocus) seat?.querySelector(EDITOR)?.focus({ preventScroll: true });
        }

        function minimizeComposer() {
          if (minimized) return;
          // Keep the tucked shape while the seat fades: releasing the clamp here would flash the
          // full bar for a frame and then fade it, which is the jump this animation avoids.
          tuckAnimating = false;
          minimized = true;
          if (motion?.matches || !seat) {
            showSelection();
            return;
          }
          hiding = true;
          seat.addEventListener('animationend', onHideEnd);
          seat.addEventListener('animationcancel', onHideEnd);
          motion?.addEventListener('change', onMotionChange);
          seat.setAttribute(HIDING_MARK, '');
          showSelection();
        }

        function restoreComposer() {
          if (!panel?.matches(EXPANDED_PANEL) || panel.closest(HIDDEN_REGION) || chatSelected) return;
          clearHiding();
          minimized = false;
          untuck(false);
          seat?.querySelector(EDITOR)?.focus({ preventScroll: true });
        }

        function capturePreviewPress(event) {
          if (!event.isPrimary) return;
          const body = previewDismissalBody(event.target);
          if (event.button === 0) rememberPane(event.target);
          const card = event.button === 0 && body && panel?.contains(body)
            ? seat?.querySelector(CARD + '[' + FOLDED + ']') : null;
          previewPress = card ? { card, pointerId: event.pointerId } : null;
        }

        function clearPreviewPress(event) {
          if (!event || previewPress?.pointerId === event.pointerId) previewPress = null;
        }

        function minimizeOnPreviewClick(event) {
          const wasFolded = previewPress && previewPress.card === seat?.querySelector(CARD)
            && (event.pointerId == null || event.pointerId === previewPress.pointerId);
          clearPreviewPress();
          if (minimized || chatSelected || event.detail === 0
            || !panel?.matches(EXPANDED_PANEL) || panel.closest(HIDDEN_REGION)) return;
          const body = previewDismissalBody(event.target);
          if (!body || !panel.contains(body) || !body.closest(DOCK)) return;
          const selection = window.getSelection();
          // A drag that ends on the page leaves a selection behind; that click belongs to the
          // annotation flow. A repeated click (detail >= 2) only ever selects a word, so it
          // still steps the composer down.
          if (event.detail < 2 && selection && !selection.isCollapsed && body.contains(selection.anchorNode)) return;
          const activity = seat?.querySelector('.ann-file-activity[open]');
          if (activity) activity.open = false;
          else if (tucked || wasFolded) minimizeComposer();
          else tuck();
        }

        function onSeatPointerDown(event) {
          if (!tucked || !seat?.contains(event.target)) return;
          const refocus = !event.target.closest?.(INTERACTIVE);
          // Keep the browser's mousedown default from blurring the editor we just refocused.
          if (refocus) event.preventDefault();
          untuck(refocus);
        }

        function onSeatFocusIn(event) {
          if (tucked && seat?.contains(event.target)) untuck(false);
        }

        function onDraftAdded(event) {
          if (panel?.contains(event.target) && (minimized || tucked || event.detail?.focus)) restoreComposer();
        }

        function onRequestOpened(event) {
          if (!chatSelected || !conversation?.contains(event.target)) return;
          chatSelected = false;
          resetStages();
          showSelection();
        }

        restoreButton.addEventListener('click', restoreComposer);

        button.addEventListener('click', event => {
          event.stopPropagation();
          if (!panel?.matches(EXPANDED_PANEL) || panel.closest(HIDDEN_REGION)) return;
          // Minimizing is a reading preference that survives a detour into chat; the icon
          // reappears when the user returns to the same file tab.
          chatSelected = true;
          resetStages();
          showSelection();
        });

        function rememberPane(target) {
          if (!panel?.contains(target)) return;
          const pane = target.closest?.(PANE);
          if (!pane || preferredPane === pane) return;
          preferredPane = pane;
          schedule();
        }

        function activateNativeTab(event) {
          if (!panel?.contains(event.target)) return;
          const tab = event.target.closest?.(NATIVE_TAB);
          if (!tab || event.target.closest('[data-dockkit-tab-close]')) return;
          if (event.type === 'keydown' && (event.target !== tab || event.isComposing
            || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey
            || (event.key !== 'Enter' && event.key !== ' '))) return;
          rememberPane(tab);
          if (!chatSelected) return;
          chatSelected = false;
          resetStages();
          showSelection();
        }

        function sync() {
          frame = 0;
          // A replaced composer detaches the clamped node without firing transitionend; recover
          // so tuckAnimating cannot stay stuck true and strand the stage machine.
          if (tuckStyle && !tuckStyle.isConnected) {
            tuckAnimating = false;
            releaseTuck();
          }
          const nextPanel = [...document.querySelectorAll(EXPANDED_PANEL)].find(node =>
            node.dataset.sidebarRightSession === sessionId && !node.closest(HIDDEN_REGION));
          const strips = [...nextPanel?.querySelectorAll(DOCK + ' [data-dockkit-strip]') ?? []]
            .filter(node => !node.closest(HIDDEN_REGION));
          const nextStrip = strips.find(node => node.closest('[data-dockkit-column="0"]:not([data-dockkit-float])'))
            ?? strips[0];
          const nextConversation = [...document.querySelectorAll('[data-conversation-content][data-conversation-session]')]
            .find(node => node.dataset.conversationSession === sessionId
              && node.dataset.contentPhase !== 'settling'
              && !node.closest('[data-rightbar-col], [data-global-panel], ' + HIDDEN_REGION));
          const nextSeat = nextConversation?.querySelector('[data-composer-seat]');
          if (!nextPanel || !nextStrip || !nextSeat) {
            clear();
            chatSelected = minimized = false;
            resetStages();
            button.remove();
            return;
          }

          const nextFiles = [...nextPanel.querySelectorAll(NATIVE_TAB + '[aria-selected="true"]')]
            .filter(node => !node.closest(HIDDEN_REGION)).map(node => node.dataset.dockkitTab).join('\n');
          if (panel !== nextPanel || activeFiles !== nextFiles) {
            chatSelected = false;
            resetStages();
          }
          activeFiles = nextFiles;
          if (panel !== nextPanel || strip !== nextStrip || conversation !== nextConversation || seat !== nextSeat) {
            clear();
            panel = nextPanel;
            strip = nextStrip;
            conversation = nextConversation;
            seat = nextSeat;
            resize.observe(panel);
            resize.observe(strip);
          }

          const anchors = [...panel.querySelectorAll(FILE_ANCHOR)].filter(anchor => {
            const preview = anchor.closest('[data-textpreview-url]');
            return preview && !preview.closest(HIDDEN_REGION) && preview.getClientRects().length;
          });
          const activeAnchor = panel.contains(preferredPane) && !preferredPane.closest(HIDDEN_REGION)
            ? anchors.find(anchor => anchor.closest(PANE) === preferredPane)
            : anchors[0];
          const path = activityPath(previewPath(activeAnchor, activeAnchor?.dataset.annFileAnchor), activeAnchor?.dataset.annHost);
          if (path && seat.getAttribute(FILE_MARK) !== path) seat.setAttribute(FILE_MARK, path);
          if (!path) seat.removeAttribute(FILE_MARK);

          // Stay outside DockKit's tab IDs so the last file stays selected and mounted.
          if (strip.firstElementChild !== button) strip.prepend(button);
          const bounds = panel.getBoundingClientRect();
          const edges = {
            left: bounds.left,
            top: strip.getBoundingClientRect().bottom,
            right: document.documentElement.clientWidth - bounds.right,
            bottom: document.documentElement.clientHeight - bounds.bottom,
          };
          for (const edge of FRAME_EDGES) conversation.style.setProperty('--ann-frame-' + edge, edges[edge] + 'px');
          showSelection();
        }

        function schedule() {
          if (!frame) frame = window.requestAnimationFrame(sync);
        }

        mutations.observe(document.body, {
          subtree: true,
          childList: true,
          attributes: true,
          attributeFilter: ['data-sidebar-right-open', 'data-sidebar-right-panel', 'data-sidebar-right-flash', 'data-content-phase',
            'hidden', 'inert', 'aria-hidden', 'aria-selected', 'data-ann-file-anchor', 'data-ann-host', 'data-textpreview-url'],
        });
        document.addEventListener(DRAFT_ADDED, onDraftAdded);
        document.addEventListener(REQUEST_OPENED, onRequestOpened);
        // Window capture runs before minimal-ui folds an empty card on document pointerdown.
        window.addEventListener('pointerdown', capturePreviewPress, true);
        window.addEventListener('pointercancel', clearPreviewPress, true);
        document.addEventListener('click', minimizeOnPreviewClick, true);
        document.addEventListener('click', activateNativeTab, true);
        document.addEventListener('keydown', activateNativeTab, true);
        document.addEventListener('pointerdown', onSeatPointerDown, true);
        document.addEventListener('focusin', onSeatFocusIn, true);
        window.addEventListener('resize', schedule);
        sync();
        // Ownership can hand over between mounts of the same session; the DOM nodes may be
        // re-resolved (or even regenerated) by sync(), so compare liveness and the selected
        // file set rather than node identity, which was too strict and dropped the stage.
        if (panel?.isConnected && conversation?.isConnected && activeFiles === previous?.activeFiles) {
          ({ chatSelected, minimized, tucked, tuckClamp } = previous);
          showSelection();
          if (previous.focusedTab) button.focus({ preventScroll: true });
          if (previous.focusedRestore && restoreButton.isConnected) restoreButton.focus({ preventScroll: true });
        }
        return () => {
          const focused = document.activeElement;
          const snapshot = {
            panel, conversation, activeFiles, chatSelected, minimized, tucked, tuckClamp,
            focusedTab: focused === button,
            focusedRestore: focused === restoreButton,
          };
          mutations.disconnect();
          document.removeEventListener(DRAFT_ADDED, onDraftAdded);
          document.removeEventListener(REQUEST_OPENED, onRequestOpened);
          window.removeEventListener('pointerdown', capturePreviewPress, true);
          window.removeEventListener('pointercancel', clearPreviewPress, true);
          document.removeEventListener('click', minimizeOnPreviewClick, true);
          document.removeEventListener('click', activateNativeTab, true);
          document.removeEventListener('keydown', activateNativeTab, true);
          document.removeEventListener('pointerdown', onSeatPointerDown, true);
          document.removeEventListener('focusin', onSeatFocusIn, true);
          window.removeEventListener('resize', schedule);
          if (frame) window.cancelAnimationFrame(frame);
          clear();
          button.remove();
          tabRef.current = null;
          return snapshot;
        };
      }

      return null;
    }

    return {
      inject: ['slots', 'uiConversation', 'sidebarRight', 'locale'],
      apply(ctx) {
        ctx.effect(installStyle);
        ctx.effect(() => () => unfinishedNotes.clear());
        for (const [language, copy] of Object.entries(activityCopy)) {
          ctx.effect(() => ctx.locale.register(ACTIVITY_NAMESPACE, language, copy));
        }
        ctx.slots.inject(ACTIVITY_SLOT, () => ctx.slots.register({
          name: ACTIVITY_SLOT, id: ACTIVITY_ID, order: 30, locale: ACTIVITY_NAMESPACE,
        }, props => h(FileActivityDock, { ...props,
          getQuestionPanels: () => ctx.get('userQuestionPanels'),
        })));
        ctx.effect(() => ctx.uiConversation.userText.register(requestRule));
        ctx.slots.inject('conversation.user.text.node', () => ctx.slots.register({
          name: 'conversation.user.text.node', key: REQUEST_NODE, priority: 100,
        }, props => h(RequestCard, { ...props, openFile: address => ctx.sidebarRight.openResource(address) })));
        ctx.slots.inject(SLOT, () => ctx.slots.register({
          name: SLOT,
          id: ENTRY_ID,
          order: -10,
        }, AnnotateAction));
        ctx.slots.inject(SLOT, () => ctx.slots.register({
          name: SLOT,
          id: 'local-annotate-request-change',
          locale: ACTIVITY_NAMESPACE,
          order: -9,
        }, RequestChange));
        ctx.slots.inject('shell.overlay', () => ctx.slots.register({
          name: 'shell.overlay',
          id: 'local-annotate-expanded-chat',
        }, ExpandedChat));
      },
    };
  },
});
