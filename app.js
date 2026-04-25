const state = {
  events: [],
  activeGenre: "all",
  searchText: ""
};

const currencyFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0
});

function getTheme() {
  return localStorage.getItem("beat-fiesta-theme") || "dark";
}

function setTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  localStorage.setItem("beat-fiesta-theme", theme);

  const toggle = document.getElementById("theme-toggle");
  if (toggle) {
    toggle.textContent = theme === "dark" ? "Light" : "Dark";
    toggle.setAttribute("aria-label", `Switch to ${theme === "dark" ? "light" : "dark"} mode`);
  }
}

function setupThemeToggle() {
  setTheme(getTheme());
  const toggle = document.getElementById("theme-toggle");

  if (!toggle) {
    return;
  }

  toggle.addEventListener("click", () => {
    const nextTheme = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
    setTheme(nextTheme);
  });
}

function setupMenu() {
  const menuToggle = document.getElementById("menu-toggle");
  const navLinks = document.getElementById("nav-links");

  if (!menuToggle || !navLinks) {
    return;
  }

  menuToggle.addEventListener("click", () => {
    navLinks.classList.toggle("open");
  });

  navLinks.querySelectorAll("a").forEach((link) => {
    link.addEventListener("click", () => {
      navLinks.classList.remove("open");
    });
  });
}

function setupRevealAnimations() {
  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("in-view");
          observer.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.2 }
  );

  document.querySelectorAll(".reveal").forEach((element) => observer.observe(element));
}

async function fetchJson(url, options = {}) {
  const response = await fetch(url, options);
  const payload = await response.json();

  if (!response.ok || !payload.success) {
    throw new Error(payload.message || "Request failed");
  }

  return payload.data;
}

function formatDate(dateValue) {
  return new Date(dateValue).toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short"
  });
}

function setupSearch() {
  const searchInput = document.getElementById("search-input");

  if (!searchInput) {
    return;
  }

  searchInput.addEventListener("input", (event) => {
    state.searchText = event.target.value.trim().toLowerCase();
    renderEvents();
  });
}

function setFooterYear() {
  const yearNode = document.getElementById("current-year");
  if (yearNode) {
    yearNode.textContent = String(new Date().getFullYear());
  }
}

function buildGenreFilters() {
  const genreList = document.getElementById("genre-chips");
  if (!genreList) {
    return;
  }

  const genres = Array.from(new Set(state.events.map((event) => event.genre))).sort();
  const allGenres = ["all", ...genres];

  genreList.innerHTML = allGenres
    .map((genre) => {
      const activeClass = state.activeGenre === genre ? "active" : "";
      const label = genre === "all" ? "All" : genre;
      return `<button class="chip ${activeClass}" data-genre="${genre}">${label}</button>`;
    })
    .join("");

  genreList.querySelectorAll(".chip").forEach((button) => {
    button.addEventListener("click", () => {
      state.activeGenre = button.dataset.genre || "all";
      buildGenreFilters();
      renderEvents();
    });
  });
}

function getFilteredEvents() {
  return state.events.filter((event) => {
    const byGenre = state.activeGenre === "all" || event.genre.toLowerCase() === state.activeGenre.toLowerCase();
    const haystack = `${event.name} ${event.artist} ${event.city} ${event.venue}`.toLowerCase();
    const bySearch = !state.searchText || haystack.includes(state.searchText);
    return byGenre && bySearch;
  });
}

function renderEvents() {
  const grid = document.getElementById("event-grid");
  if (!grid) {
    return;
  }

  const filteredEvents = getFilteredEvents();

  if (filteredEvents.length === 0) {
    grid.innerHTML = '<div class="empty">No events found for this search. Try another genre or keyword.</div>';
    return;
  }

  grid.innerHTML = filteredEvents
    .map(
      (event) => `
        <article class="event-card surface reveal">
          <div class="event-media">
            <img src="${event.image}" alt="${event.name} banner" loading="lazy">
            <span class="event-genre">${event.genre}</span>
          </div>
          <div class="event-body">
            <h3 class="event-title">${event.name}</h3>
            <p class="event-artist">${event.artist}</p>
            <div class="event-meta">
              <span>${formatDate(event.date)}</span>
              <span>${event.venue}, ${event.city}</span>
              <span>${event.availableTickets} tickets left</span>
            </div>
            <div class="event-footer">
              <p class="price">${currencyFormatter.format(event.basePrice)} <small>onwards</small></p>
              <a class="btn btn-secondary" href="ticket.html?event=${encodeURIComponent(event.id)}">Book</a>
            </div>
          </div>
        </article>
      `
    )
    .join("");

  setupRevealAnimations();
}

