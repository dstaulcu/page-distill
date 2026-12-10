# Page Distill

A Firefox add-on that summarizes the page you're reading and answers your questions about it, using an AI you choose.

Page Distill is for people who read a lot of web pages and want the short version. It sits in a sidebar
next to the page and is given the text of the page you are looking at. Like any AI, it can also add things from
its own knowledge or get things wrong, so check anything important against the page.

## What it does

- **Gives you the short version.** One click turns a long page into findings, key points and next steps.
- **Answers your questions.** Ask about the page in plain words and watch the answer appear as it is written.
- **Works across pages.** Add more tabs to the same chat, or start a chat with no page at all.
- **Saves what you learned.** Export the summary, the page text and your questions and answers as a
  Markdown file (a simple text file with headings and lists that most note apps open).
- **Fixes wrong reads.** If it picks up the wrong part of a page, point at the right part once and it
  remembers that choice for the site.

Good to know: every reply has a **Copy** button (and so does each block of code), and the sidebar follows
your computer's light or dark theme.

## Get started

You need Firefox 109 or newer, and an AI to talk to. That can be a model running on your own computer with
[Ollama](https://ollama.com), or an account with a service that works like OpenAI.

1. Download the latest `distill-<version>.xpi` from [Releases](https://github.com/dstaulcu/page-distill/releases).
2. In Firefox, open `about:debugging#/runtime/this-firefox`, click **Load Temporary Add-on**, and choose the
   file. (The file is unsigned, so Firefox forgets it when it restarts. Load it again then.)
3. Click the Page Distill button on the toolbar to open the sidebar. A card says **Set up your AI provider**.
   Click **Open Settings**.
4. Pick your **Provider**. For Ollama, enter `http://localhost:11434` as the **Base URL** and choose a model.
   Click **Test Connection**, then **Save Settings**.
5. Open any web page, open the sidebar, and click **Summarize**.

Stuck? See [Troubleshooting](#troubleshooting).

---

## For administrators

### Install, update and remove

| Task | How |
|------|-----|
| **Install** | Load the `.xpi` from [Releases](https://github.com/dstaulcu/page-distill/releases) as shown above, or build it yourself (see [For developers](#for-developers)) and load `dist/manifest.json` instead. |
| **Keep it across restarts** | The release file is **unsigned**, so Firefox only loads it temporarily. A permanent install needs the add-on signed by Mozilla. |
| **Update** | Get the newer `.xpi` (or rebuild from source) and load it the same way. What changed in each version is in [CHANGELOG.md](CHANGELOG.md). |
| **Remove** | In `about:debugging#/runtime/this-firefox`, click **Remove** next to Page Distill, or restart Firefox. Removing the add-on removes the settings and key it stored in the Firefox profile. |

### Settings and defaults

Open them from the sidebar (**?** then **Settings**) or from Firefox's add-on page
(right-click the toolbar icon, **Manage Extension**, **Options**).

| Setting | Default | What it does |
|---------|---------|--------------|
| **Provider** | Ollama | **Ollama** for a model on your computer, or **OpenAI-compatible** for OpenAI, LM Studio and similar. The provider, not the address, decides Ollama-only behavior. |
| **Base URL** | empty | Where the AI server lives, for example `http://localhost:11434` or `https://api.openai.com`. Nothing works until this and the model are set. |
| **Model** | empty | The model to use. The list fills in once the address is right (**Refresh** reloads it). |
| **API Key** | none | Only for hosted services. Leave empty for a local Ollama. No `Authorization` header is sent when it is empty. |
| **Context window (tokens)** | 8192 | Ollama only. How much text the model reads at once. Long pages are shortened to fit, and the oldest chat turns are dropped first. Other providers are not fitted to a window, but with every provider a page is cut to its first 50,000 characters. |
| **Site Patterns** | none | Your own rules for which part of a site to read. Your rules always win over the built-in ones (`article` on Medium, then a general guess). |
| **Filename Pattern** | `YYYY-MM-DD-slugified-title` | How exported files are named. Tokens: `YYYY`, `MM`, `DD` (UTC date) and `slugified-title`. |
| **Frontmatter Fields** | all six | The header lines at the top of an export: title, author, source URL, publication date, capture date, site name. |
| **Enable debug logging** (under **Debugging**) | **off** | Writes diagnostic lines starting with `[Page Distill]` to the browser console. |

Also off by default: exporting the page content and the Q&A. In the sidebar, **Summary** is ticked and
**Content** and **Q&A** are not. Export saves a file in Firefox's download folder.

### Permissions, and what it reads, writes and sends

**Permissions** (in `manifest.json`):

| Permission | Why it is needed |
|------------|------------------|
| `storage` | Keeps your settings and your API key. |
| `downloads` | Saves exported Markdown files. |
| `activeTab` | Lets the add-on act on the tab you are on when you click its toolbar button. |
| All sites (`<all_urls>`) | A small script runs on every page so the add-on can read the page text when asked, and so it can reach whichever AI server address you enter. |

**What it reads.** While the sidebar is open it reads the text of the tab you are looking at, and of any
tabs you add to the chat, so it can show a preview and have the page ready. That text stays on your computer
until you click **Summarize** or send a question. It cannot read browser pages (`about:`, `moz-extension:`,
`chrome:`).

**What it writes.**

- *Settings* go to Firefox's extension storage (the "sync" area, falling back to local storage if that is
  full). The sidebar-only choices (which export boxes are ticked) are not saved.
- *Your API key* is kept apart from your other settings, in the add-on's local storage on this computer.
- *Chats and page text* are kept in memory only, per tab. They are gone when the tab closes or the add-on
  unloads.
- *Exports* are written to your downloads folder.

**What leaves the machine.** There is no analytics or tracking. Page Distill makes these requests:

| To | What is sent | When |
|----|--------------|------|
| **The AI server you configured** | The page text (at most 50,000 characters per page), your questions, the chat so far, the model name, and your API key if you set one. | When you click Summarize or send a message. |
| The same server | A one-word test message (`test`) to the chosen model. On a paid service this counts as a request. | When you click **Test Connection**. |
| The same server | A request for its model list (`/v1/models`), with your API key if you typed one. | When the Settings page opens, you change the address, or you click **Refresh**. |
| The site of each page in the chat | The sidebar shows a small site icon for each page in the chat. Firefox loads it from the address it reports for that tab. | When a page appears in the chat. |

With a local Ollama model, the first three never leave your computer. Firefox may copy settings kept in
the "sync" area to your other devices, depending on your Firefox Sync setup. The API key is not kept there.

### Troubleshooting

| What you see | What to do |
|--------------|------------|
| **Set up your AI provider** | The Base URL or Model is empty. Click **Open Settings**, fill them in, **Test Connection**, **Save Settings**. |
| **Couldn't reach Ollama at …** | Ollama is not running, or the address is wrong. Make sure Ollama is running (start it if not), then press **Retry**. |
| **Couldn't reach the AI provider at …** | Check the Base URL in Settings and your network or VPN, then press **Retry**. |
| **… rejected the request (401 or 403)** | The API key is missing or wrong. Fix it in Settings. |
| **… answered 404** | The Base URL or the model name is wrong. Check both in Settings. |
| **… stopped responding** | The server may still be loading the model. Wait a moment, then press **Retry**. A first request to a large model can be slow. |
| **… is rate limiting requests (429)** | Wait a moment, then press **Retry**. |
| **… reported an internal error (5xx)** | The problem is on the provider's side. Press **Retry**, or check the provider's status page. |
| **… answered with an error (another number)** | Check the Base URL, model name and API key in Settings. The number says what the provider objected to. |
| **The connection to … was lost while it was replying** | The server went away part way through. For Ollama, check it is still running. Otherwise check your network. Then press **Retry**. |
| **… sent an unexpected response that could not be read** | Check that the Base URL points at an OpenAI-compatible server and that **Provider** matches it. |
| **Retry is gone** | **Retry** stops being offered after three failures in a row. Fix the cause, then send a new message to start again. |
| **Navigate to a web page to get started** | Browser pages such as `about:addons` cannot be read. Open an ordinary web page. |
| The summary is about the wrong part of the page | Click **Not the right content? Pick the area** (it reads **Update selector** if you already saved one for the site), then click the part you want. It is remembered for that site. |
| **Content script did not respond** or **No response from content script** | Reload the page and try again. |
| A notice says only part of the page was read (for example "about 35%") | The page is longer than the model's context window. For Ollama, raise **Context window** if your model supports it. |
| **Nothing to export** | Summarize first, or tick **Content** or **Q&A**. The **Export** button stays off when no box is ticked. |
| The model list is empty | Enter the Base URL first (and, for a hosted service, the API key), then click **Refresh**. You can also type the model name. |

Still stuck? Turn on **Enable debug logging** in Settings, then look for lines starting with `[Page Distill]`.
Where they appear depends on the part that wrote them: the background page's console
(`about:debugging#/runtime/this-firefox`, then **Inspect** next to Page Distill), and the developer tools
console of the sidebar or the Settings page, and the web page's own developer console for lines from reading the page. Then [open an issue](https://github.com/dstaulcu/page-distill/issues).

---

## For developers

### How it works

Four isolated parts talk only by typed messages: a **background** page (the logic), a **content script**
in each tab (reads the page), the **sidebar** (the chat window) and the **options** page. The sequence
diagrams in [docs/how-it-works.md](docs/how-it-works.md) show the main flows: reading and summarizing a
page, exporting, picking a content area, and saving settings.

[CLAUDE.md](CLAUDE.md) has the conventions: the tests are the specification, features are tagged `CF-x` and
`SF-x`, and every user-visible change needs a CHANGELOG entry.

### Repo layout

```
manifest.json          Extension manifest (version lives here; package.json follows)
public/                Icons and the product name (_locales/en/messages.json)
src/background/        Logic: chat controller, extraction, settings, export, secure store, site patterns
src/content/           Per-tab script: page extraction, element picker, selector generator
src/sidebar/           Chat window, markdown rendering, theming (sidebar.css)
src/options/           Settings page
src/shared/            Message types, port protocol, providers, logger
scripts/release.mjs    Version bump, checks, build and .xpi packaging
docs/                  How-it-works diagrams
CHANGELOG.md           What changed in each release
```

### Build and test

Needs Node.js 18 or newer.

```bash
npm install
npm run dev                # development build with hot reload
npm run build              # production build into dist/
npm test                   # full test suite (the gate for "done")
npm run test:regression    # core-feature tests only
npm run typecheck          # type check (the build does not do this)
```

To try a build, open `about:debugging#/runtime/this-firefox`, click **Load Temporary Add-on**, and choose
`dist/manifest.json`.

### Release process

1. Add user-facing entries under `## [Unreleased]` in [CHANGELOG.md](CHANGELOG.md). Put a one-line
   summary a user can understand first, and technical detail after it.
2. Run `npm run release -- patch` (or `minor`, `major`, or an exact version). It bumps the version in
   `manifest.json` and `package.json`, runs the type check and the full tests, builds, and writes
   `web-ext-artifacts/distill-<version>.xpi` and `release-notes-<version>.md`. If a step fails, the
   version files are restored.
3. The script does not commit or tag. Commit the bump, tag `v<version>`, push, then publish with the
   `gh release create …` command the script prints.
4. Check that the README and the diagrams in `docs/` still match the code.

## License

The source is public on GitHub, and you are welcome to read it and run the add-on. No open-source
license has been chosen yet, so the author keeps all rights until one is added. The add-on is not published
to a package registry.
