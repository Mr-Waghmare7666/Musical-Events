const ticketState = {
  events: [],
  selectedEvent: null
};

const ticketTypeMultipliers = {
  regular: 1,
  vip: 1.8,
  fanpit: 2.4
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

function setFooterYear() {
  const node = document.getElementById("current-year");
  if (node) {
    node.textContent = String(new Date().getFullYear());
  }
}

async function fetchJson(url, options = {}) {
  const response = await fetch(url, options);
  const payload = await response.json();

  if (!response.ok || !payload.success) {
    const details = payload.errors ? `: ${payload.errors.join(", ")}` : "";
    throw new Error((payload.message || "Request failed") + details);
  }

  return payload.data;
}

function formatDate(value) {
  return new Date(value).toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short"
  });
}

function showMessage(type, text) {
  const messageNode = document.getElementById("booking-message");
  if (!messageNode) {
    return;
  }

  messageNode.className = `message ${type}`;
  messageNode.textContent = text;
}

function updateEventSpotlight(event) {
  const node = document.getElementById("event-spotlight");
  if (!node) {
    return;
  }

  if (!event) {
    node.innerHTML = "<p class=\"empty\">Select an event to preview details.</p>";
    return;
  }

  node.innerHTML = `
    <h3>${event.name}</h3>
    <p>${event.artist}</p>
    <p>${formatDate(event.date)}</p>
    <p>${event.venue}, ${event.city}</p>
    <p class="small">${event.availableTickets} tickets left</p>
    <p>${event.description}</p>
  `;
}

function updateSummary() {
  const eventSelect = document.getElementById("eventId");
  const quantityInput = document.getElementById("quantity");
  const ticketTypeInput = document.getElementById("ticketType");

  const selectedEvent = ticketState.events.find((event) => event.id === eventSelect.value) || null;
  ticketState.selectedEvent = selectedEvent;

  const quantity = Number(quantityInput.value || 1);
  const ticketType = ticketTypeInput.value;
  const multiplier = ticketTypeMultipliers[ticketType] || 1;

  const subtotal = selectedEvent ? selectedEvent.basePrice * quantity * multiplier : 0;

  document.getElementById("summary-event").textContent = selectedEvent ? selectedEvent.name : "-";
  document.getElementById("summary-type").textContent = ticketType.toUpperCase();
  document.getElementById("summary-qty").textContent = String(quantity);
  document.getElementById("summary-total").textContent = currencyFormatter.format(Math.round(subtotal));

  updateEventSpotlight(selectedEvent);
}

function populateEvents(events) {
  const select = document.getElementById("eventId");
  select.innerHTML = events
    .map((event) => `<option value="${event.id}">${event.name} - ${event.city}</option>`)
    .join("");

  const queryParams = new URLSearchParams(window.location.search);
  const selectedFromUrl = queryParams.get("event");

  if (selectedFromUrl && events.some((event) => event.id === selectedFromUrl)) {
    select.value = selectedFromUrl;
  }

  updateSummary();
}

async function loadEvents() {
  try {
    const events = await fetchJson("/api/events");
    ticketState.events = events;
    populateEvents(events);
    showMessage("success", "Live events loaded. You can book now.");
  } catch (error) {
    showMessage("error", "Could not load event list. Please refresh the page.");
  }
}

function renderConfirmation(booking) {
  const node = document.getElementById("booking-result");
  node.className = "result-card surface reveal in-view";
  node.innerHTML = `
    <h3>Booking Confirmed</h3>
    <p><strong>Booking ID:</strong> ${booking.id}</p>
    <p><strong>Event:</strong> ${booking.eventName}</p>
    <p><strong>Date:</strong> ${formatDate(booking.eventDate)}</p>
    <p><strong>Tickets:</strong> ${booking.quantity} (${booking.ticketType.toUpperCase()})</p>
    <p><strong>Total Paid:</strong> ${currencyFormatter.format(booking.totalAmount)}</p>
    <p class="small">Confirmation sent to ${booking.email}</p>
  `;
}

async function handleBookingSubmit(event) {
  event.preventDefault();

  const submitButton = document.getElementById("submit-booking");
  submitButton.disabled = true;
  submitButton.textContent = "Booking...";

  const payload = {
    name: document.getElementById("name").value.trim(),
    email: document.getElementById("email").value.trim(),
    phone: document.getElementById("phone").value.trim(),
    eventId: document.getElementById("eventId").value,
    ticketType: document.getElementById("ticketType").value,
    quantity: Number(document.getElementById("quantity").value)
  };

  try {
    const booking = await fetchJson("/api/tickets", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify(payload)
    });

    showMessage("success", "Booking successful. Your seats are reserved.");
    renderConfirmation(booking);

    await loadEvents();
  } catch (error) {
    showMessage("error", error.message || "Could not complete booking.");
  } finally {
    submitButton.disabled = false;
    submitButton.textContent = "Confirm Booking";
  }
}

function renderBookings(bookings) {
  const list = document.getElementById("booking-list");

  if (bookings.length === 0) {
    list.innerHTML = '<div class="empty">No bookings found for this email.</div>';
    return;
  }

  list.innerHTML = bookings
    .map(
      (booking) => `
      <article class="booking-item">
        <h4>${booking.eventName} (${booking.ticketType.toUpperCase()})</h4>
        <p>Booking ID: ${booking.id}</p>
        <p>${formatDate(booking.eventDate)} • ${booking.venue}, ${booking.city}</p>
        <p>${booking.quantity} tickets • ${currencyFormatter.format(booking.totalAmount)}</p>
      </article>
    `
    )
    .join("");
}

async function handleLookup(event) {
  event.preventDefault();

  const email = document.getElementById("lookup-email").value.trim();
  if (!email) {
    return;
  }

  try {
    const records = await fetchJson(`/api/bookings?email=${encodeURIComponent(email)}`);
    renderBookings(records);
  } catch (error) {
    const list = document.getElementById("booking-list");
    list.innerHTML = '<div class="empty">Unable to load bookings right now.</div>';
  }
}

window.addEventListener("DOMContentLoaded", () => {
  setFooterYear();
  setupThemeToggle();
  setupMenu();
  setupRevealAnimations();

  document.getElementById("eventId").addEventListener("change", updateSummary);
  document.getElementById("ticketType").addEventListener("change", updateSummary);
  document.getElementById("quantity").addEventListener("input", updateSummary);
  document.getElementById("booking-form").addEventListener("submit", handleBookingSubmit);
  document.getElementById("lookup-form").addEventListener("submit", handleLookup);

  loadEvents();
});
