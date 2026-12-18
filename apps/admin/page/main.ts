// placeholder until the editor: proves the page loads behind access and can reach the api
const app = document.querySelector<HTMLElement>("#app");
if (app !== null) {
  const response = await fetch("/api/whoami");
  app.textContent = response.ok
    ? JSON.stringify(await response.json())
    : `the api returned ${response.status}`;
}
