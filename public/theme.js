// Applies the visitor's saved theme before the page paints, so dark mode doesn't flash
// white first. Set by the theme toggle in the landing page navbar ("ll-theme").
try {
  if (localStorage.getItem("ll-theme") === "dark") {
    document.documentElement.classList.add("dark")
    var m = document.querySelector('meta[name="theme-color"]')
    if (m) m.setAttribute("content", "#0A130C")
  }
} catch (e) {}
