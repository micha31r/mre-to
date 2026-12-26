// Shows the light or dark mode of the device, or the one that was chosen on the admin page.
const darkMode = matchMedia("(prefers-color-scheme: dark)");

function showTheme() {
  const chosen = location.pathname === "/admin" ? localStorage.getItem("heroui-theme") : null;
  const isChosen = chosen === "light" || chosen === "dark";
  const theme = isChosen ? chosen : darkMode.matches ? "dark" : "light";
  document.documentElement.className = theme;
  document.documentElement.dataset.theme = theme;
}

showTheme();
darkMode.addEventListener("change", showTheme);
