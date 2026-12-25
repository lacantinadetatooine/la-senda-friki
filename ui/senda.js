// Elementos compartidos. El tema es la única preferencia que se lee aquí.
const Senda = (() => {
  const root = document.documentElement;
  const tema = () => {
    try {
      return localStorage.getItem("lsf-theme");
    } catch {
      return null;
    }
  };
  root.classList.toggle("dark", tema() !== "light");
  const trazos = {
    agenda:
      "M5 4h14a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z M7 2v4 M17 2v4 M3 9h18 M7 13h2m3 0h5M7 17h2m3 0h5",
    cal: "M5 4h14a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z M7 2v4 M17 2v4 M3 9h18 M7 13h.2m4.7 0h.2m4.7 0h.2 M7 17h.2m4.7 0h.2",
    fav: "M12 21 3.8 13C-2 6.7 6.6.1 12 6.3 17.4.1 26 6.7 20.2 13Z",
    pass: "M6 2h12a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2Z M16 10a4 4 0 1 0-8 0 4 4 0 1 0 8 0 M8 10h8 M12 6q-3 4 0 8 3-4 0-8 M9 18h6",
    compass:
      "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M17 7l-3 7-7 3 3-7Z M10 10l4 4",
    sun: "M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0 M12 1v2m0 18v2M1 12h2m18 0h2 M4 4l1.5 1.5m13 13L20 20 M20 4l-1.5 1.5m-13 13L4 20",
    moon: "M20.9 14A9 9 0 0 1 10 3.1a9 9 0 1 0 10.9 10.9Z",
    search: "M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0 M16 16l5 5",
    grid: "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
    list: "M4 5h1m4 0h11 M4 12h1m4 0h11 M4 19h1m4 0h11",
    prev: "M15 5l-7 7 7 7",
    next: "M9 5l7 7-7 7",
    down: "M6 9l6 6 6-6",
    arrow: "M4 12h16m-7-7 7 7-7 7",
    external: "M6 18 18 6 M7 6h11v11",
    pin: "M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0",
    share:
      "M18 8a3 3 0 1 0 0-6 3 3 0 1 0 0 6M6 15a3 3 0 1 0 0-6 3 3 0 1 0 0 6 M18 22a3 3 0 1 0 0-6 3 3 0 1 0 0 6M8.6 10.5l6.8-4M8.6 13.5l6.8 4",
    lock: "M5 10h14v11H5z M8 10V7a4 4 0 0 1 8 0v3 M12 14v3",
    check: "M2 12a10 10 0 1 0 20 0 10 10 0 1 0-20 0M8 12l3 3 5-6",
    clock: "M2 12a10 10 0 1 0 20 0 10 10 0 1 0-20 0 M12 6v6l4 2",
    bag: "M9 6V3h6v3M5 22V10a7 5 0 0 1 14 0v12z M8 21v-6h8v6 M10 10h4",
    books: "M3 4h5v16H3z M8 4h5v16H8z M13 5l4-1 4 15-4 1Z",
    pen: "M3 21l1-5L17 3a2.8 2.8 0 0 1 4 4L8 20z M14 6l4 4 M14 21h7",
  };
  const icon = (n) =>
    '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' +
    trazos[n] +
    '"/></svg>';
  document.addEventListener("DOMContentLoaded", () => {
    for (const el of document.querySelectorAll("[data-icon]"))
      el.insertAdjacentHTML("afterbegin", icon(el.dataset.icon));
    const btn = document.getElementById("btnTema");
    function pintar() {
      const dark = root.classList.contains("dark");
      btn.innerHTML = icon(dark ? "sun" : "moon");
      btn.title = "Activar modo " + (dark ? "claro" : "oscuro");
      btn.setAttribute("aria-label", btn.title);
    }
    pintar();
    btn.onclick = () => {
      const oscuro = root.classList.toggle("dark");
      try {
        localStorage.setItem("lsf-theme", oscuro ? "dark" : "light");
      } catch {}
      pintar();
    };
  });
  return { icon };
})();
