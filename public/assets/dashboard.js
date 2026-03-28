(function () {
  if (!window.ToyimBor) {
    return;
  }

  const page = document.body.dataset.page || "";
  const dashboardPages = new Set(["venue-dashboard", "photographer-dashboard", "admin-dashboard", "admin-control"]);
  if (!dashboardPages.has(page)) {
    return;
  }

  const $ = (selector, root = document) => root.querySelector(selector);

  function ensureAccess(user, roles) {
    if (!user) {
      window.location.href = "/login.html";
      return false;
    }
    if (!roles.includes(user.role)) {
      window.ToyimBor.redirectForRole(user.role);
      return false;
    }
    return true;
  }

  function monthTokenForOffset(offset = 0) {
    const now = new Date();
    const target = new Date(now.getFullYear(), now.getMonth() + offset, 1);
    return `${target.getFullYear()}-${String(target.getMonth() + 1).padStart(2, "0")}`;
  }

  function renderVendorKpis(stats, target) {
    if (!target) {
      return;
    }
    target.innerHTML = `
      <div class="kpi"><span class="kpi-value">${stats.totalBookings || 0}</span><span class="kpi-label">Jami bron</span></div>
      <div class="kpi"><span class="kpi-value">${stats.pendingBookings || 0}</span><span class="kpi-label">Kutilayotgan</span></div>
      <div class="kpi"><span class="kpi-value">${stats.approvedBookings || 0}</span><span class="kpi-label">Tasdiqlangan</span></div>
      <div class="kpi"><span class="kpi-value">${window.ToyimBor.formatMoney(stats.estimatedRevenue || 0)}</span><span class="kpi-label">Taxminiy tushum</span></div>
    `;
  }

  function renderBookingRows(items, actionsEnabled = true) {
    if (!items.length) {
      return `<tr><td colspan="6"><div class="empty-state">Hozircha bronlar yo'q.</div></td></tr>`;
    }
    return items
      .map(
        (item) => `
          <tr>
            <td>
              <div class="list-title">${item.customerName}</div>
              <div class="list-subtitle">${item.customerPhone || ""}</div>
            </td>
            <td>${window.ToyimBor.formatDate(item.date)}<br><span class="small">${window.ToyimBor.slotMeta[item.slot]?.label || item.slot}</span></td>
            <td>${item.guestCount || 0}</td>
            <td><span class="status-badge ${item.status}">${item.status}</span></td>
            <td>${window.ToyimBor.formatMoney(item.estimatedTotal || 0)}</td>
            <td>
              <div class="inline-actions">
                ${
                  actionsEnabled && item.status === "pending"
                    ? `<button class="button-ghost small" type="button" data-booking-action="approve" data-booking-id="${item._id}">Tasdiqlash</button>`
                    : ""
                }
                ${
                  actionsEnabled && item.status === "pending"
                    ? `<button class="button-danger small" type="button" data-booking-action="reject" data-booking-id="${item._id}">Rad etish</button>`
                    : ""
                }
                ${
                  actionsEnabled && item.status === "offline"
                    ? `<button class="button-ghost small" type="button" data-booking-action="cancel" data-booking-id="${item._id}">Bo'shatish</button>`
                    : ""
                }
                ${
                  actionsEnabled && item.status === "approved"
                    ? `<button class="button-danger small" type="button" data-booking-action="cancel" data-booking-id="${item._id}">Bekor qilish</button>`
                    : ""
                }
              </div>
            </td>
          </tr>
        `
      )
      .join("");
  }

  function fillForm(form, values) {
    if (!form) {
      return;
    }
    Object.entries(values).forEach(([key, value]) => {
      const field = form.elements.namedItem(key);
      if (!field) {
        return;
      }
      field.value = Array.isArray(value) ? value.join(", ") : value ?? "";
    });
  }

  async function initVendorDashboard(expectedRole) {
    const user = window.ToyimBor.state.user;
    if (!ensureAccess(user, [expectedRole])) {
      return;
    }

    const dashboard = await window.ToyimBor.api.get("/dashboard/vendor");
    const profile = dashboard.profile;
    const vendorType = dashboard.vendorType;
    let currentMonth = monthTokenForOffset(0);
    let monthBookings = [];
    let availability = null;
    let selectedDate = "";

    $("#vendor-page-title").textContent = profile.name;
    $("#vendor-page-copy").textContent = profile.summary || "Profil, bron va statistikani bitta joydan boshqaring.";
    $("#vendor-hero-preview").innerHTML = `<img src="${profile.heroImageUrl}" alt="${profile.name}">`;
    $("#vendor-gallery-preview").innerHTML = (profile.galleryUrls?.length ? profile.galleryUrls : [profile.heroImageUrl])
      .slice(0, 5)
      .map((url) => `<img src="${url}" alt="${profile.name}">`)
      .join("");
    renderVendorKpis(dashboard.stats, $("#vendor-kpis"));

    fillForm($("#vendor-profile-form"), {
      name: profile.name,
      city: profile.city,
      district: profile.district,
      address: profile.address,
      summary: profile.summary,
      description: profile.description,
      phone: profile.phone,
      telegram: profile.telegram,
      instagram: profile.instagram,
      responseTime: profile.responseTime,
      capacity: profile.capacity,
      minCapacity: profile.minCapacity,
      pricePerPerson: profile.pricePerPerson,
      hallCount: profile.hallCount,
      parkingSpaces: profile.parkingSpaces,
      kitchen: profile.kitchen,
      amenities: profile.amenities,
      features: profile.features,
      specialty: profile.specialty,
      experienceYears: profile.experienceYears,
      teamSize: profile.teamSize,
      turnaroundDays: profile.turnaroundDays,
      startingPrice: profile.startingPrice,
      serviceCities: profile.serviceCities,
      equipment: profile.equipment
    });

    const loadMonth = async () => {
      const [bookingsResponse, availabilityResponse] = await Promise.all([
        window.ToyimBor.api.get(`/me/bookings?month=${currentMonth}`),
        window.ToyimBor.api.get(`/availability/${vendorType}/${profile._id}?month=${currentMonth}`)
      ]);
      monthBookings = bookingsResponse.items;
      availability = availabilityResponse;
      if (!selectedDate || !selectedDate.startsWith(currentMonth)) {
        selectedDate = `${currentMonth}-01`;
      }
      $("#vendor-bookings-body").innerHTML = renderBookingRows(monthBookings.slice().sort((a, b) => `${b.date}${b.createdAt}`.localeCompare(`${a.date}${a.createdAt}`)));
      renderVendorCalendar();
      renderSlotManager();
    };

    const renderVendorCalendar = () => {
      $("#vendor-calendar-month").textContent = new Intl.DateTimeFormat("uz-UZ", { month: "long", year: "numeric" }).format(new Date(`${currentMonth}-01`));
      window.ToyimBor.renderCalendar($("#vendor-calendar"), availability, selectedDate, (date) => {
        selectedDate = date;
        renderVendorCalendar();
        renderSlotManager();
      });
    };

    const renderSlotManager = () => {
      const dayBookings = monthBookings.filter((item) => item.date === selectedDate && ["pending", "approved", "offline"].includes(item.status));
      $("#selected-day-label").textContent = selectedDate ? window.ToyimBor.formatDate(selectedDate) : "Kun tanlanmagan";
      const slotState = Object.fromEntries(dayBookings.map((item) => [item.slot, item]));
      $("#vendor-slot-manager").innerHTML = Object.entries(window.ToyimBor.slotMeta)
        .map(([slot, meta]) => {
          const booking = slotState[slot];
          return `
            <div class="slot-card ${booking ? "is-busy" : ""}">
              <div>
                <div class="slot-title">${meta.label}</div>
                <div class="slot-copy">${meta.range}</div>
                <div class="small">${booking ? `${booking.customerName} · ${booking.status}` : "Bo'sh slot"}</div>
              </div>
              <div class="inline-actions">
                ${
                  !booking
                    ? `<button class="button-ghost small" type="button" data-offline-slot="${slot}">Offline band</button>`
                    : booking.status === "pending"
                      ? `<button class="button-ghost small" type="button" data-booking-action="approve" data-booking-id="${booking._id}">Tasdiqlash</button><button class="button-danger small" type="button" data-booking-action="reject" data-booking-id="${booking._id}">Rad etish</button>`
                      : booking.status === "offline"
                        ? `<button class="button-danger small" type="button" data-booking-action="cancel" data-booking-id="${booking._id}">Bo'shatish</button>`
                        : `<span class="status-badge approved">Band</span>`
                }
              </div>
            </div>
          `;
        })
        .join("");
    };

    $("#vendor-month-prev")?.addEventListener("click", async () => {
      const [year, month] = currentMonth.split("-").map(Number);
      const target = new Date(year, month - 2, 1);
      currentMonth = `${target.getFullYear()}-${String(target.getMonth() + 1).padStart(2, "0")}`;
      await loadMonth();
    });

    $("#vendor-month-next")?.addEventListener("click", async () => {
      const [year, month] = currentMonth.split("-").map(Number);
      const target = new Date(year, month, 1);
      currentMonth = `${target.getFullYear()}-${String(target.getMonth() + 1).padStart(2, "0")}`;
      await loadMonth();
    });

    $("#vendor-profile-form")?.addEventListener("submit", async (event) => {
      event.preventDefault();
      const formData = new FormData(event.currentTarget);
      try {
        const response = await window.ToyimBor.api.put("/me/vendor-profile", formData);
        window.ToyimBor.showToast(response.message, "success");
        await window.ToyimBor.ready;
        window.location.reload();
      } catch (error) {
        window.ToyimBor.showToast(error.message, "error");
      }
    });

    $("#offline-booking-form")?.addEventListener("submit", async (event) => {
      event.preventDefault();
      const form = event.currentTarget;
      const formData = new FormData(form);
      const payload = Object.fromEntries(formData.entries());
      if (!payload.date) {
        payload.date = selectedDate;
      }
      try {
        const response = await window.ToyimBor.api.post("/me/bookings/offline", payload);
        window.ToyimBor.showToast(response.message, "success");
        form.reset();
        await loadMonth();
      } catch (error) {
        window.ToyimBor.showToast(error.message, "error");
      }
    });

    $("#password-form")?.addEventListener("submit", async (event) => {
      event.preventDefault();
      const payload = Object.fromEntries(new FormData(event.currentTarget).entries());
      try {
        const response = await window.ToyimBor.api.patch("/me/password", payload);
        window.ToyimBor.showToast(response.message, "success");
        event.currentTarget.reset();
      } catch (error) {
        window.ToyimBor.showToast(error.message, "error");
      }
    });

    document.addEventListener("click", async (event) => {
      const offlineSlot = event.target.closest("[data-offline-slot]");
      if (offlineSlot) {
        $("#offline-date").value = selectedDate;
        $("#offline-slot").value = offlineSlot.dataset.offlineSlot;
        return;
      }

      const bookingAction = event.target.closest("[data-booking-action]");
      if (!bookingAction) {
        return;
      }
      const actionMap = { approve: "approved", reject: "rejected", cancel: "cancelled" };
      try {
        const response = await window.ToyimBor.api.patch(`/bookings/${bookingAction.dataset.bookingId}/status`, {
          status: actionMap[bookingAction.dataset.bookingAction]
        });
        window.ToyimBor.showToast(response.message, "success");
        await loadMonth();
      } catch (error) {
        window.ToyimBor.showToast(error.message, "error");
      }
    });

    await loadMonth();
  }

  function renderAdminStats(stats, target) {
    target.innerHTML = `
      <div class="kpi"><span class="kpi-value">${stats.totalVenues || 0}</span><span class="kpi-label">To'yxona</span></div>
      <div class="kpi"><span class="kpi-value">${stats.totalPhotographers || 0}</span><span class="kpi-label">Fotograf</span></div>
      <div class="kpi"><span class="kpi-value">${stats.totalBookings || 0}</span><span class="kpi-label">So'rov</span></div>
      <div class="kpi"><span class="kpi-value">${stats.totalSubscriptions || 0}</span><span class="kpi-label">Obunalar</span></div>
      <div class="kpi"><span class="kpi-value">${window.ToyimBor.formatMoney(stats.approvedRevenue || 0)}</span><span class="kpi-label">Tasdiqlangan summa</span></div>
    `;
  }

  function renderTrend(trend, target) {
    const max = Math.max(...trend.map((item) => item.count), 1);
    target.innerHTML = trend
      .map(
        (item) => `
          <div class="chart-row">
            <span class="chart-label">${item.month}</span>
            <div class="chart-track"><div class="chart-bar" style="width:${(item.count / max) * 100}%"></div></div>
            <strong class="chart-value">${item.count}</strong>
          </div>
        `
      )
      .join("");
  }

  async function initAdminDashboard() {
    if (!ensureAccess(window.ToyimBor.state.user, ["admin"])) {
      return;
    }
    const dashboard = await window.ToyimBor.api.get("/dashboard/admin");
    renderAdminStats(dashboard.stats, $("#admin-kpis"));
    renderTrend(dashboard.stats.trend, $("#admin-chart"));
    $("#admin-recent-bookings").innerHTML = renderBookingRows(dashboard.recentBookings, false);
    $("#admin-users-mini").innerHTML = dashboard.users
      .map(
        (user) => `
          <div class="list-item">
            <div>
              <div class="list-title">${user.name}</div>
              <div class="list-subtitle">${user.email}</div>
            </div>
            <span class="chip">${user.role}</span>
          </div>
        `
      )
      .join("");
    $("#admin-catalog-mini").innerHTML = [...dashboard.venues.slice(0, 3), ...dashboard.photographers.slice(0, 3)]
      .map(
        (item) => `
          <div class="list-item">
            <div>
              <div class="list-title">${item.name}</div>
              <div class="list-subtitle">${item.city || "Toshkent"}</div>
            </div>
            <span class="chip">${item.vendorType}</span>
          </div>
        `
      )
      .join("");
  }

  async function initAdminControl() {
    if (!ensureAccess(window.ToyimBor.state.user, ["admin"])) {
      return;
    }
    const [dashboard, userResponse, listingResponse, bookingResponse] = await Promise.all([
      window.ToyimBor.api.get("/dashboard/admin"),
      window.ToyimBor.api.get("/admin/users"),
      window.ToyimBor.api.get("/admin/listings"),
      window.ToyimBor.api.get("/admin/bookings")
    ]);

    fillForm($("#admin-settings-form"), {
      siteName: dashboard.settings.siteName,
      tagline: dashboard.settings.tagline,
      heroTitle: dashboard.settings.heroTitle,
      heroSubtitle: dashboard.settings.heroSubtitle,
      description: dashboard.settings.description,
      primaryColor: dashboard.settings.primaryColor,
      supportEmail: dashboard.settings.supportEmail,
      contactPhone: dashboard.settings.contactPhone,
      address: dashboard.settings.address,
      instagram: dashboard.settings.instagram,
      telegram: dashboard.settings.telegram
    });

    $("#admin-users-body").innerHTML = userResponse.items
      .map(
        (user) => `
          <tr>
            <td>${user.name}<br><span class="small">${user.email}</span></td>
            <td>${user.role}</td>
            <td>${user.phone || "-"}</td>
            <td><span class="status-badge ${user.isActive ? "approved" : "rejected"}">${user.isActive ? "active" : "inactive"}</span></td>
            <td>
              <div class="inline-actions">
                <button class="button-ghost small" type="button" data-user-toggle="${user.id}" data-user-active="${!user.isActive}">${user.isActive ? "Pauza" : "Aktivlash"}</button>
                <button class="button-light small" type="button" data-user-reset="${user.id}">Parol reset</button>
              </div>
            </td>
          </tr>
        `
      )
      .join("");

    const listingRows = [...listingResponse.venues, ...listingResponse.photographers];
    $("#admin-listings-body").innerHTML = listingRows
      .map(
        (item) => `
          <tr>
            <td>${item.name}<br><span class="small">${item.city || "Toshkent"}</span></td>
            <td>${item.vendorType}</td>
            <td><span class="status-badge ${item.isPublished ? "approved" : "rejected"}">${item.isPublished ? "published" : "draft"}</span></td>
            <td><span class="status-badge ${item.isFeatured ? "offline" : "pending"}">${item.isFeatured ? "featured" : "standard"}</span></td>
            <td>
              <div class="inline-actions">
                <button class="button-ghost small" type="button" data-listing-publish="${item.vendorType}:${item._id}" data-listing-next="${!item.isPublished}">${item.isPublished ? "Yashirish" : "Chop etish"}</button>
                <button class="button-light small" type="button" data-listing-feature="${item.vendorType}:${item._id}" data-listing-next="${!item.isFeatured}">${item.isFeatured ? "Featureddan olish" : "Featured"}</button>
              </div>
            </td>
          </tr>
        `
      )
      .join("");

    $("#admin-bookings-body").innerHTML = renderBookingRows(bookingResponse.items.slice(0, 20), false);

    $("#admin-settings-form")?.addEventListener("submit", async (event) => {
      event.preventDefault();
      const formData = new FormData(event.currentTarget);
      try {
        const response = await window.ToyimBor.api.put("/settings", formData);
        window.ToyimBor.showToast(response.message, "success");
      } catch (error) {
        window.ToyimBor.showToast(error.message, "error");
      }
    });

    $("#admin-create-user-form")?.addEventListener("submit", async (event) => {
      event.preventDefault();
      const payload = Object.fromEntries(new FormData(event.currentTarget).entries());
      try {
        const response = await window.ToyimBor.api.post("/admin/users", payload);
        $("#generated-credentials").innerHTML = `
          <div class="notice">
            <strong>Yangi hisob yaratildi.</strong><br>
            Login: ${response.user.email}<br>
            Parol: ${response.generatedPassword}
          </div>
        `;
        window.ToyimBor.showToast(response.message, "success");
        event.currentTarget.reset();
      } catch (error) {
        window.ToyimBor.showToast(error.message, "error");
      }
    });

    document.addEventListener("click", async (event) => {
      const toggle = event.target.closest("[data-user-toggle]");
      if (toggle) {
        try {
          const response = await window.ToyimBor.api.patch(`/admin/users/${toggle.dataset.userToggle}`, {
            isActive: toggle.dataset.userActive === "true"
          });
          window.ToyimBor.showToast(response.message, "success");
          window.location.reload();
        } catch (error) {
          window.ToyimBor.showToast(error.message, "error");
        }
        return;
      }

      const reset = event.target.closest("[data-user-reset]");
      if (reset) {
        try {
          const response = await window.ToyimBor.api.patch(`/admin/users/${reset.dataset.userReset}`, { resetPassword: true });
          $("#generated-credentials").innerHTML = `
            <div class="notice">
              <strong>Parol yangilandi.</strong><br>
              Yangi parol: ${response.generatedPassword}
            </div>
          `;
          window.ToyimBor.showToast(response.message, "success");
        } catch (error) {
          window.ToyimBor.showToast(error.message, "error");
        }
        return;
      }

      const publish = event.target.closest("[data-listing-publish]");
      if (publish) {
        const [vendorType, id] = publish.dataset.listingPublish.split(":");
        try {
          const response = await window.ToyimBor.api.patch(`/admin/listings/${vendorType}/${id}`, {
            isPublished: publish.dataset.listingNext === "true"
          });
          window.ToyimBor.showToast(response.message, "success");
          window.location.reload();
        } catch (error) {
          window.ToyimBor.showToast(error.message, "error");
        }
        return;
      }

      const feature = event.target.closest("[data-listing-feature]");
      if (feature) {
        const [vendorType, id] = feature.dataset.listingFeature.split(":");
        try {
          const response = await window.ToyimBor.api.patch(`/admin/listings/${vendorType}/${id}`, {
            isFeatured: feature.dataset.listingNext === "true"
          });
          window.ToyimBor.showToast(response.message, "success");
          window.location.reload();
        } catch (error) {
          window.ToyimBor.showToast(error.message, "error");
        }
      }
    });
  }

  window.ToyimBor.ready.then(async () => {
    if (page === "venue-dashboard") {
      await initVendorDashboard("venue");
      return;
    }
    if (page === "photographer-dashboard") {
      await initVendorDashboard("photographer");
      return;
    }
    if (page === "admin-dashboard") {
      await initAdminDashboard();
      return;
    }
    if (page === "admin-control") {
      await initAdminControl();
    }
  });
})();
