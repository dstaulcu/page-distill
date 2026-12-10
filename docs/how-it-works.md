# How Page Distill works

This page shows the main flows as sequence diagrams. Names such as `init`, `extractRequested` and
`streamToken` are the message names used in the code (`src/shared/messages.ts` for one-shot messages,
`src/shared/port-protocol.ts` for the long-lived chat port).

## The parts

| Part | Where | Job |
|------|-------|-----|
| **Background** | `src/background/main.ts` | A persistent page. Wires the factories that hold the logic: chat controller, extraction service, settings manager, export manager, secure store. |
| **Content script** | `src/content/main.ts` | Runs in every page. Reads the page (Readability, then Markdown), runs the element picker, previews selectors. Answers messages from the background; its only direct storage read is the debug-logging flag. |
| **Sidebar** | `src/sidebar/sidebar.ts` | The chat window. Opens a port named `chat` to the background and renders what comes back. |
| **Options page** | `src/options/options.ts` | Settings. Saves through the background, never straight to storage. |

Per-tab chat state lives in memory in the background (`tab-state.ts`) and is dropped when the tab closes.

## Reading a page and summarizing it

Reading happens when the sidebar opens or the active tab changes. Nothing goes to the AI server until the
user clicks Summarize or sends a message.

```mermaid
sequenceDiagram
    actor User
    participant Sidebar
    participant Background as Background (chat controller)
    participant Content as Content script
    participant AI as AI server

    User->>Sidebar: Open the sidebar or switch tab
    Sidebar->>Background: init (tabId, url) over the chat port
    Background->>Content: extractRequested (selector from site patterns)
    Content-->>Background: article as Markdown, with a confidence rating
    Background-->>Sidebar: contextLoaded (title, excerpt, word count)
    User->>Sidebar: Click Summarize
    Sidebar->>Background: summarize
    Background->>AI: POST /v1/chat/completions (stream)
    AI-->>Background: tokens
    Background-->>Sidebar: streamStart, streamToken, streamEnd
    Note over Background,Sidebar: If the call fails, streamError carries a message that names the provider
```

Details worth knowing:

- The site pattern picks the selector. Your saved patterns beat the built-in ones, and the automatic
  headline list on front pages is used only when no selector or a built-in one applies (`autoSelect`).
- For the `ollama` provider the prompt is fitted to the context window before sending: the oldest chat
  turns go first, then long pages are shortened. Other providers are never trimmed.
- `provider-errors.ts` turns a failure (unreachable, timeout, 401/403, 404, 429, 5xx) into the sentence
  the user sees. After three failures in a row the controller stops offering Retry.

## Exporting to Markdown

The sidebar sends the conversation it is showing, because the background's copy is lost if that page was
unloaded. The page is read again so the export has fresh content.

```mermaid
sequenceDiagram
    actor User
    participant Sidebar
    participant Background as Background (export manager)
    participant Content as Content script
    participant Downloads as Firefox downloads

    User->>Sidebar: Tick Summary, Content, Q&A and click Export
    Sidebar->>Background: exportRequested (flags, messages on screen)
    Background->>Content: extractRequested
    Content-->>Background: article
    Note over Background: Build frontmatter and filename, then assemble Summary, Q&A, Content
    Background->>Downloads: download (Markdown blob, filename)
    Downloads-->>Background: started
    Background-->>Sidebar: reply to exportRequested: exportResult (filename)
    Sidebar-->>User: Saved (file name shown)
```

If no box is ticked the button is disabled, and the manager answers `nothing-to-export` instead of writing a
file that has only frontmatter. When the clipboard is the destination, the background sends `clipboardWrite`
to the sidebar, which writes it, because only a document context can reach the clipboard.

## Picking the content area

```mermaid
sequenceDiagram
    actor User
    participant Sidebar
    participant Background
    participant Content as Content script
    participant Storage as Extension storage

    User->>Sidebar: Click "Not the right content? Pick the area"
    Sidebar->>Background: pickerActivate (tabId)
    Background->>Content: pickerActivate
    User->>Content: Click the right element on the page
    Content-->>Background: pickerResult (selector, preview text)
    Background->>Storage: save site pattern for *://hostname/* (internal call, not a message)
    Background-->>Sidebar: pickerResult ok
    Sidebar->>Background: init (read the page again with the new selector)
```

## Saving settings and the API key

```mermaid
sequenceDiagram
    actor User
    participant Options as Options page
    participant Background
    participant Storage as Extension storage
    participant Secrets as Secure store
    participant AI as AI server

    User->>Options: Change provider, address or model, then Test Connection
    Options->>Background: connectionTest (baseUrl, key, model)
    Background->>AI: POST /v1/chat/completions ("test")
    AI-->>Background: response or error
    Background-->>Options: connectionTestResult
    User->>Options: Save Settings
    Options->>Background: settingsChanged
    Background->>Storage: save settings (sync area, local if full)
    Options->>Background: apiKeySave (only if a key was typed)
    Background->>Secrets: store the key under an opaque apiKeyRef
```

The settings hold only `apiKeyRef`. The Settings page also asks the AI server for `/v1/models` directly to
fill the model list.

## Keeping this page right

At each release, compare these diagrams with the code changes since the last tag and update any message
name, actor or step that has changed.
