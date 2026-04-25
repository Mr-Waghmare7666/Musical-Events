const crypto = require("crypto");
const fs = require("fs/promises");
const path = require("path");
const express = require("express");

const app = express();
const PORT = process.env.PORT || 3000;

const ROOT_DIR = __dirname;
const DATA_DIR = path.join(ROOT_DIR, "data");
const EVENTS_FILE = path.join(DATA_DIR, "events.json");
const BOOKINGS_FILE = path.join(DATA_DIR, "bookings.json");

const TICKET_MULTIPLIERS = {
  regular: 1,
  vip: 1.8,
  fanpit: 2.4
};

app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true }));
app.use(express.static(ROOT_DIR));

function normalizeText(value) {
  return String(value || "").trim();
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function isValidPhone(phone) {
  return /^[0-9+\-()\s]{8,20}$/.test(phone);
}

async function readJson(filePath, fallbackData) {
  try {
    const raw = await fs.readFile(filePath, "utf8");
    return JSON.parse(raw);
  } catch (error) {
    if (error.code === "ENOENT") {
      await fs.mkdir(path.dirname(filePath), { recursive: true });
      await fs.writeFile(filePath, JSON.stringify(fallbackData, null, 2), "utf8");
      return fallbackData;
    }
    throw error;
  }
}

async function writeJson(filePath, data) {
  await fs.writeFile(filePath, JSON.stringify(data, null, 2), "utf8");
}

function sortEventsByDate(events) {
  return [...events].sort((a, b) => new Date(a.date) - new Date(b.date));
}

app.get("/api/health", (_req, res) => {
  res.json({ success: true, message: "Beat Fiesta API is live" });
});

app.get("/api/events", async (req, res) => {
  try {
    const events = await readJson(EVENTS_FILE, []);
    const genreQuery = normalizeText(req.query.genre).toLowerCase();
    const searchQuery = normalizeText(req.query.q).toLowerCase();

    const filteredEvents = sortEventsByDate(events).filter((event) => {
      const matchesGenre = !genreQuery || genreQuery === "all" || event.genre.toLowerCase() === genreQuery;
      const haystack = `${event.name} ${event.artist} ${event.city} ${event.venue}`.toLowerCase();
      const matchesSearch = !searchQuery || haystack.includes(searchQuery);
      return matchesGenre && matchesSearch;
    });

    res.json({ success: true, data: filteredEvents });
  } catch (error) {
    res.status(500).json({ success: false, message: "Unable to load events" });
  }
});

app.get("/api/events/:id", async (req, res) => {
  try {
    const events = await readJson(EVENTS_FILE, []);
    const event = events.find((item) => item.id === req.params.id);

    if (!event) {
      return res.status(404).json({ success: false, message: "Event not found" });
    }

    return res.json({ success: true, data: event });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Unable to load event details" });
  }
});

app.get("/api/dashboard", async (_req, res) => {
  try {
    const [events, bookings] = await Promise.all([
      readJson(EVENTS_FILE, []),
      readJson(BOOKINGS_FILE, [])
    ]);

    const ticketsSold = bookings.reduce((sum, booking) => sum + booking.quantity, 0);
    const revenue = bookings.reduce((sum, booking) => sum + booking.totalAmount, 0);
    const guests = new Set(bookings.map((booking) => booking.email.toLowerCase()));
    const nextEvent = sortEventsByDate(events).find((event) => new Date(event.date) > new Date()) || null;

    res.json({
      success: true,
      data: {
        eventsCount: events.length,
        ticketsSold,
        revenue,
        guestsCount: guests.size,
        nextEvent
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: "Unable to load dashboard metrics" });
  }
});

app.get("/api/bookings", async (req, res) => {
  try {
    const email = normalizeText(req.query.email).toLowerCase();
    const bookings = await readJson(BOOKINGS_FILE, []);

    const results = bookings
      .filter((booking) => !email || booking.email.toLowerCase() === email)
      .sort((a, b) => new Date(b.bookedAt) - new Date(a.bookedAt));

    res.json({ success: true, data: results });
  } catch (error) {
    res.status(500).json({ success: false, message: "Unable to load booking records" });
  }
});

app.post("/api/tickets", async (req, res) => {
  try {
    const name = normalizeText(req.body.name);
    const email = normalizeText(req.body.email).toLowerCase();
    const phone = normalizeText(req.body.phone);
    const eventId = normalizeText(req.body.eventId);
    const ticketType = normalizeText(req.body.ticketType).toLowerCase();
    const quantity = Number(req.body.quantity);

    const errors = [];

    if (name.length < 2) {
      errors.push("Name should be at least 2 characters long");
    }

    if (!isValidEmail(email)) {
      errors.push("Please provide a valid email address");
    }

    if (!isValidPhone(phone)) {
      errors.push("Please provide a valid phone number");
    }

    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 10) {
      errors.push("Ticket quantity must be between 1 and 10");
    }

    if (!Object.prototype.hasOwnProperty.call(TICKET_MULTIPLIERS, ticketType)) {
      errors.push("Invalid ticket type selected");
    }

    if (errors.length > 0) {
      return res.status(400).json({ success: false, message: "Validation failed", errors });
    }

    const [events, bookings] = await Promise.all([
      readJson(EVENTS_FILE, []),
      readJson(BOOKINGS_FILE, [])
    ]);

    const event = events.find((item) => item.id === eventId);

    if (!event) {
      return res.status(404).json({ success: false, message: "Selected event does not exist" });
    }

    if (event.availableTickets < quantity) {
      return res.status(409).json({
        success: false,
        message: `Only ${event.availableTickets} tickets are available for this event`
      });
    }

    const ticketMultiplier = TICKET_MULTIPLIERS[ticketType];
    const totalAmount = Math.round(event.basePrice * ticketMultiplier * quantity);

    const booking = {
      id: `BK-${Date.now().toString(36).toUpperCase()}-${crypto
        .randomBytes(2)
        .toString("hex")
        .toUpperCase()}`,
      name,
      email,
      phone,
      eventId: event.id,
      eventName: event.name,
      eventDate: event.date,
      venue: event.venue,
      city: event.city,
      ticketType,
      quantity,
      totalAmount,
      bookedAt: new Date().toISOString()
    };

    event.availableTickets -= quantity;
    bookings.push(booking);

    await Promise.all([
      writeJson(EVENTS_FILE, events),
      writeJson(BOOKINGS_FILE, bookings)
    ]);

    return res.status(201).json({
      success: true,
      message: "Booking confirmed successfully",
      data: booking
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Unable to complete booking right now" });
  }
});

app.get("/", (_req, res) => {
  res.sendFile(path.join(ROOT_DIR, "main_page.html"));
});

app.get("/tickets", (_req, res) => {
  res.sendFile(path.join(ROOT_DIR, "ticket.html"));
});

app.use("/api/*", (_req, res) => {
  res.status(404).json({ success: false, message: "API route not found" });
});

app.listen(PORT, () => {
  console.log(`Beat Fiesta server running on http://localhost:${PORT}`);
});
