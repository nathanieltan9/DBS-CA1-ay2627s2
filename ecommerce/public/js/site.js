/* Shared frontend components. Existing login/product APIs remain unchanged. */
window.Site = (() => {
  const $ = (selector, root = document) => root.querySelector(selector);
  const escape = (value = "") =>
    String(value ?? "").replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    );
  const icons = {
    drop: '<path d="M12 3C9 7 5 11 5 15a7 7 0 0 0 14 0c0-4-4-8-7-12Z"/><path d="M9 16a3 3 0 0 0 3 3"/>',
    search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
    grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    pen: '<path d="m15 4 5 5M4 20l5-1L20 8a3.5 3.5 0 0 0-5-5L4 14l-1 7Z"/>',
    review:
      '<path d="M21 11a8 8 0 0 1-8 8H7l-5 3 1-6a8 8 0 0 1-1-4 9 9 0 0 1 19-1Z"/><path d="M7 10h9M7 14h6"/>',
    logout: '<path d="M9 4H4v16h5M13 7l5 5-5 5M8 12h12"/>',
    menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
    close: '<path d="m6 6 12 12M6 18 18 6"/>',
    chart: '<path d="M4 3v17h17M8 15v-4M13 15V7M18 15V4"/>',
    check: '<path d="m5 12 4 4L20 5"/>',
    trash: '<path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7"/>',
    star: '<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9Z"/>',
    eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7h.01"/>',
    download: '<path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/>',
    users:
      '<circle cx="9" cy="7" r="4"/><path d="M2 21v-3a7 7 0 0 1 14 0v3M17 4a4 4 0 0 1 0 8M18 15a6 6 0 0 1 4 6"/>',
    bag: '<path d="M5 7h14l2 14H3L5 7ZM8 9V6a4 4 0 0 1 8 0v3"/>',
    calendar:
      '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 2v6M17 2v6M3 11h18"/>',
    chevron: '<path d="m9 5 7 7-7 7"/>',
  };
  const icon = (name, cls = "") =>
    `<svg class="icon ${cls}" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name] || icons.info}</svg>`;
  const user = () => ({
    id: Number(localStorage.getItem("memberId")) || 0,
    name: localStorage.getItem("username") || "Member",
    admin: Number(localStorage.getItem("role")) === 1,
  });
  const moneyFormatter = new Intl.NumberFormat("en-SG", {
    style: "currency",
    currency: "SGD",
  });
  const money = (value) =>
    moneyFormatter
      .formatToParts(Number(value) || 0)
      .map((part) => (part.type === "currency" ? "S$" : part.value))
      .join("");
  const date = (value) => {
    if (!value || !["string", "number"].includes(typeof value)) return "—";
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime())
      ? "—"
      : new Intl.DateTimeFormat("en-SG", {
          day: "numeric",
          month: "short",
          year: "numeric",
        }).format(parsed);
  };
  const dateTime = (value) => {
    if (!value || !["string", "number"].includes(typeof value)) return "—";
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime())
      ? "—"
      : new Intl.DateTimeFormat("en-SG", {
          day: "numeric",
          month: "short",
          year: "numeric",
          hour: "numeric",
          minute: "2-digit",
          second: "2-digit",
          hour12: true,
          timeZone: "Asia/Singapore",
        }).format(parsed);
  };
  const today = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  };
  const avatar = (name) =>
    `<span class="avatar" aria-hidden="true">${escape(
      String(name || "M")
        .slice(0, 2)
        .toUpperCase(),
    )}</span>`;
  const stars = (rating) =>
    `<span class="stars" role="img" aria-label="${Number(rating)} out of 5 stars">${"★".repeat(Number(rating))}<span class="unfilled">${"★".repeat(5 - Number(rating))}</span></span>`;
  let artId = 0;
  function bottle(index = 0, label = "HydroMax bottle") {
    const colours = [
      ["#306c71", "#123e46"],
      ["#d2a886", "#9c6f50"],
      ["#8da5b9", "#45647e"],
      ["#bbc3ae", "#65785a"],
      ["#aaa0bf", "#66577e"],
      ["#d5bbb4", "#a67369"],
    ];
    const [a, b] = colours[Math.abs(Number(index) || 0) % colours.length];
    const id = `bottle-${++artId}`;
    return `<svg class="bottle-art" role="img" aria-label="${escape(label)} illustration" viewBox="0 0 200 330"><defs><linearGradient id="${id}" x1="0" x2="1"><stop stop-color="${b}"/><stop offset=".3" stop-color="${a}"/><stop offset=".65" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><ellipse cx="100" cy="308" rx="53" ry="10" fill="#142833" opacity=".1"/><rect x="77" y="22" width="46" height="32" rx="9" fill="${b}"/><path d="M84 23V15a16 16 0 0 1 32 0v8" fill="none" stroke="${b}" stroke-width="7"/><path d="M79 53h42v19c0 10 28 14 28 39v170a20 20 0 0 1-20 20H71a20 20 0 0 1-20-20V111c0-25 28-29 28-39Z" fill="url(#${id})"/><path d="M68 117v150" stroke="white" stroke-opacity=".13" stroke-width="7" stroke-linecap="round"/><path d="M53 276h94" stroke="${b}" stroke-opacity=".5" stroke-width="3"/><text transform="translate(106 233) rotate(-90)" fill="white" fill-opacity=".77" font-family="Arial,sans-serif" font-size="11" font-weight="700" letter-spacing="4">HYDROMAX</text></svg>`;
  }
  function logout() {
    ["token", "memberId", "username", "role"].forEach((k) =>
      localStorage.removeItem(k),
    );
    location.assign("/auth/login/");
  }
  function requireSession(admin = false) {
    if (!localStorage.getItem("token")) {
      location.replace("/auth/login/?reason=session");
      return false;
    }
    if (admin && !user().admin) {
      location.replace("/product/retrieve/");
      return false;
    }
    return true;
  }
  async function api(path, options = {}) {
    const token = localStorage.getItem("token");
    const response = await fetch(path, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...options.headers,
      },
    });
    const data = await response.json().catch(() => ({}));
    if (!path.startsWith("/api/auth/") && response.status === 401) {
      ["token", "memberId", "username", "role"].forEach((k) =>
        localStorage.removeItem(k),
      );
      location.assign("/auth/login/?reason=session");
    }
    if (!response.ok || data.success === false)
      throw new Error(
        data.message || "Something went wrong. Please try again.",
      );
    return data;
  }
  let productRequest;
  const products = () =>
    (productRequest ||= api("/api/product/retrieve/all").then((data) =>
      data.products.map((p) => ({
        ...p,
        id: Number(p.id),
        unitPrice: Number(p.unit_price ?? p.unitPrice),
        stockQuantity: Number(p.stock_quantity ?? p.stockQuantity),
        productType: p.product_type ?? p.productType ?? "Bottle",
        imageUrl: p.image_url ?? p.imageUrl,
        manufacturedOn: p.manufactured_on ?? p.manufacturedOn,
      })),
    ));
  function message(element, text, type = "info") {
    if (!element) return;
    element.hidden = !text;
    element.className = `notice notice-${type}`;
    element.textContent = text;
    element.setAttribute("role", type === "error" ? "alert" : "status");
  }
  function toast(text) {
    let el = $("#siteToast");
    if (!el) {
      el = document.createElement("div");
      el.id = "siteToast";
      el.className = "toast";
      el.setAttribute("role", "status");
      document.body.append(el);
    }
    el.textContent = text;
    el.classList.add("visible");
    clearTimeout(el.timer);
    el.timer = setTimeout(() => el.classList.remove("visible"), 4000);
  }
  function busy(button, active, pending = "Saving…") {
    if (!button) return;
    if (active) {
      if (!button.dataset.original) button.dataset.original = button.innerHTML;
      button.disabled = true;
      button.innerHTML = `<span class="spinner" aria-hidden="true"></span>${escape(pending)}`;
    } else {
      button.disabled = false;
      if (button.dataset.original) {
        button.innerHTML = button.dataset.original;
        delete button.dataset.original;
      }
    }
  }
  function empty(
    title,
    description,
    link = "/product/retrieve/",
    action = "Browse products",
  ) {
    return `<div class="empty-state">${icon("review")}<h2>${escape(title)}</h2><p>${escape(description)}</p>${link ? `<a class="button button-primary" href="${escape(link)}">${escape(action)}</a>` : ""}</div>`;
  }
  function renderShell() {
    const nav = $("#siteHeader");
    if (!nav) return;
    const who = user();
    const page = document.body.dataset.page;
    const link = (href, label, selected) =>
      `<a class="nav-link${selected ? " active" : ""}"${selected ? ' aria-current="page"' : ""} href="${href}">${label}</a>`;
    const links = who.admin
      ? link(
          "/admin/dashboard/salesOrderSummary/",
          "Dashboard",
          page === "dashboard",
        )
      : link("/product/retrieve/", "Products", page === "products") +
        link(
          "/review/retrieve/all/",
          "My reviews",
          ["reviews", "create", "update", "delete"].includes(page),
        );
    const home = who.admin
      ? "/admin/dashboard/salesOrderSummary/"
      : "/product/retrieve/";
    nav.innerHTML = `<a class="skip-link" href="#main">Skip to content</a><header class="site-header"><div class="nav-inner"><a class="brand" href="${home}">${icon("drop")}<span>HydroMax Shop</span></a><button type="button" id="navToggle" class="icon-button mobile-toggle" aria-label="Open navigation" aria-expanded="false" aria-controls="mainNav">${icon("menu")}</button><nav id="mainNav" aria-label="Main navigation">${links}<div class="nav-account"><span>Welcome, <strong>${escape(who.name)}</strong></span><button class="icon-button" data-logout aria-label="Log out">Log out</button></div></nav></div></header>`;
    $("#navToggle").addEventListener("click", (e) => {
      const button = e.currentTarget;
      const open = button.getAttribute("aria-expanded") !== "true";
      button.setAttribute("aria-expanded", String(open));
      button.setAttribute(
        "aria-label",
        open ? "Close navigation" : "Open navigation",
      );
      $("#mainNav").classList.toggle("open", open);
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        $("#navToggle")?.setAttribute("aria-expanded", "false");
        $("#mainNav")?.classList.remove("open");
      }
    });
    $("[data-logout]")?.addEventListener("click", logout);
  }
  document.addEventListener("DOMContentLoaded", () => {
    renderShell();
    const footer = $("#siteFooter");
    if (footer)
      footer.innerHTML = `<div class="footer-inner"><p>© 2026 HydroMax Shop · ST0525 Database Systems CA1${document.body.dataset.page === "dashboard" ? " · Admin Panel" : ""}</p></div>`;
    document.querySelectorAll("[data-bottle]").forEach((el) => {
      el.innerHTML = bottle(el.dataset.bottle);
    });
    document.querySelectorAll("[data-icon]").forEach((el) => {
      el.innerHTML = icon(el.dataset.icon);
    });
    document.addEventListener("click", (e) => {
      const toggle = e.target.closest("[data-password-toggle]");
      if (toggle) {
        const input = document.getElementById(toggle.dataset.passwordToggle);
        const showing = input.type === "password";
        input.type = showing ? "text" : "password";
        toggle.setAttribute(
          "aria-label",
          showing ? "Hide password" : "Show password",
        );
        toggle.setAttribute("aria-pressed", String(showing));
      }
    });
  });
  return {
    $,
    escape,
    icon,
    user,
    money,
    date,
    dateTime,
    today,
    avatar,
    stars,
    bottle,
    logout,
    requireSession,
    api,
    products,
    message,
    toast,
    busy,
    empty,
  };
})();
