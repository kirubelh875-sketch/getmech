// Sets the saved theme before the first paint. Kept in its own file so
// the Content Security Policy can block all inline scripts.
(function () {
  try {
    var t = localStorage.getItem("getmech:theme");
    if (t === "dark" || (!t && window.matchMedia("(prefers-color-scheme: dark)").matches)) {
      document.documentElement.setAttribute("data-theme", "dark");
    }
  } catch (e) {}
})();
