"use strict";
function buildPrompt(projectUrl) {
  return `Use the Todoist connector to organize my Todoist tasks so I can quickly and efficiently get them done. Apply the changes in Todoist.

Todoist project: ${projectUrl}

1. Read this project's current sections and all active tasks, including descriptions, subtasks, priorities, due dates, deadlines, and dependencies when available.
2. Move each task currently in No Section into one of the existing Group 1, Group 2, or Group 3 sections. Keep the section names exactly Group 1, Group 2, and Group 3. Choose practical groupings based on the tasks, such as quick wins, errands/communication, or focused work. Keep related tasks together and consider urgency and dependencies. Reuse these three sections; do not create more.
3. Within each group, manually order all its tasks from easiest and quickest to complete at the top to hardest or most time-consuming at the bottom. Use the actual task content to estimate effort, with required prerequisites before dependent tasks. Flag urgent deadlines in your summary so quick wins do not hide time-sensitive work.
4. Keep the section names exactly Group 1, Group 2, and Group 3. If any of these existing groups has a descriptive suffix, rename it to its exact numbered name. Do not add descriptive names or suffixes.
5. Preserve task IDs, titles, descriptions, subtasks, links, labels, priorities, dates, deadlines, reminders, and recurrence. Do not complete or delete tasks, change other projects or sections, or carry out the tasks themselves. If manual ordering is blocked by the current sort setting, explain the blocker rather than claiming the order changed.
6. Read back the results. Verify every task originally in No Section is accounted for exactly once, with no duplicates or missing tasks, and verify the final section names and task order. Report any task you could not move or order. Finish with a concise summary of each group and the first three tasks I should tackle.`;
}

// The content script copies the prompt first (it needs the Todoist page focused),
// then asks for the Claude tab. Nothing runs on claude.ai and nothing is sent for you.
chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (message.type !== 'tms-claude-prompt' && message.type !== 'tms-open-claude') return;
  const origin = sender.url && new URL(sender.url).origin;
  if (!['https://app.todoist.com', 'https://todoist.com'].includes(/** @type {string} */ (origin))) return;
  (async () => {
    const { groupsEnabled } = await chrome.storage.sync.get({ groupsEnabled: false });
    if (groupsEnabled !== true) throw new Error('Sort with Claude is turned off in the extension settings.');
    const project = new URL(message.projectUrl);
    if (project.origin !== origin || !/^\/app\/(inbox|project\/[^/]+)\/?$/.test(project.pathname)) throw new Error('Invalid Todoist project.');
    const prompt = buildPrompt(project.origin + project.pathname);
    if (message.type === 'tms-open-claude') await chrome.tabs.create({ url: `https://claude.ai/new?q=${encodeURIComponent(prompt)}` });
    respond({ ok: true, prompt });
  })().catch(error => respond({ ok: false, error: error.message }));
  return true;
});