function updateHeroMetrics(events, dashboard) {
  const nextEvent = dashboard?.nextEvent || events.find((event) => new Date(event.date) > new Date()) || null;

  const cityCount = new Set(events.map((event) => event.city)).size;

  document.getElementById("hero-events").textContent = String(events.length);
  document.getElementById("hero-cities").textContent = String(cityCount);
  document.getElementById("hero-tickets").textContent = String(
    events.reduce((sum, event) => sum + event.availableTickets, 0)
  );
  document.getElementById("hero-next").textContent = nextEvent ? nextEvent.city : "TBA";

  document.getElementById("stat-events").textContent = String(dashboard?.eventsCount ?? events.length);
  document.getElementById("stat-sold").textContent = String(dashboard?.ticketsSold ?? 0);
  document.getElementById("stat-revenue").textContent = currencyFormatter.format(dashboard?.revenue ?? 0);
  document.getElementById("stat-guests").textContent = String(dashboard?.guestsCount ?? 0);
}

function updateNextEventPanel(nextEvent) {
  const panel = document.getElementById("next-event-panel");
  if (!panel) {
    return;
  }

  if (!nextEvent) {
    panel.innerHTML = "<p class=\"empty\">No upcoming event is currently scheduled.</p>";
    return;
  }

  panel.innerHTML = `
    <h3>${nextEvent.name}</h3>
    <p>${nextEvent.artist}</p>
    <p>${formatDate(nextEvent.date)} at ${nextEvent.venue}, ${nextEvent.city}</p>
    <p class="small">${nextEvent.availableTickets} tickets left • from ${currencyFormatter.format(nextEvent.basePrice)}</p>
    <a class="inline-link" href="ticket.html?event=${encodeURIComponent(nextEvent.id)}">Reserve seats now</a>
  `;
}

function startCountdown(nextEvent) {
  const dayNode = document.getElementById("countdown-days");
  const hourNode = document.getElementById("countdown-hours");
  const minuteNode = document.getElementById("countdown-minutes");
  const secondNode = document.getElementById("countdown-seconds");

  if (!dayNode || !hourNode || !minuteNode || !secondNode) {
    return;
  }

  if (!nextEvent) {
    dayNode.textContent = "00";
    hourNode.textContent = "00";
    minuteNode.textContent = "00";
    secondNode.textContent = "00";
    return;
  }

  const targetTime = new Date(nextEvent.date).getTime();

  function tick() {
    const remaining = Math.max(0, targetTime - Date.now());
    const days = Math.floor(remaining / (1000 * 60 * 60 * 24));
    const hours = Math.floor((remaining / (1000 * 60 * 60)) % 24);
    const minutes = Math.floor((remaining / (1000 * 60)) % 60);
    const seconds = Math.floor((remaining / 1000) % 60);

    dayNode.textContent = String(days).padStart(2, "0");
    hourNode.textContent = String(hours).padStart(2, "0");
    minuteNode.textContent = String(minutes).padStart(2, "0");
    secondNode.textContent = String(seconds).padStart(2, "0");
  }

  tick();
  setInterval(tick, 1000);
}

async function loadPageData() {
  const errorNode = document.getElementById("event-load-error");

  try {
    const [events, dashboard] = await Promise.all([fetchJson("/api/events"), fetchJson("/api/dashboard")]);

    state.events = events;
    buildGenreFilters();
    renderEvents();
    updateHeroMetrics(events, dashboard);

    const nextEvent = dashboard?.nextEvent || events.find((event) => new Date(event.date) > new Date()) || null;
    updateNextEventPanel(nextEvent);
    startCountdown(nextEvent);

    if (errorNode) {
      errorNode.textContent = "";
    }
  } catch (error) {
    if (errorNode) {
      errorNode.textContent = "Unable to load events right now. Please refresh in a moment.";
      errorNode.className = "message error";
    }
  }
}

window.addEventListener("DOMContentLoaded", () => {
  setFooterYear();
  setupThemeToggle();
  setupMenu();
  setupSearch();
  setupRevealAnimations();
  loadPageData();
});
