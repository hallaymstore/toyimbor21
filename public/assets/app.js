(function () {
  const API_BASE = "/api";
  const AUTH_KEY = "toyimbor_auth";
  const USER_KEY = "toyimbor_user";
  const COMPARE_KEY = "toyimbor_compare";
  const THEME_KEY = "toyimbor_theme";
  const page = document.body.dataset.page || "";
  const slotMeta = {
    morning: { label: "Ertalab", range: "09:00 - 13:00" },
    day: { label: "Kunduzgi", range: "14:00 - 18:00" },
    evening: { label: "Kechki", range: "19:00 - 23:00" }
  };

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

  function readStorage(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (error) {
      return fallback;
    }
  }

  const ToyimBor = {
    state: {
      settings: null,
      user: readStorage(USER_KEY, null),
      token: localStorage.getItem(AUTH_KEY) || "",
      compare: readStorage(COMPARE_KEY, []),
      theme: localStorage.getItem(THEME_KEY) || "light"
    },
    slotMeta,
    formatMoney,
    formatDate,
    showToast,
    api: {
      get: (url) => request(url),
      post: (url, body, options = {}) => request(url, { method: "POST", body, ...options }),
      put: (url, body, options = {}) => request(url, { method: "PUT", body, ...options }),
      patch: (url, body, options = {}) => request(url, { method: "PATCH", body, ...options })
    }
  };

  function formatMoney(value) {
    return `${Number(value || 0).toLocaleString("en-US")} so'm`;
  }

  function formatDate(value) {
    if (!value) {
      return "";
    }
    return new Intl.DateTimeFormat("uz-UZ", {
      year: "numeric",
      month: "long",
      day: "numeric"
    }).format(new Date(value));
  }

  function formatMonthLabel(monthToken) {
    const [year, month] = monthToken.split("-").map(Number);
    return new Intl.DateTimeFormat("uz-UZ", {
      month: "long",
      year: "numeric"
    }).format(new Date(year, month - 1, 1));
  }

  function showToast(message, type = "info") {
    const root = $("#toast-root") || createToastRoot();
    const toast = document.createElement("div");
    toast.className = `toast ${type}`;
    toast.textContent = message;
    root.appendChild(toast);
    setTimeout(() => {
      toast.remove();
    }, 3600);
  }

  function createToastRoot() {
    const root = document.createElement("div");
    root.id = "toast-root";
    root.className = "toast-root";
    document.body.appendChild(root);
    return root;
  }

  async function request(url, options = {}) {
    const headers = new Headers(options.headers || {});
    const isFormData = options.body instanceof FormData;
    if (!isFormData && !headers.has("Content-Type") && options.body) {
      headers.set("Content-Type", "application/json");
    }
    if (ToyimBor.state.token && !headers.has("Authorization")) {
      headers.set("Authorization", `Bearer ${ToyimBor.state.token}`);
    }

    const response = await fetch(`${API_BASE}${url}`, {
      ...options,
      headers,
      body: isFormData || !options.body ? options.body : JSON.stringify(options.body)
    });

    const contentType = response.headers.get("content-type") || "";
    const payload = contentType.includes("application/json") ? await response.json() : await response.text();
    if (!response.ok) {
      const message = typeof payload === "string" ? payload : payload.error || "Xatolik yuz berdi.";
      const error = new Error(message);
      error.status = response.status;
      error.payload = payload;
      throw error;
    }
    return payload;
  }

  function setAuth(token, user) {
    ToyimBor.state.token = token || "";
    ToyimBor.state.user = user || null;
    if (token) {
      localStorage.setItem(AUTH_KEY, token);
      localStorage.setItem(USER_KEY, JSON.stringify(user || null));
    } else {
      localStorage.removeItem(AUTH_KEY);
      localStorage.removeItem(USER_KEY);
    }
  }

  function applyTheme(theme) {
    const nextTheme = theme === "dark" ? "dark" : "light";
    ToyimBor.state.theme = nextTheme;
    document.documentElement.dataset.theme = nextTheme;
    localStorage.setItem(THEME_KEY, nextTheme);
    $$("[data-theme-label]").forEach((toggleText) => {
      toggleText.textContent = nextTheme === "dark" ? "Kunduzgi rejim" : "Tungi rejim";
    });
  }

  function toggleTheme() {
    applyTheme(ToyimBor.state.theme === "dark" ? "light" : "dark");
  }

  function saveCompare() {
    localStorage.setItem(COMPARE_KEY, JSON.stringify(ToyimBor.state.compare));
    syncCompareBar();
  }

  function isCompared(id) {
    return ToyimBor.state.compare.some((item) => item.id === id);
  }

  function toggleCompare(item) {
    if (isCompared(item.id)) {
      ToyimBor.state.compare = ToyimBor.state.compare.filter((entry) => entry.id !== item.id);
    } else {
      ToyimBor.state.compare = [...ToyimBor.state.compare, item].slice(-3);
    }
    saveCompare();
  }

  function redirectForRole(role) {
    if (role === "admin") {
      window.location.href = "/admin-dashboard.html";
      return;
    }
    if (role === "venue") {
      window.location.href = "/toyxona-dashboard.html";
      return;
    }
    window.location.href = "/fotograf-dashboard.html";
  }

  function logout() {
    setAuth("", null);
    window.location.href = "/login.html";
  }

  function detailHref(type, id) {
    return type === "venue" ? `/toyxona.html?id=${id}` : `/fotograf.html?id=${id}`;
  }

  function comparePayload(item, type) {
    return {
      id: item._id || item.id,
      type,
      name: item.name,
      href: detailHref(type, item._id || item.id),
      price: type === "venue" ? formatMoney(item.pricePerPerson) : `${formatMoney(item.startingPrice)} dan`
    };
  }

  function renderHeader() {
    const settings = ToyimBor.state.settings || {
      siteName: "ToyimBor",
      tagline: "Premium wedding marketplace",
      logo: { url: "/assets/logo.svg" }
    };
    const currentPath = window.location.pathname;
    const navItems = [
      { href: "/index.html", label: "Bosh sahifa" },
      { href: "/toyxonalar.html", label: "To'yxonalar" },
      { href: "/fotograflar.html", label: "Fotograflar" },
      { href: "/search.html", label: "Qidiruv" },
      { href: "/profile.html", label: "So'rovlarim" }
    ];

    const header = $("#site-header");
    if (!header) {
      return;
    }

    header.className = "site-header";
    header.innerHTML = `
      <div class="site-header__inner">
        <a class="brand" href="/index.html">
          <img src="${settings.logo?.url || "/assets/logo.svg"}" alt="${settings.siteName}">
          <span class="brand__text">
            <span class="brand__title">${settings.siteName}</span>
            <span class="brand__tag">${settings.tagline || "Premium wedding marketplace"}</span>
          </span>
        </a>
        <nav class="nav">
          ${navItems
            .map(
              (item) => `
                <a class="${currentPath === item.href ? "is-active" : ""}" href="${item.href}">${item.label}</a>
              `
            )
            .join("")}
        </nav>
        <div class="header-actions">
          <a class="button-light" href="/profile.html">Profile</a>
          ${
            ToyimBor.state.user
              ? `<a class="button-light" href="${dashboardHrefForUser()}">Kabinet</a>
                 <button class="button-ghost" type="button" data-action="logout">Hisobdan chiqish</button>`
              : `<a class="button" href="/login.html">Kirish</a>`
          }
          <button class="button-ghost" type="button" data-action="toggle-theme"><span data-theme-label>${ToyimBor.state.theme === "dark" ? "Kunduzgi rejim" : "Tungi rejim"}</span></button>
          <button class="menu-toggle" type="button" id="mobile-menu-toggle" aria-label="Menyu">☰</button>
        </div>
      </div>
      <div class="mobile-menu" id="mobile-menu" hidden>
        ${navItems.map((item) => `<a href="${item.href}">${item.label}</a>`).join("")}
        ${
          ToyimBor.state.user
            ? `<a href="${dashboardHrefForUser()}">Dashboard</a><a href="/profile.html">Profile</a><a href="#" data-action="logout">Chiqish</a>`
            : `<a href="/login.html">Kirish</a><a href="/profile.html">Profile</a>`
        }
        <button class="button-ghost" type="button" data-action="toggle-theme"><span data-theme-label>${ToyimBor.state.theme === "dark" ? "Kunduzgi rejim" : "Tungi rejim"}</span></button>
      </div>
    `;
  }

  function dashboardHrefForUser() {
    if (!ToyimBor.state.user) {
      return "/login.html";
    }
    if (ToyimBor.state.user.role === "admin") {
      return "/admin-dashboard.html";
    }
    if (ToyimBor.state.user.role === "venue") {
      return "/toyxona-dashboard.html";
    }
    return "/fotograf-dashboard.html";
  }

  function renderFooter() {
    const settings = ToyimBor.state.settings || {};
    const footer = $("#site-footer");
    if (!footer) {
      return;
    }
    footer.className = "footer";
    footer.innerHTML = `
      <div class="footer-card">
        <div class="brand">
          <img src="${settings.logo?.url || "/assets/logo.svg"}" alt="${settings.siteName || "ToyimBor"}">
          <span class="brand__text">
            <span class="brand__title">${settings.siteName || "ToyimBor"}</span>
            <span class="brand__tag">${settings.tagline || "Premium wedding marketplace"}</span>
          </span>
        </div>
        <p class="footer-copy">${settings.description || "ToyimBor to'yxona, fotograf va booking boshqaruvini yagona ekotizimga birlashtiradi."}</p>
        <form class="form-grid" data-subscribe-form>
          <input class="input" type="text" name="name" placeholder="Ismingiz">
          <input class="input" type="email" name="email" placeholder="Email manzil">
          <input class="input" type="tel" name="phone" placeholder="Telefon raqam">
          <input type="hidden" name="source" value="footer">
          <button class="button" type="submit">Yangiliklarga obuna</button>
        </form>
        <div class="footer-meta">
          <span>${settings.contactPhone || "+998 90 000 00 00"}</span>
          <span>${settings.supportEmail || "support@toyimbor.uz"}</span>
          <span>${settings.address || "Toshkent, O'zbekiston"}</span>
        </div>
      </div>
    `;
  }

  function syncCompareBar() {
    const bar = $("#compare-bar");
    if (!bar) {
      return;
    }
    const items = ToyimBor.state.compare;
    bar.hidden = items.length === 0;
    if (!items.length) {
      bar.innerHTML = "";
      return;
    }
    bar.innerHTML = `
      <div class="split">
        <div>
          <div class="list-title">Saqlangan tanlovlar</div>
          <div class="list-subtitle">${items.map((item) => item.name).join(" • ")}</div>
        </div>
        <div class="inline-actions">
          <a class="button-light" href="/search.html">Taqqoslab ko'rish</a>
          <button class="button-ghost" type="button" id="clear-compare">Tozalash</button>
        </div>
      </div>
    `;
  }

  function renderCard(item, type) {
    const isVenue = type === "venue";
    const id = item._id || item.id;
    const compareLabel = isCompared(id) ? "Tanlovdan olish" : "Saqlash";
    const price = isVenue ? `${formatMoney(item.pricePerPerson)} / odam` : `${formatMoney(item.startingPrice)} dan`;
    const meta = isVenue
      ? [`${item.city || "Toshkent"} · ${item.district || "Markaz"}`, `${item.capacity || 0} kishi`, `⭐ ${Number(item.rating || 0).toFixed(1)} (${item.reviewCount || 0})`]
      : [`${item.city || "Toshkent"} · ${item.specialty || "Wedding"}`, `${item.experienceYears || 0} yil tajriba`, `⭐ ${Number(item.rating || 0).toFixed(1)} (${item.reviewCount || 0})`];

    return `
      <article class="card listing-card">
        <div class="card-media">
          <img src="${item.heroImageUrl || item.heroImage?.url || "/assets/placeholders/hero-ribbon.svg"}" alt="${item.name}">
        </div>
        <div class="badge-row">
          ${item.isFeatured ? `<span class="badge">Featured</span>` : ""}
          <span class="chip">${isVenue ? "To'yxona" : "Fotograf"}</span>
        </div>
        <div class="stack">
          <h3 class="card-title">${item.name}</h3>
          <div class="card-meta">${meta.map((entry) => `<span>${entry}</span>`).join("")}</div>
          <p class="card-copy">${item.summary || item.description || "Premium xizmatlar va qulay bron jarayoni."}</p>
          <div class="badge-row">
            ${(isVenue ? item.amenities || [] : item.equipment || item.serviceCities || [])
              .slice(0, 3)
              .map((entry) => `<span class="chip">${entry}</span>`)
              .join("")}
          </div>
        </div>
        <div class="split">
          <div class="card-price">${price}</div>
          <div class="inline-actions">
            <button class="button-ghost" type="button" data-action="compare" data-type="${type}" data-id="${id}">${compareLabel}</button>
            <a class="button" href="${detailHref(type, id)}">Ko'rish</a>
          </div>
        </div>
      </article>
    `;
  }

  function renderEmpty(message) {
    return `<div class="empty-state">${message}</div>`;
  }

  function setTheme() {
    const color = ToyimBor.state.settings?.primaryColor || "#0f766e";
    document.documentElement.style.setProperty("--brand", color);
  }

  function renderStars(value) {
    const rating = Number(value || 0);
    return Array.from({ length: 5 }, (_, index) => (index < rating ? "★" : "☆")).join("");
  }

  function bindSubscriptionForms() {
    document.querySelectorAll("[data-subscribe-form]").forEach((form) => {
      if (form.dataset.bound === "true") {
        return;
      }
      form.dataset.bound = "true";
      form.addEventListener("submit", async (event) => {
        event.preventDefault();
        const payload = Object.fromEntries(new FormData(form).entries());
        try {
          const response = await ToyimBor.api.post("/subscriptions", payload);
          showToast(response.message, "success");
          form.reset();
        } catch (error) {
          showToast(error.message, "error");
        }
      });
    });
  }

  async function loadReviews(vendorType, vendorId) {
    const scoreTarget = $("#review-score");
    const listTarget = $("#review-list");
    if (!scoreTarget || !listTarget) {
      return;
    }
    const response = await ToyimBor.api.get(`/reviews/${vendorType}/${vendorId}`);
    scoreTarget.innerHTML = `
      <div class="split">
        <div>
          <div class="metric-value">${Number(response.averageRating || 0).toFixed(1)}</div>
          <div class="list-subtitle">${renderStars(Math.round(response.averageRating || 0))} · ${response.reviewCount || 0} ta sharh</div>
        </div>
        <div class="value-pill">1-5 yulduzli baho</div>
      </div>
    `;
    if ($("#detail-rating")) {
      $("#detail-rating").textContent = `⭐ ${Number(response.averageRating || 0).toFixed(1)} · ${response.reviewCount || 0} ta sharh`;
    }
    listTarget.innerHTML = response.items.length
      ? response.items
          .map(
            (item) => `
              <article class="panel review-card">
                <div class="split">
                  <div>
                    <div class="list-title">${item.customerName}</div>
                    <div class="list-subtitle">${formatDate(item.createdAt)}</div>
                  </div>
                  <div class="review-stars">${renderStars(item.rating)}</div>
                </div>
                <p class="section-copy">${item.comment}</p>
              </article>
            `
          )
          .join("")
      : renderEmpty("Hozircha sharh yozilmagan.");
  }

  async function loadSettings() {
    try {
      ToyimBor.state.settings = await ToyimBor.api.get("/settings");
      setTheme();
    } catch (error) {
      showToast("Sozlamalar yuklanmadi, demo ko'rinish ishlayapti.", "error");
    }
  }

  async function loadCurrentUser() {
    if (!ToyimBor.state.token) {
      ToyimBor.state.user = null;
      localStorage.removeItem(USER_KEY);
      return;
    }
    try {
      const response = await ToyimBor.api.get("/me");
      ToyimBor.state.user = response.user;
      localStorage.setItem(USER_KEY, JSON.stringify(response.user));
    } catch (error) {
      if (error.status === 401) {
        setAuth("", null);
      }
    }
  }

  function getMonthToken(offset = 0) {
    const now = new Date();
    const target = new Date(now.getFullYear(), now.getMonth() + offset, 1);
    return `${target.getFullYear()}-${String(target.getMonth() + 1).padStart(2, "0")}`;
  }

  function renderCalendar(container, availability, selectedDate, onSelectDate) {
    if (!container || !availability) {
      return;
    }
    const [year, month] = availability.month.split("-").map(Number);
    const firstDay = new Date(year, month - 1, 1);
    const lastDay = new Date(year, month, 0);
    const offset = (firstDay.getDay() + 6) % 7;
    const totalCells = Math.ceil((offset + lastDay.getDate()) / 7) * 7;
    const labels = ["Du", "Se", "Ch", "Pa", "Ju", "Sh", "Ya"];
    const days = [];

    for (let index = 0; index < totalCells; index += 1) {
      const dayNumber = index - offset + 1;
      const inMonth = dayNumber > 0 && dayNumber <= lastDay.getDate();
      if (!inMonth) {
        days.push(`<button class="calendar-day is-muted" type="button" disabled></button>`);
        continue;
      }

      const date = `${availability.month}-${String(dayNumber).padStart(2, "0")}`;
      const slotState = availability.days[date] || {};
      const busyCount = Object.keys(slotMeta).filter((key) => slotState[key]).length;
      const freeCount = Object.keys(slotMeta).length - busyCount;
      const dots = Object.keys(slotMeta)
        .map((key) => `<span class="day-slot-dot ${slotState[key]?.status || ""}"></span>`)
        .join("");
      days.push(`
        <button class="calendar-day ${selectedDate === date ? "is-selected" : ""} ${freeCount === 0 ? "is-full" : ""}" type="button" ${freeCount === 0 ? "disabled" : ""} data-date="${date}">
          <span class="day-num">${dayNumber}</span>
          <span class="day-caption">${freeCount > 0 ? `${freeCount} ta bo'sh` : "Band"}</span>
          <span class="day-slots">${dots}</span>
        </button>
      `);
    }

    container.innerHTML = `
      <div class="calendar">
        <div class="calendar-head">
          <strong>${formatMonthLabel(availability.month)}</strong>
        </div>
        <div class="calendar-grid">
          ${labels.map((label) => `<span class="calendar-label">${label}</span>`).join("")}
          ${days.join("")}
        </div>
      </div>
    `;

    $$("[data-date]", container).forEach((button) => {
      button.addEventListener("click", () => onSelectDate(button.dataset.date));
    });
  }

  function renderSlots(container, availability, selectedDate, selectedSlot, onSelectSlot) {
    if (!container) {
      return;
    }
    if (!selectedDate) {
      container.innerHTML = renderEmpty("1-qadam: kalendardan qulay kunni tanlang.");
      return;
    }
    const dayState = availability.days[selectedDate] || {};
    container.innerHTML = Object.entries(slotMeta)
      .map(([key, meta]) => {
        const booking = dayState[key];
        const busy = Boolean(booking);
        const label = booking?.status === "pending" ? "So'rov kutilyapti" : booking?.status === "approved" ? "Tasdiqlangan" : booking?.status === "offline" ? "Offline band" : "Bo'sh";
        return `
          <button class="slot-card ${busy ? "is-busy" : ""} ${selectedSlot === key ? "is-active" : ""}" type="button" ${busy ? "disabled" : ""} data-slot="${key}">
            <div>
              <div class="slot-title">${meta.label}</div>
              <div class="slot-copy">${meta.range}</div>
            </div>
            <span class="status-badge ${booking?.status || "approved"}">${busy ? label : "Bo'sh"}</span>
          </button>
        `;
      })
      .join("");

    $$("[data-slot]", container).forEach((button) => {
      button.addEventListener("click", () => onSelectSlot(button.dataset.slot));
    });
  }

  async function hydrateDiscoverySections(data) {
    const venueTarget = $("#featured-venues");
    const photoTarget = $("#featured-photographers");
    const metricsTarget = $("#landing-metrics");
    const homeTarget = $("#home-curated");

    if (venueTarget) {
      venueTarget.innerHTML = data.featuredVenues.length
        ? data.featuredVenues.slice(0, 3).map((item) => renderCard(item, "venue")).join("")
        : renderEmpty("Hozircha to'yxonalar qo'shilmagan.");
    }
    if (photoTarget) {
      photoTarget.innerHTML = data.featuredPhotographers.length
        ? data.featuredPhotographers.slice(0, 3).map((item) => renderCard(item, "photographer")).join("")
        : renderEmpty("Hozircha fotograflar qo'shilmagan.");
    }
    if (metricsTarget) {
      metricsTarget.innerHTML = `
        <div class="metric-card"><span class="metric-value">${data.stats.totalVenues || 0}+</span><span class="metric-label">Faol to'yxona</span></div>
        <div class="metric-card"><span class="metric-value">${data.stats.totalPhotographers || 0}+</span><span class="metric-label">Faol fotograf</span></div>
        <div class="metric-card"><span class="metric-value">${data.stats.totalBookings || 0}</span><span class="metric-label">Umumiy bron</span></div>
        <div class="metric-card"><span class="metric-value">${data.stats.pendingBookings || 0}</span><span class="metric-label">Kutilayotgan so'rov</span></div>
      `;
    }
    if (homeTarget) {
      homeTarget.innerHTML = [...data.featuredVenues.slice(0, 2), ...data.featuredPhotographers.slice(0, 2)]
        .map((item) => renderCard(item, item.vendorType))
        .join("");
    }
  }

  async function initLandingLikePage() {
    const data = await ToyimBor.api.get("/discovery");
    const settings = data.settings || ToyimBor.state.settings || {};

    const heroName = $("#hero-site-name");
    const heroTitle = $("#hero-title");
    const heroSubtitle = $("#hero-subtitle");
    const heroVideo = $("#hero-video");
    if (heroName) heroName.textContent = settings.siteName || "ToyimBor";
    if (heroTitle) heroTitle.textContent = settings.heroTitle || "To'yingizga mos maskan va ijodkorni premium uslubda toping";
    if (heroSubtitle) heroSubtitle.textContent = settings.heroSubtitle || "ToyimBor orqali tez bron qiling.";
    if (heroVideo && settings.heroVideo?.url) {
      heroVideo.src = settings.heroVideo.url;
      heroVideo.classList.remove("hidden");
    }

    const quickSearch = $("#hero-search-form");
    if (quickSearch) {
      quickSearch.addEventListener("submit", (event) => {
        event.preventDefault();
        const form = new FormData(quickSearch);
        const q = new URLSearchParams({
          q: String(form.get("q") || ""),
          city: String(form.get("city") || "")
        });
        window.location.href = `/search.html?${q.toString()}`;
      });
    }

    await hydrateDiscoverySections(data);
  }

  async function initListings(type) {
    const isVenue = type === "venue";
    const form = $("#filter-form");
    const resultMeta = $("#results-meta");
    const results = $("#results-grid");
    if (!form || !results) {
      return;
    }

    const load = async () => {
      const params = new URLSearchParams(new FormData(form));
      const endpoint = isVenue ? "/venues" : "/photographers";
      const response = await ToyimBor.api.get(`${endpoint}?${params.toString()}`);
      results.innerHTML = response.items.length
        ? response.items.map((item) => renderCard(item, type)).join("")
        : renderEmpty(`Filtrlarga mos ${isVenue ? "to'yxona" : "fotograf"} topilmadi.`);
      if (resultMeta) {
        resultMeta.textContent = `${response.total} ta natija topildi`;
      }
    };

    form.addEventListener("submit", (event) => {
      event.preventDefault();
      load().catch((error) => showToast(error.message, "error"));
    });

    await load();
  }

  async function initSearch() {
    const form = $("#search-form");
    const venueTarget = $("#search-venues");
    const photoTarget = $("#search-photographers");
    if (!form || !venueTarget || !photoTarget) {
      return;
    }

    const initialParams = new URLSearchParams(window.location.search);
    ["q", "city"].forEach((key) => {
      const field = form.elements.namedItem(key);
      if (field && initialParams.get(key)) {
        field.value = initialParams.get(key);
      }
    });

    const run = async () => {
      const params = new URLSearchParams(new FormData(form));
      const response = await ToyimBor.api.get(`/search?${params.toString()}`);
      venueTarget.innerHTML = response.venues.length ? response.venues.map((item) => renderCard(item, "venue")).join("") : renderEmpty("To'yxona topilmadi.");
      photoTarget.innerHTML = response.photographers.length ? response.photographers.map((item) => renderCard(item, "photographer")).join("") : renderEmpty("Fotograf topilmadi.");
    };

    form.addEventListener("submit", (event) => {
      event.preventDefault();
      run().catch((error) => showToast(error.message, "error"));
    });
    await run();
  }

  async function initDetail(type) {
    const params = new URLSearchParams(window.location.search);
    let id = params.get("id");
    if (!id) {
      const fallback = await ToyimBor.api.get(type === "venue" ? "/venues" : "/photographers");
      id = fallback.items[0]?._id;
      if (!id) {
        $("#detail-content").innerHTML = renderEmpty("Profil topilmadi.");
        return;
      }
    }

    const response = await ToyimBor.api.get(type === "venue" ? `/venues/${id}` : `/photographers/${id}`);
    const item = response.item;

    $("#detail-title").textContent = item.name;
    $("#detail-summary").textContent = item.summary || item.description || "Premium xizmat va tez booking oqimi.";
    $("#detail-location").textContent = `${item.city || "Toshkent"}${item.district ? `, ${item.district}` : ""}`;
    $("#detail-price").textContent = type === "venue" ? `${formatMoney(item.pricePerPerson)} / odam` : `${formatMoney(item.startingPrice)} dan`;
    if ($("#detail-rating")) {
      $("#detail-rating").textContent = `⭐ ${Number(item.rating || 0).toFixed(1)} · ${item.reviewCount || 0} ta sharh`;
    }
    $("#detail-primary-image").innerHTML = `<img src="${item.heroImageUrl}" alt="${item.name}">`;
    $("#detail-gallery").innerHTML = (item.galleryUrls?.length ? item.galleryUrls : [item.heroImageUrl])
      .slice(0, 5)
      .map((url) => `<img src="${url}" alt="${item.name}">`)
      .join("");

    const facts = type === "venue"
      ? [
          `Sig'im: ${item.capacity || 0} kishi`,
          `Minimal: ${item.minCapacity || 0} kishi`,
          `Zal: ${item.hallCount || 1} ta`,
          `Parking: ${item.parkingSpaces || 0} ta`
        ]
      : [
          `Yo'nalish: ${item.specialty || "Wedding"}`,
          `Tajriba: ${item.experienceYears || 0} yil`,
          `Jamoa: ${item.teamSize || 1} kishi`,
          `Topshirish: ${item.turnaroundDays || 0} kun`
        ];
    $("#detail-facts").innerHTML = facts.map((entry) => `<span class="chip">${entry}</span>`).join("");
    $("#detail-tags").innerHTML = (type === "venue" ? item.amenities || [] : item.equipment || item.serviceCities || [])
      .slice(0, 6)
      .map((entry) => `<span class="chip">${entry}</span>`)
      .join("");

    $("#similar-results").innerHTML = response.similar.length
      ? response.similar.map((entry) => renderCard(entry, type)).join("")
      : renderEmpty("O'xshash variantlar hozircha yo'q.");

    const availabilityCalendar = $("#availability-calendar");
    const slotList = $("#slot-list");
    const bookingForm = $("#booking-form");
    const bookingFormPanel = $("#booking-form-panel");
    const selectedDateField = $("#booking-date");
    const selectedSlotField = $("#booking-slot");
    const monthLabel = $("#availability-month");
    const selectedDateLabel = $("#selected-date-label");
    const bookingGuide = $("#booking-guide");
    const bookingStepDate = $("#booking-step-date");
    const bookingStepSlot = $("#booking-step-slot");
    const bookingStepForm = $("#booking-step-form");
    const slotSection = $("#slot-section");
    const bookingFirstInput = $("#booking-first-input");

    let currentMonth = getMonthToken(0);
    let selectedDate = "";
    let selectedSlot = "";
    let availability = null;

    const setStepState = () => {
      const hasDate = Boolean(selectedDate);
      const hasSlot = Boolean(selectedSlot);
      if (selectedDateLabel) {
        selectedDateLabel.textContent = hasDate ? `${formatDate(selectedDate)} tanlandi` : "Hali sana tanlanmagan";
      }
      if (bookingGuide) {
        bookingGuide.textContent = !hasDate
          ? "1-qadam: kalendardan kunni bosing."
          : !hasSlot
            ? "2-qadam: shu yerning o'zida bo'sh vaqtni tanlang."
            : "3-qadam: endi pastdagi formani to'ldirib yuboring.";
      }
      bookingStepDate?.classList.toggle("is-active", !hasDate);
      bookingStepDate?.classList.toggle("is-done", hasDate);
      bookingStepSlot?.classList.toggle("is-active", hasDate && !hasSlot);
      bookingStepSlot?.classList.toggle("is-done", hasSlot);
      bookingStepForm?.classList.toggle("is-active", hasSlot);
      bookingFormPanel?.classList.toggle("hidden", !hasSlot);
    };

    const refreshSlots = () => {
      if (!selectedDateField || !selectedSlotField) {
        return;
      }
      selectedDateField.value = selectedDate;
      selectedSlotField.value = selectedSlot;
      setStepState();
      renderSlots(slotList, availability, selectedDate, selectedSlot, (slot) => {
        selectedSlot = slot;
        refreshSlots();
        bookingFirstInput?.focus();
        bookingFormPanel?.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    };

    const refreshCalendar = () => {
      renderCalendar(availabilityCalendar, availability, selectedDate, (date) => {
        selectedDate = date;
        selectedSlot = "";
        bookingForm?.reset();
        refreshCalendar();
        refreshSlots();
        slotSection?.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    };

    const loadAvailability = async () => {
      availability = await ToyimBor.api.get(`/availability/${type}/${id}?month=${currentMonth}`);
      if (monthLabel) {
        monthLabel.textContent = formatMonthLabel(currentMonth);
      }
      if (selectedDate && !selectedDate.startsWith(currentMonth)) {
        selectedDate = "";
        selectedSlot = "";
      }
      refreshCalendar();
      refreshSlots();
    };

    $("#availability-prev")?.addEventListener("click", async () => {
      const [year, month] = currentMonth.split("-").map(Number);
      const target = new Date(year, month - 2, 1);
      currentMonth = `${target.getFullYear()}-${String(target.getMonth() + 1).padStart(2, "0")}`;
      await loadAvailability();
    });

    $("#availability-next")?.addEventListener("click", async () => {
      const [year, month] = currentMonth.split("-").map(Number);
      const target = new Date(year, month, 1);
      currentMonth = `${target.getFullYear()}-${String(target.getMonth() + 1).padStart(2, "0")}`;
      await loadAvailability();
    });

    bookingForm?.addEventListener("submit", async (event) => {
      event.preventDefault();
      const payload = Object.fromEntries(new FormData(bookingForm).entries());
      payload.vendorType = type;
      payload.vendorId = id;
      payload.guestCount = Number(payload.guestCount || 0);
      if (!payload.date || !payload.slot) {
        showToast("Avval sana va vaqt oralig'ini tanlang.", "error");
        return;
      }
      try {
        const responseBody = await ToyimBor.api.post("/bookings", payload);
        showToast(responseBody.message || "So'rov yuborildi.", "success");
        bookingForm.reset();
        selectedDate = "";
        selectedSlot = "";
        await loadAvailability();
      } catch (error) {
        showToast(error.message, "error");
      }
    });

    await loadAvailability();

    const reviewForm = $("#review-form");
    if (reviewForm) {
      await loadReviews(type, id);
      reviewForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        const payload = Object.fromEntries(new FormData(reviewForm).entries());
        payload.vendorType = type;
        payload.vendorId = id;
        try {
          const responseBody = await ToyimBor.api.post("/reviews", payload);
          showToast(responseBody.message, "success");
          reviewForm.reset();
          await loadReviews(type, id);
        } catch (error) {
          showToast(error.message, "error");
        }
      });
    }
  }

  async function initProfile() {
    const form = $("#booking-lookup-form");
    const target = $("#booking-lookup-results");
    if (!form || !target) {
      return;
    }

    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      const phone = String(new FormData(form).get("phone") || "");
      try {
        const response = await ToyimBor.api.get(`/bookings/lookup?phone=${encodeURIComponent(phone)}`);
        target.innerHTML = response.items.length
          ? response.items
              .map(
                (item) => `
                  <article class="panel">
                    <div class="split">
                      <div>
                        <div class="list-title">${item.vendorName}</div>
                        <div class="list-subtitle">${formatDate(item.date)} · ${slotMeta[item.slot]?.label || item.slot}</div>
                      </div>
                      <span class="status-badge ${item.status}">${item.status}</span>
                    </div>
                    <p class="section-copy">${item.customerMessage || "Qo'shimcha izoh qoldirilmagan."}</p>
                    <div class="badge-row">
                      <span class="chip">${item.guestCount || 0} kishi</span>
                      <span class="chip">${formatMoney(item.estimatedTotal || 0)}</span>
                    </div>
                  </article>
                `
              )
              .join("")
          : renderEmpty("Bu raqam bo'yicha so'rovlar topilmadi.");
      } catch (error) {
        showToast(error.message, "error");
      }
    });
  }

  async function initLogin() {
    if (ToyimBor.state.user && ToyimBor.state.token) {
      redirectForRole(ToyimBor.state.user.role);
      return;
    }
    const form = $("#login-form");
    if (!form) {
      return;
    }
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      const payload = Object.fromEntries(new FormData(form).entries());
      try {
        const response = await ToyimBor.api.post("/auth/login", payload);
        setAuth(response.token, response.user);
        showToast("Muvaffaqiyatli kirildi.", "success");
        redirectForRole(response.user.role);
      } catch (error) {
        showToast(error.message, "error");
      }
    });
  }

  async function initPage() {
    if (page === "landing" || page === "home") {
      await initLandingLikePage();
      return;
    }
    if (page === "venues") {
      await initListings("venue");
      return;
    }
    if (page === "photographers") {
      await initListings("photographer");
      return;
    }
    if (page === "search") {
      await initSearch();
      return;
    }
    if (page === "venue-detail") {
      await initDetail("venue");
      return;
    }
    if (page === "photographer-detail") {
      await initDetail("photographer");
      return;
    }
    if (page === "profile") {
      await initProfile();
      return;
    }
    if (page === "login") {
      await initLogin();
    }
  }

  function handleClicks(event) {
    const actionTarget = event.target.closest("[data-action]");
    if (actionTarget?.dataset.action === "logout") {
      event.preventDefault();
      logout();
      return;
    }
    if (actionTarget?.dataset.action === "toggle-theme") {
      event.preventDefault();
      toggleTheme();
      return;
    }
    if (actionTarget?.dataset.action === "compare") {
      const card = actionTarget.closest(".listing-card");
      const title = $(".card-title", card)?.textContent || "Tanlov";
      const item = {
        id: actionTarget.dataset.id,
        type: actionTarget.dataset.type,
        name: title,
        href: detailHref(actionTarget.dataset.type, actionTarget.dataset.id)
      };
      toggleCompare(item);
      actionTarget.textContent = isCompared(item.id) ? "Tanlovdan olish" : "Saqlash";
      return;
    }
  }

  function handleMenuToggle(event) {
    const button = event.target.closest("#mobile-menu-toggle");
    if (!button) {
      return;
    }
    const menu = $("#mobile-menu");
    if (menu) {
      menu.hidden = !menu.hidden;
    }
  }

  ToyimBor.logout = logout;
  ToyimBor.redirectForRole = redirectForRole;
  ToyimBor.setAuth = setAuth;
  ToyimBor.renderCalendar = renderCalendar;
  ToyimBor.renderSlots = renderSlots;
  ToyimBor.syncCompareBar = syncCompareBar;

  window.ToyimBor = ToyimBor;
  ToyimBor.ready = (async () => {
    applyTheme(ToyimBor.state.theme);
    await loadSettings();
    await loadCurrentUser();
    renderHeader();
    renderFooter();
    syncCompareBar();
    bindSubscriptionForms();
    document.addEventListener("click", handleClicks);
    document.addEventListener("click", handleMenuToggle);
    document.addEventListener("click", (event) => {
      if (event.target.id === "clear-compare") {
        ToyimBor.state.compare = [];
        saveCompare();
      }
    });
    await initPage();
    bindSubscriptionForms();
    return ToyimBor;
  })().catch((error) => {
    showToast(error.message || "Sahifa yuklanmadi.", "error");
    return ToyimBor;
  });
})();
