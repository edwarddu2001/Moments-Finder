const form = document.getElementById("settings") as HTMLFormElement;
const keyInput = document.getElementById("key") as HTMLInputElement;
const saved = document.getElementById("saved") as HTMLElement;

void chrome.storage.local.get("key").then(({ key }) => {
  keyInput.value = typeof key === "string" ? key : "";
});

form.addEventListener("submit", async event => {
  event.preventDefault();
  await chrome.storage.local.set({ key: keyInput.value.trim() });
  saved.textContent = "Saved";
});
