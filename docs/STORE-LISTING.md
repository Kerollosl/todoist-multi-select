# Chrome Web Store listing: Todoist Task Toolkit

Placeholders to replace before submitting: `TODO_PRIVACY_URL`, `TODO_SUPPORT_URL`, `TODO_AUTHOR_NAME`
(also `homepage_url` in manifest.json, currently `https://todo-support-url.invalid/`, and the links in popup.html / options.html).

## Short description (132 chars max)
Copy selected Todoist tasks as a clean list, with an optional board-grouping helper. Unofficial; not affiliated with Todoist.

## Long description
Todoist Task Toolkit adds two things to Todoist in your browser.

Copy selected tasks (on by default)
Select several tasks, then press Ctrl/Cmd + Shift + C or use the floating button. The tasks are copied as a numbered list with their descriptions and links, and you are asked whether to mark them complete (the default answer is Keep). It also adds a Priority shortcut next to Todoist's own Labels button in the selection toolbar.

Groups + Claude (optional, off by default)
Turn it on in the extension options. On a board it adds a sidebar button that creates any missing Group 1, Group 2 and Group 3 sections, copies a sorting prompt to your clipboard and opens it in a new claude.ai chat for you to review and send. Requires a Claude account with the Todoist connector.

Unofficial. Not affiliated with, endorsed by or sponsored by Todoist (Doist) or Anthropic. Todoist and Claude are trademarks of their owners. Todoist and Claude change their pages often; if something stops working after an update, please contact support (TODO_SUPPORT_URL).

## Single purpose
Make selecting and organizing tasks on the Todoist web app faster: copy selected tasks as text and, if enabled, prepare board sections for a sorting request.

## Permission justifications
- clipboardWrite: place the copied task list on the clipboard when the user clicks Copy or uses the shortcut.
- storage: remember the two on/off options (sync).
- Host access app.todoist.com and todoist.com (content script): read the selection and add the Copy button and sidebar button.
- No remote code. No analytics.

## Privacy answers
- Data collected: none by the developer. No servers, no tracking, no account.
- Copied tasks go only to the user's clipboard.
- Groups + Claude (if enabled by the user): the extension puts a fixed sorting prompt and the current Todoist project link on the clipboard and in the address of a new claude.ai tab. It does not read the user's task contents for this. Once the user sends it, Claude and its Todoist connector handle the data under Anthropic's and Todoist's terms.
- Settings (two on/off flags) are stored in Chrome sync storage.
- Certify: not sold or shared, not used for unrelated purposes, not used for creditworthiness.

## Privacy policy text (host at TODO_PRIVACY_URL)
Todoist Task Toolkit does not collect, store on a server, sell or share personal data. Everything runs in your browser. Copying tasks places text on your clipboard only. Two settings are kept in Chrome storage. If you turn on Groups + Claude, the extension copies a request containing fixed instructions and your Todoist project link to your clipboard and opens it in a new claude.ai chat; once you send it, Claude and its Todoist connector process it under their own policies. You can turn the feature off any time. Contact: TODO_SUPPORT_URL.

## Assets (owner follow-up)
Screenshots 1280x800 and promo tile 440x280 are to be made by the owner. The store icon is icons/icon128.png.
