const copy = /** @type {HTMLInputElement} */ (document.getElementById("copy"));
const groups = /** @type {HTMLInputElement} */ (document.getElementById("groups"));
const status = /** @type {HTMLElement} */ (document.getElementById("status"));
/** @type {HTMLElement} */ (document.getElementById("version")).textContent = "Version " + chrome.runtime.getManifest().version;

chrome.storage.sync.get({ copyEnabled: true, groupsEnabled: false }).then((v) => {
  copy.checked = /** @type {boolean} */ (v.copyEnabled);
  groups.checked = /** @type {boolean} */ (v.groupsEnabled);
});

copy.addEventListener("change", async () => {
  await chrome.storage.sync.set({ copyEnabled: copy.checked });
  status.textContent = copy.checked ? "Copy is on." : "Copy is off.";
});

groups.addEventListener("change", async () => {
  await chrome.storage.sync.set({ groupsEnabled: groups.checked });
  status.textContent = groups.checked ? "Groups + Claude is on. Open a Todoist board to see the sidebar button." : "Groups + Claude is off.";
});
