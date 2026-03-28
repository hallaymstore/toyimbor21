require("dotenv").config();

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const express = require("express");
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const cors = require("cors");
const multer = require("multer");
const morgan = require("morgan");
const { v2: cloudinary } = require("cloudinary");
const { Readable } = require("stream");

process.on("unhandledRejection", (error) => {
  console.error("Unhandled promise rejection:", error?.stack || error?.message || error);
});

const app = express();
const PORT = Number(process.env.PORT || 5000);
const PUBLIC_DIR = path.join(__dirname, "public");
const JWT_SECRET = process.env.JWT_SECRET || "toyimbor-super-secret";
const ACTIVE_BOOKING_STATUSES = ["pending", "approved", "offline"];
const ASYNC_ROUTE_METHODS = ["get", "post", "put", "patch", "delete"];
const SLOT_DEFINITIONS = [
  {
    key: "morning",
    label: "Ertalab",
    range: "09:00 - 13:00"
  },
  {
    key: "day",
    label: "Kunduzgi",
    range: "14:00 - 18:00"
  },
  {
    key: "evening",
    label: "Kechki",
    range: "19:00 - 23:00"
  }
];

function wrapRouteHandler(handler) {
  if (typeof handler !== "function" || handler.length === 4) {
    return handler;
  }
  return function wrappedHandler(req, res, next) {
    Promise.resolve(handler(req, res, next)).catch(next);
  };
}

for (const method of ASYNC_ROUTE_METHODS) {
  const originalMethod = app[method].bind(app);
  app[method] = (routePath, ...handlers) => originalMethod(routePath, ...handlers.map(wrapRouteHandler));
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 25 * 1024 * 1024,
    files: 12
  }
});

if (process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_API_SECRET) {
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET
  });
}

app.use(cors());
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true, limit: "10mb" }));
app.use(morgan("dev"));
app.use(express.static(PUBLIC_DIR));

mongoose.connection.on("connected", () => {
  console.log("MongoDB connected");
});

mongoose.connection.on("disconnected", () => {
  console.warn("MongoDB disconnected");
});

mongoose.connection.on("error", (error) => {
  console.error("MongoDB connection error:", error.message);
});

const mediaSchema = new mongoose.Schema(
  {
    url: { type: String, default: "" },
    publicId: { type: String, default: "" },
    resourceType: { type: String, default: "image" },
    mimeType: { type: String, default: "" }
  },
  { _id: false }
);

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    phone: { type: String, default: "", trim: true },
    role: { type: String, enum: ["admin", "venue", "photographer"], required: true },
    passwordHash: { type: String, required: true },
    isActive: { type: Boolean, default: true },
    linkedProfileId: { type: mongoose.Schema.Types.ObjectId, default: null },
    lastLoginAt: { type: Date, default: null }
  },
  { timestamps: true }
);

const venueSchema = new mongoose.Schema(
  {
    ownerId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, index: true },
    city: { type: String, default: "Toshkent", trim: true },
    district: { type: String, default: "", trim: true },
    address: { type: String, default: "", trim: true },
    summary: { type: String, default: "", trim: true },
    description: { type: String, default: "", trim: true },
    phone: { type: String, default: "", trim: true },
    telegram: { type: String, default: "", trim: true },
    instagram: { type: String, default: "", trim: true },
    capacity: { type: Number, default: 250 },
    minCapacity: { type: Number, default: 80 },
    pricePerPerson: { type: Number, default: 180000 },
    hallCount: { type: Number, default: 1 },
    parkingSpaces: { type: Number, default: 20 },
    kitchen: { type: String, default: "Milliy va Yevropa taomlari" },
    responseTime: { type: String, default: "15 daqiqa ichida" },
    amenities: { type: [String], default: [] },
    features: { type: [String], default: [] },
    heroImage: { type: mediaSchema, default: () => ({ url: "/assets/placeholders/venue-lagoon.svg" }) },
    gallery: { type: [mediaSchema], default: [] },
    rating: { type: Number, default: 4.9 },
    reviewCount: { type: Number, default: 18 },
    isPublished: { type: Boolean, default: true },
    isFeatured: { type: Boolean, default: false }
  },
  { timestamps: true }
);

const photographerSchema = new mongoose.Schema(
  {
    ownerId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, index: true },
    city: { type: String, default: "Toshkent", trim: true },
    district: { type: String, default: "", trim: true },
    address: { type: String, default: "", trim: true },
    summary: { type: String, default: "", trim: true },
    description: { type: String, default: "", trim: true },
    phone: { type: String, default: "", trim: true },
    telegram: { type: String, default: "", trim: true },
    instagram: { type: String, default: "", trim: true },
    specialty: { type: String, default: "Wedding Storytelling" },
    experienceYears: { type: Number, default: 3 },
    teamSize: { type: Number, default: 2 },
    turnaroundDays: { type: Number, default: 7 },
    startingPrice: { type: Number, default: 4500000 },
    responseTime: { type: String, default: "30 daqiqa ichida" },
    serviceCities: { type: [String], default: [] },
    equipment: { type: [String], default: [] },
    heroImage: { type: mediaSchema, default: () => ({ url: "/assets/placeholders/photo-cinema.svg" }) },
    gallery: { type: [mediaSchema], default: [] },
    rating: { type: Number, default: 5 },
    reviewCount: { type: Number, default: 12 },
    isPublished: { type: Boolean, default: true },
    isFeatured: { type: Boolean, default: false }
  },
  { timestamps: true }
);

const bookingSchema = new mongoose.Schema(
  {
    vendorType: { type: String, enum: ["venue", "photographer"], required: true, index: true },
    vendorId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
    vendorOwnerId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    vendorName: { type: String, required: true, trim: true },
    date: { type: String, required: true, index: true },
    slot: { type: String, enum: SLOT_DEFINITIONS.map((slot) => slot.key), required: true },
    status: {
      type: String,
      enum: ["pending", "approved", "rejected", "offline", "cancelled"],
      default: "pending",
      index: true
    },
    source: { type: String, enum: ["public", "owner", "admin"], default: "public" },
    customerName: { type: String, required: true, trim: true },
    customerPhone: { type: String, required: true, trim: true },
    customerMessage: { type: String, default: "", trim: true },
    guestCount: { type: Number, default: 0 },
    estimatedTotal: { type: Number, default: 0 },
    notes: { type: String, default: "", trim: true }
  },
  { timestamps: true }
);

const siteSettingsSchema = new mongoose.Schema(
  {
    siteName: { type: String, default: "ToyimBor" },
    tagline: { type: String, default: "To'yxona va fotografni bir joydan toping" },
    heroTitle: { type: String, default: "To'yingizga mos maskan va ijodkorni premium uslubda toping" },
    heroSubtitle: {
      type: String,
      default: "ToyimBor orqali to'yxona, fotograf va bron jarayonini mobilga mos, tez va ishonchli tarzda boshqaring."
    },
    description: {
      type: String,
      default: "ToyimBor to'y marosimlari uchun to'yxona, fotograf va bron boshqaruvini bir platformaga jamlaydi."
    },
    primaryColor: { type: String, default: "#0f766e" },
    supportEmail: { type: String, default: "support@toyimbor.uz" },
    contactPhone: { type: String, default: "+998 90 000 00 00" },
    address: { type: String, default: "Toshkent, O'zbekiston" },
    instagram: { type: String, default: "@toyimbor" },
    telegram: { type: String, default: "t.me/toyimbor" },
    logo: { type: mediaSchema, default: () => ({ url: "/assets/logo.svg" }) },
    heroVideo: { type: mediaSchema, default: () => ({ url: "", resourceType: "video" }) }
  },
  { timestamps: true }
);

const reviewSchema = new mongoose.Schema(
  {
    vendorType: { type: String, enum: ["venue", "photographer"], required: true, index: true },
    vendorId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
    vendorName: { type: String, required: true, trim: true },
    customerName: { type: String, required: true, trim: true },
    customerPhone: { type: String, default: "", trim: true },
    rating: { type: Number, min: 1, max: 5, required: true },
    comment: { type: String, required: true, trim: true },
    isApproved: { type: Boolean, default: true }
  },
  { timestamps: true }
);

const subscriptionSchema = new mongoose.Schema(
  {
    name: { type: String, default: "", trim: true },
    email: { type: String, default: "", trim: true, lowercase: true },
    phone: { type: String, default: "", trim: true },
    source: { type: String, default: "website", trim: true },
    note: { type: String, default: "", trim: true }
  },
  { timestamps: true }
);

const User = mongoose.model("User", userSchema);
const Venue = mongoose.model("Venue", venueSchema);
const Photographer = mongoose.model("Photographer", photographerSchema);
const Booking = mongoose.model("Booking", bookingSchema);
const SiteSettings = mongoose.model("SiteSettings", siteSettingsSchema);
const Review = mongoose.model("Review", reviewSchema);
const Subscription = mongoose.model("Subscription", subscriptionSchema);

const VENDOR_CONFIG = {
  venue: {
    model: Venue,
    role: "venue",
    label: "To'yxona",
    galleryLimit: 5,
    defaultHero: "/assets/placeholders/venue-lagoon.svg",
    defaultGallery: ["/assets/placeholders/venue-lagoon.svg", "/assets/placeholders/venue-palace.svg"]
  },
  photographer: {
    model: Photographer,
    role: "photographer",
    label: "Fotograf",
    galleryLimit: 5,
    defaultHero: "/assets/placeholders/photo-cinema.svg",
    defaultGallery: ["/assets/placeholders/photo-cinema.svg", "/assets/placeholders/photo-editorial.svg"]
  }
};

function isCloudinaryReady() {
  return Boolean(process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_API_SECRET);
}

function slugifyText(value) {
  const normalized = String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return normalized || `item-${Date.now()}`;
}

function sanitizeEmail(email) {
  return String(email || "").trim().toLowerCase();
}

function parseNumber(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function normalizePhone(phone) {
  return String(phone || "").replace(/[^\d+]/g, "").trim();
}

function parseList(value) {
  if (Array.isArray(value)) {
    return value
      .flatMap((entry) => String(entry).split(","))
      .map((entry) => entry.trim())
      .filter(Boolean);
  }
  if (typeof value !== "string") {
    return [];
  }
  const trimmed = value.trim();
  if (!trimmed) {
    return [];
  }
  if (trimmed.startsWith("[")) {
    try {
      return parseList(JSON.parse(trimmed));
    } catch (error) {
      return trimmed
        .split(/\r?\n|,/)
        .map((entry) => entry.trim())
        .filter(Boolean);
    }
  }
  return trimmed
    .split(/\r?\n|,/)
    .map((entry) => entry.trim())
    .filter(Boolean);
}

function uniqueSlug(base, suffix) {
  return `${slugifyText(base)}-${suffix.slice(-5).toLowerCase()}`;
}

function isMongoRelatedError(error) {
  const name = String(error?.name || "");
  const message = String(error?.message || "");
  return (
    name.includes("Mongo") ||
    name.includes("MongooseServerSelection") ||
    /server selection timed out|ReplicaSetNoPrimary|ECONNREFUSED|ECONNRESET|connection <monitor>|not connected/i.test(message)
  );
}

function generatePassword(length = 10) {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$";
  return Array.from({ length }, () => alphabet[Math.floor(Math.random() * alphabet.length)]).join("");
}

function serializeUser(user) {
  return {
    id: user._id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    role: user.role,
    isActive: user.isActive,
    linkedProfileId: user.linkedProfileId,
    lastLoginAt: user.lastLoginAt
  };
}

function safeVendorPayload(doc, vendorType) {
  const config = VENDOR_CONFIG[vendorType];
  if (!config || !doc) {
    return null;
  }
  const payload = doc.toObject ? doc.toObject() : doc;
  return {
    ...payload,
    vendorType,
    heroImageUrl: payload.heroImage?.url || config.defaultHero,
    galleryUrls: (payload.gallery || []).map((item) => item.url).filter(Boolean)
  };
}

function monthRange(monthParam) {
  const today = new Date();
  const monthToken = /^\d{4}-\d{2}$/.test(String(monthParam || "")) ? monthParam : `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}`;
  const [year, month] = monthToken.split("-").map(Number);
  const start = new Date(Date.UTC(year, month - 1, 1));
  const next = new Date(Date.UTC(year, month, 1));
  return {
    monthToken,
    start: start.toISOString().slice(0, 10),
    endExclusive: next.toISOString().slice(0, 10)
  };
}

async function uploadToCloudinary(file, folder, resourceType) {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: `toyimbor/${folder}`,
        resource_type: resourceType
      },
      (error, result) => {
        if (error) {
          reject(error);
          return;
        }
        resolve({
          url: result.secure_url,
          publicId: result.public_id,
          resourceType: result.resource_type,
          mimeType: file.mimetype
        });
      }
    );
    Readable.from(file.buffer).pipe(stream);
  });
}

async function storeLocally(file, folder) {
  const extension =
    path.extname(file.originalname) ||
    (file.mimetype.includes("png")
      ? ".png"
      : file.mimetype.includes("svg")
        ? ".svg"
        : file.mimetype.includes("webp")
          ? ".webp"
          : file.mimetype.includes("video")
            ? ".mp4"
            : ".jpg");
  const safeFolder = folder.replace(/[\\/:*?"<>|]/g, "-");
  const relativeFolder = path.join("uploads", safeFolder);
  const absoluteFolder = path.join(PUBLIC_DIR, relativeFolder);
  fs.mkdirSync(absoluteFolder, { recursive: true });
  const filename = `${Date.now()}-${crypto.randomUUID().slice(0, 8)}${extension}`;
  const absolutePath = path.join(absoluteFolder, filename);
  fs.writeFileSync(absolutePath, file.buffer);
  return {
    url: `/${path.join(relativeFolder, filename).replace(/\\/g, "/")}`,
    publicId: "",
    resourceType: file.mimetype.startsWith("video") ? "video" : "image",
    mimeType: file.mimetype
  };
}

async function saveUploadedFile(file, folder) {
  if (!file) {
    return null;
  }
  const resourceType = file.mimetype.startsWith("video") ? "video" : "image";
  if (isCloudinaryReady()) {
    return uploadToCloudinary(file, folder, resourceType);
  }
  return storeLocally(file, folder);
}

async function saveGallery(files, folder, existingGallery, limit) {
  const safeExisting = Array.isArray(existingGallery) ? existingGallery : [];
  const nextGallery = [...safeExisting];
  for (const file of files.slice(0, limit)) {
    const uploaded = await saveUploadedFile(file, folder);
    if (uploaded) {
      nextGallery.push(uploaded);
    }
  }
  return nextGallery.slice(0, limit);
}

function authRequired(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token) {
    res.status(401).json({ error: "Avtorizatsiya talab qilinadi." });
    return;
  }
  try {
    req.auth = jwt.verify(token, JWT_SECRET);
    next();
  } catch (error) {
    res.status(401).json({ error: "Sessiya muddati tugagan yoki token noto'g'ri." });
  }
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!roles.includes(req.auth.role)) {
      res.status(403).json({ error: "Bu amal uchun ruxsat yo'q." });
      return;
    }
    next();
  };
}

async function ensureSettings() {
  let settings = await SiteSettings.findOne();
  if (!settings) {
    settings = await SiteSettings.create({});
  }
  return settings;
}

async function createVendorProfile(user, seedData = {}) {
  const config = Object.values(VENDOR_CONFIG).find((item) => item.role === user.role);
  if (!config) {
    return null;
  }

  const commonFields = {
    ownerId: user._id,
    name: seedData.name || user.name,
    slug: uniqueSlug(seedData.name || user.name, String(user._id)),
    city: seedData.city || "Toshkent",
    district: seedData.district || "",
    address: seedData.address || "",
    summary: seedData.summary || "",
    description: seedData.description || "",
    phone: seedData.phone || user.phone || "",
    telegram: seedData.telegram || "",
    instagram: seedData.instagram || "",
    isPublished: typeof seedData.isPublished === "boolean" ? seedData.isPublished : true,
    isFeatured: Boolean(seedData.isFeatured),
    heroImage: {
      url: seedData.heroImage?.url || config.defaultHero,
      publicId: "",
      resourceType: "image",
      mimeType: "image/svg+xml"
    },
    gallery: (seedData.gallery || config.defaultGallery).map((url) => ({
      url,
      publicId: "",
      resourceType: "image",
      mimeType: "image/svg+xml"
    }))
  };

  let profile;
  if (user.role === "venue") {
    profile = await Venue.create({
      ...commonFields,
      capacity: seedData.capacity || 250,
      minCapacity: seedData.minCapacity || 80,
      pricePerPerson: seedData.pricePerPerson || 180000,
      hallCount: seedData.hallCount || 1,
      parkingSpaces: seedData.parkingSpaces || 24,
      kitchen: seedData.kitchen || "Milliy va Yevropa taomlari",
      responseTime: seedData.responseTime || "15 daqiqa ichida",
      amenities: seedData.amenities || ["Avtoturargoh", "Sahna", "LED ekran"],
      features: seedData.features || ["Kelin-kuyov kutib olish", "VIP xona"],
      rating: seedData.rating || 4.9,
      reviewCount: seedData.reviewCount || 12
    });
  } else {
    profile = await Photographer.create({
      ...commonFields,
      specialty: seedData.specialty || "Wedding Storytelling",
      experienceYears: seedData.experienceYears || 4,
      teamSize: seedData.teamSize || 2,
      turnaroundDays: seedData.turnaroundDays || 7,
      startingPrice: seedData.startingPrice || 4500000,
      responseTime: seedData.responseTime || "30 daqiqa ichida",
      serviceCities: seedData.serviceCities || ["Toshkent", "Samarqand"],
      equipment: seedData.equipment || ["Sony A7 IV", "DJI RS3", "Drone"],
      rating: seedData.rating || 5,
      reviewCount: seedData.reviewCount || 10
    });
  }

  user.linkedProfileId = profile._id;
  await user.save();
  return profile;
}

async function ensureVendorProfile(user) {
  if (!["venue", "photographer"].includes(user.role)) {
    return null;
  }
  const model = user.role === "venue" ? Venue : Photographer;
  let profile = user.linkedProfileId ? await model.findById(user.linkedProfileId) : null;
  if (!profile) {
    profile = await model.findOne({ ownerId: user._id });
  }
  if (!profile) {
    profile = await createVendorProfile(user);
  }
  if (profile && (!user.linkedProfileId || String(user.linkedProfileId) !== String(profile._id))) {
    user.linkedProfileId = profile._id;
    await user.save();
  }
  return profile;
}

async function getVendorDoc(vendorType, vendorId) {
  const config = VENDOR_CONFIG[vendorType];
  if (!config) {
    return null;
  }
  return config.model.findById(vendorId);
}

async function ensureSlotAvailable(vendorType, vendorId, date, slot, ignoreBookingId = null) {
  const query = {
    vendorType,
    vendorId,
    date,
    slot,
    status: { $in: ACTIVE_BOOKING_STATUSES }
  };
  if (ignoreBookingId) {
    query._id = { $ne: ignoreBookingId };
  }
  const existing = await Booking.findOne(query);
  return !existing;
}

async function buildAvailabilityMap(vendorType, vendorId, monthToken) {
  const range = monthRange(monthToken);
  const bookings = await Booking.find({
    vendorType,
    vendorId,
    date: { $gte: range.start, $lt: range.endExclusive },
    status: { $in: ACTIVE_BOOKING_STATUSES }
  })
    .sort({ date: 1, createdAt: 1 })
    .lean();

  const days = {};
  for (const booking of bookings) {
    if (!days[booking.date]) {
      days[booking.date] = {};
    }
    days[booking.date][booking.slot] = {
      status: booking.status,
      bookingId: booking._id,
      customerName: booking.customerName,
      customerPhone: booking.customerPhone
    };
  }
  return {
    month: range.monthToken,
    slots: SLOT_DEFINITIONS,
    days
  };
}

async function buildVendorStats(vendorType, vendorId) {
  const bookings = await Booking.find({
    vendorType,
    vendorId,
    status: { $in: ACTIVE_BOOKING_STATUSES }
  }).lean();

  const approvedRevenue = bookings
    .filter((booking) => booking.status === "approved")
    .reduce((total, booking) => total + Number(booking.estimatedTotal || 0), 0);

  const now = new Date();
  const currentMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;

  return {
    totalBookings: bookings.length,
    pendingBookings: bookings.filter((booking) => booking.status === "pending").length,
    approvedBookings: bookings.filter((booking) => booking.status === "approved").length,
    offlineBlocks: bookings.filter((booking) => booking.status === "offline").length,
    estimatedRevenue: approvedRevenue,
    currentMonthCount: bookings.filter((booking) => booking.date.startsWith(currentMonth)).length
  };
}

async function recalculateVendorRating(vendorType, vendorId) {
  const config = VENDOR_CONFIG[vendorType];
  if (!config) {
    return;
  }
  const [aggregate] = await Review.aggregate([
    {
      $match: {
        vendorType,
        vendorId: new mongoose.Types.ObjectId(vendorId),
        isApproved: true
      }
    },
    {
      $group: {
        _id: null,
        averageRating: { $avg: "$rating" },
        reviewCount: { $sum: 1 }
      }
    }
  ]);

  const profile = await config.model.findById(vendorId);
  if (!profile) {
    return;
  }
  profile.rating = aggregate?.averageRating ? Number(aggregate.averageRating.toFixed(1)) : 0;
  profile.reviewCount = aggregate?.reviewCount || 0;
  await profile.save();
}

async function buildAdminStats() {
  const [totalVenues, totalPhotographers, totalUsers, totalBookings, pendingBookings, totalSubscriptions, approvedRevenue] = await Promise.all([
    Venue.countDocuments(),
    Photographer.countDocuments(),
    User.countDocuments(),
    Booking.countDocuments(),
    Booking.countDocuments({ status: "pending" }),
    Subscription.countDocuments(),
    Booking.aggregate([
      { $match: { status: "approved" } },
      { $group: { _id: null, total: { $sum: "$estimatedTotal" } } }
    ])
  ]);

  const months = [];
  const now = new Date();
  for (let offset = 5; offset >= 0; offset -= 1) {
    const date = new Date(Date.UTC(now.getFullYear(), now.getMonth() - offset, 1));
    months.push(`${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`);
  }

  const trendSource = await Booking.find({ date: { $gte: `${months[0]}-01` } })
    .select("date status")
    .lean();

  return {
    totalVenues,
    totalPhotographers,
    totalUsers,
    totalBookings,
    pendingBookings,
    totalSubscriptions,
    approvedRevenue: approvedRevenue[0]?.total || 0,
    trend: months.map((month) => ({
      month,
      count: trendSource.filter((item) => item.date.startsWith(month) && ACTIVE_BOOKING_STATUSES.includes(item.status)).length
    }))
  };
}

async function bootstrapDefaults() {
  await ensureSettings();

  const adminEmail = sanitizeEmail(process.env.ADMIN_EMAIL || "admin@toyimbor.uz");
  let admin = await User.findOne({ email: adminEmail });
  if (!admin) {
    admin = await User.create({
      name: process.env.ADMIN_NAME || "ToyimBor Admin",
      email: adminEmail,
      role: "admin",
      phone: "+998900000000",
      passwordHash: await bcrypt.hash(process.env.ADMIN_PASSWORD || "Admin123!", 10)
    });
  }

  if (String(process.env.SEED_DEMO || "true").toLowerCase() === "false") {
    return;
  }

  if (!(await Venue.countDocuments())) {
    const venueSeeds = [
      {
        user: {
          name: "Laguna Palace",
          email: "venue1@toyimbor.uz",
          phone: "+998901112233",
          password: "Venue123!"
        },
        profile: {
          name: "Laguna Palace",
          district: "Yunusobod",
          address: "Yunusobod tumani, 17-kvartal",
          summary: "600 kishilik premium to'yxona, LED sahna va katta parking bilan.",
          description: "Laguna Palace zamonaviy yorug'lik, premium xizmat va to'liq boshqaruv uchun mo'ljallangan to'yxona. Menyu, kutib olish va sahna ssenariysi moslashtiriladi.",
          capacity: 600,
          minCapacity: 180,
          hallCount: 2,
          parkingSpaces: 80,
          pricePerPerson: 235000,
          amenities: ["Premium dekor", "Keng parking", "LED sahna", "Kids zone"],
          features: ["Live band maydoni", "VIP kutish xonasi"],
          isFeatured: true,
          rating: 5,
          reviewCount: 48,
          heroImage: { url: "/assets/placeholders/venue-lagoon.svg" },
          gallery: ["/assets/placeholders/venue-lagoon.svg", "/assets/placeholders/venue-palace.svg"]
        }
      },
      {
        user: {
          name: "Atlas Marquee",
          email: "venue2@toyimbor.uz",
          phone: "+998902224466",
          password: "Venue123!"
        },
        profile: {
          name: "Atlas Marquee",
          district: "Chilonzor",
          address: "Chilonzor, Bunyodkor ko'chasi",
          summary: "Minimal va premium uslubdagi shinam to'yxona.",
          description: "Atlas Marquee kichik va o'rta formatdagi marosimlar uchun premium atmosfera, foto zonalar va mahoratli servis jamoasi bilan ishlaydi.",
          capacity: 320,
          minCapacity: 100,
          hallCount: 1,
          parkingSpaces: 30,
          pricePerPerson: 190000,
          amenities: ["Foto zona", "Wi-Fi", "Valet parking"],
          features: ["Compact premium hall", "Yorug' interyer"],
          heroImage: { url: "/assets/placeholders/venue-palace.svg" },
          gallery: ["/assets/placeholders/venue-palace.svg", "/assets/placeholders/venue-lagoon.svg"]
        }
      }
    ];

    for (const seed of venueSeeds) {
      let user = await User.findOne({ email: seed.user.email });
      if (!user) {
        user = await User.create({
          name: seed.user.name,
          email: seed.user.email,
          role: "venue",
          phone: seed.user.phone,
          passwordHash: await bcrypt.hash(seed.user.password, 10)
        });
      }
      const existing = await Venue.findOne({ ownerId: user._id });
      if (!existing) {
        await createVendorProfile(user, seed.profile);
      }
    }
  }

  if (!(await Photographer.countDocuments())) {
    const photographerSeeds = [
      {
        user: {
          name: "Cinema Nazar",
          email: "photo1@toyimbor.uz",
          phone: "+998903334455",
          password: "Photo123!"
        },
        profile: {
          name: "Cinema Nazar",
          district: "Mirobod",
          address: "Mirobod tumani, Oybek ko'chasi",
          summary: "Kino uslubida to'y hikoyalarini suratga oluvchi premium jamoa.",
          description: "Drone, gimbal va rang ishlov berish bilan to'yingizni kuchli storytelling video va foto albomga aylantiramiz.",
          specialty: "Cinematic Wedding",
          experienceYears: 8,
          teamSize: 3,
          turnaroundDays: 5,
          startingPrice: 6800000,
          serviceCities: ["Toshkent", "Samarqand", "Buxoro"],
          equipment: ["Sony FX3", "DJI Air 3", "Gimbal"],
          isFeatured: true,
          heroImage: { url: "/assets/placeholders/photo-cinema.svg" },
          gallery: ["/assets/placeholders/photo-cinema.svg", "/assets/placeholders/photo-editorial.svg"]
        }
      },
      {
        user: {
          name: "Editorial Frames",
          email: "photo2@toyimbor.uz",
          phone: "+998904445566",
          password: "Photo123!"
        },
        profile: {
          name: "Editorial Frames",
          district: "Yakkasaroy",
          address: "Yakkasaroy, Shota Rustaveli ko'chasi",
          summary: "Editorial, soft light va premium album tayyorlovchi duo.",
          description: "Kelin-kuyov uchun moda jurnali uslubidagi portretlar, tez yetkazib berish va premium retush xizmatlari.",
          specialty: "Editorial Portrait",
          experienceYears: 6,
          teamSize: 2,
          turnaroundDays: 6,
          startingPrice: 5200000,
          serviceCities: ["Toshkent", "Andijon"],
          equipment: ["Canon R6", "Studio flash", "Prime lens set"],
          heroImage: { url: "/assets/placeholders/photo-editorial.svg" },
          gallery: ["/assets/placeholders/photo-editorial.svg", "/assets/placeholders/photo-cinema.svg"]
        }
      }
    ];

    for (const seed of photographerSeeds) {
      let user = await User.findOne({ email: seed.user.email });
      if (!user) {
        user = await User.create({
          name: seed.user.name,
          email: seed.user.email,
          role: "photographer",
          phone: seed.user.phone,
          passwordHash: await bcrypt.hash(seed.user.password, 10)
        });
      }
      const existing = await Photographer.findOne({ ownerId: user._id });
      if (!existing) {
        await createVendorProfile(user, seed.profile);
      }
    }
  }
}

app.get("/api/health", async (req, res) => {
  res.json({
    ok: true,
    service: "ToyimBor API",
    cloudinaryReady: isCloudinaryReady(),
    slots: SLOT_DEFINITIONS
  });
});

app.get("/api/settings", async (req, res) => {
  const settings = await ensureSettings();
  res.json(settings);
});

app.get("/api/discovery", async (req, res) => {
  const [settings, featuredVenues, featuredPhotographers, adminStats] = await Promise.all([
    ensureSettings(),
    Venue.find({ isPublished: true }).sort({ isFeatured: -1, createdAt: -1 }).limit(6).lean(),
    Photographer.find({ isPublished: true }).sort({ isFeatured: -1, createdAt: -1 }).limit(6).lean(),
    buildAdminStats()
  ]);

  res.json({
    settings,
    featuredVenues: featuredVenues.map((item) => safeVendorPayload(item, "venue")),
    featuredPhotographers: featuredPhotographers.map((item) => safeVendorPayload(item, "photographer")),
    stats: adminStats,
    slots: SLOT_DEFINITIONS
  });
});

app.get("/api/search", async (req, res) => {
  const q = String(req.query.q || "").trim();
  const city = String(req.query.city || "").trim();
  const normalizedQ = q ? new RegExp(q, "i") : null;

  const [venues, photographers] = await Promise.all([
    Venue.find({
      isPublished: true,
      ...(city ? { city: new RegExp(city, "i") } : {}),
      ...(normalizedQ
        ? {
            $or: [{ name: normalizedQ }, { summary: normalizedQ }, { district: normalizedQ }, { address: normalizedQ }]
          }
        : {})
    })
      .limit(12)
      .lean(),
    Photographer.find({
      isPublished: true,
      ...(city ? { city: new RegExp(city, "i") } : {}),
      ...(normalizedQ
        ? {
            $or: [{ name: normalizedQ }, { summary: normalizedQ }, { specialty: normalizedQ }, { district: normalizedQ }]
          }
        : {})
    })
      .limit(12)
      .lean()
  ]);

  res.json({
    venues: venues.map((item) => safeVendorPayload(item, "venue")),
    photographers: photographers.map((item) => safeVendorPayload(item, "photographer"))
  });
});

app.get("/api/venues", async (req, res) => {
  const minCapacity = parseNumber(req.query.capacity, 0);
  const maxPrice = parseNumber(req.query.maxPrice, 0);
  const q = String(req.query.q || "").trim();
  const city = String(req.query.city || "").trim();
  const district = String(req.query.district || "").trim();
  const sort = String(req.query.sort || "featured");

  const query = {
    isPublished: true,
    ...(city ? { city: new RegExp(city, "i") } : {}),
    ...(district ? { district: new RegExp(district, "i") } : {}),
    ...(minCapacity ? { capacity: { $gte: minCapacity } } : {}),
    ...(maxPrice ? { pricePerPerson: { $lte: maxPrice } } : {}),
    ...(q ? { $or: [{ name: new RegExp(q, "i") }, { summary: new RegExp(q, "i") }, { address: new RegExp(q, "i") }] } : {})
  };

  const sortMap = {
    featured: { isFeatured: -1, createdAt: -1 },
    priceAsc: { pricePerPerson: 1 },
    priceDesc: { pricePerPerson: -1 },
    capacityDesc: { capacity: -1 },
    newest: { createdAt: -1 }
  };

  const items = await Venue.find(query)
    .sort(sortMap[sort] || sortMap.featured)
    .lean();

  res.json({
    total: items.length,
    items: items.map((item) => safeVendorPayload(item, "venue"))
  });
});

app.get("/api/photographers", async (req, res) => {
  const maxPrice = parseNumber(req.query.maxPrice, 0);
  const q = String(req.query.q || "").trim();
  const city = String(req.query.city || "").trim();
  const specialty = String(req.query.specialty || "").trim();
  const sort = String(req.query.sort || "featured");

  const query = {
    isPublished: true,
    ...(city ? { city: new RegExp(city, "i") } : {}),
    ...(specialty ? { specialty: new RegExp(specialty, "i") } : {}),
    ...(maxPrice ? { startingPrice: { $lte: maxPrice } } : {}),
    ...(q ? { $or: [{ name: new RegExp(q, "i") }, { summary: new RegExp(q, "i") }, { specialty: new RegExp(q, "i") }] } : {})
  };

  const sortMap = {
    featured: { isFeatured: -1, createdAt: -1 },
    priceAsc: { startingPrice: 1 },
    priceDesc: { startingPrice: -1 },
    newest: { createdAt: -1 }
  };

  const items = await Photographer.find(query)
    .sort(sortMap[sort] || sortMap.featured)
    .lean();

  res.json({
    total: items.length,
    items: items.map((item) => safeVendorPayload(item, "photographer"))
  });
});

app.get("/api/venues/:id", async (req, res) => {
  const venue = await Venue.findById(req.params.id).lean();
  if (!venue || !venue.isPublished) {
    res.status(404).json({ error: "To'yxona topilmadi." });
    return;
  }
  const similar = await Venue.find({
    _id: { $ne: venue._id },
    isPublished: true,
    city: venue.city
  })
    .limit(4)
    .lean();
  res.json({
    item: safeVendorPayload(venue, "venue"),
    similar: similar.map((item) => safeVendorPayload(item, "venue"))
  });
});

app.get("/api/photographers/:id", async (req, res) => {
  const photographer = await Photographer.findById(req.params.id).lean();
  if (!photographer || !photographer.isPublished) {
    res.status(404).json({ error: "Fotograf topilmadi." });
    return;
  }
  const similar = await Photographer.find({
    _id: { $ne: photographer._id },
    isPublished: true,
    city: photographer.city
  })
    .limit(4)
    .lean();
  res.json({
    item: safeVendorPayload(photographer, "photographer"),
    similar: similar.map((item) => safeVendorPayload(item, "photographer"))
  });
});

app.get("/api/availability/:vendorType/:vendorId", async (req, res) => {
  const vendorType = req.params.vendorType;
  const vendor = await getVendorDoc(vendorType, req.params.vendorId);
  if (!vendor) {
    res.status(404).json({ error: "Profil topilmadi." });
    return;
  }
  const availability = await buildAvailabilityMap(vendorType, req.params.vendorId, req.query.month);
  res.json({
    ...availability,
    vendor: {
      id: vendor._id,
      name: vendor.name,
      vendorType
    }
  });
});

app.post("/api/bookings", async (req, res) => {
  const vendorType = String(req.body.vendorType || "");
  const vendorId = String(req.body.vendorId || "");
  const slot = String(req.body.slot || "");
  const date = String(req.body.date || "");
  const customerName = String(req.body.customerName || "").trim();
  const customerPhone = normalizePhone(req.body.customerPhone);
  const customerMessage = String(req.body.customerMessage || "").trim();
  const guestCount = parseNumber(req.body.guestCount, 0);

  if (!VENDOR_CONFIG[vendorType]) {
    res.status(400).json({ error: "Vendor turi noto'g'ri." });
    return;
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    res.status(400).json({ error: "Sana noto'g'ri formatda." });
    return;
  }
  if (!SLOT_DEFINITIONS.find((item) => item.key === slot)) {
    res.status(400).json({ error: "Vaqt oralig'i noto'g'ri." });
    return;
  }
  if (!customerName || !customerPhone) {
    res.status(400).json({ error: "Ism va telefon raqam majburiy." });
    return;
  }

  const vendor = await getVendorDoc(vendorType, vendorId);
  if (!vendor || !vendor.isPublished) {
    res.status(404).json({ error: "Profil topilmadi." });
    return;
  }

  if (!(await ensureSlotAvailable(vendorType, vendor._id, date, slot))) {
    res.status(409).json({ error: "Bu vaqt band. Iltimos boshqa vaqtni tanlang." });
    return;
  }

  const basePrice = vendorType === "venue" ? Number(vendor.pricePerPerson || 0) : Number(vendor.startingPrice || 0);
  const estimatedTotal = vendorType === "venue" ? basePrice * guestCount : basePrice;

  const booking = await Booking.create({
    vendorType,
    vendorId: vendor._id,
    vendorOwnerId: vendor.ownerId,
    vendorName: vendor.name,
    date,
    slot,
    status: "pending",
    source: "public",
    customerName,
    customerPhone,
    customerMessage,
    guestCount,
    estimatedTotal
  });

  res.status(201).json({
    message: "So'rovingiz yuborildi. Tasdiqlanishini kuting.",
    booking
  });
});

app.get("/api/bookings/lookup", async (req, res) => {
  const phone = normalizePhone(req.query.phone);
  if (!phone) {
    res.status(400).json({ error: "Telefon raqam kiriting." });
    return;
  }
  const items = await Booking.find({ customerPhone: phone })
    .sort({ date: -1, createdAt: -1 })
    .lean();
  res.json({ total: items.length, items });
});

app.post("/api/subscriptions", async (req, res) => {
  const name = String(req.body.name || "").trim();
  const email = sanitizeEmail(req.body.email);
  const phone = normalizePhone(req.body.phone);
  const note = String(req.body.note || "").trim();
  const source = String(req.body.source || "website").trim();

  if (!email && !phone) {
    res.status(400).json({ error: "Email yoki telefon raqam kiriting." });
    return;
  }

  const existing = await Subscription.findOne({
    ...(email ? { email } : { phone })
  });

  if (existing) {
    existing.name = name || existing.name;
    existing.phone = phone || existing.phone;
    existing.email = email || existing.email;
    existing.note = note || existing.note;
    existing.source = source || existing.source;
    await existing.save();
    res.json({ message: "Obuna ma'lumotlari yangilandi." });
    return;
  }

  await Subscription.create({
    name,
    email,
    phone,
    note,
    source
  });

  res.status(201).json({ message: "Obuna muvaffaqiyatli saqlandi." });
});

app.get("/api/reviews/:vendorType/:vendorId", async (req, res) => {
  const vendorType = String(req.params.vendorType || "");
  if (!VENDOR_CONFIG[vendorType]) {
    res.status(400).json({ error: "Vendor turi noto'g'ri." });
    return;
  }

  const vendor = await getVendorDoc(vendorType, req.params.vendorId);
  if (!vendor) {
    res.status(404).json({ error: "Profil topilmadi." });
    return;
  }

  const items = await Review.find({
    vendorType,
    vendorId: vendor._id,
    isApproved: true
  })
    .sort({ createdAt: -1 })
    .limit(24)
    .lean();

  res.json({
    averageRating: Number(vendor.rating || 0),
    reviewCount: Number(vendor.reviewCount || 0),
    items
  });
});

app.post("/api/reviews", async (req, res) => {
  const vendorType = String(req.body.vendorType || "");
  const vendorId = String(req.body.vendorId || "");
  const customerName = String(req.body.customerName || "").trim();
  const customerPhone = normalizePhone(req.body.customerPhone);
  const comment = String(req.body.comment || "").trim();
  const rating = parseNumber(req.body.rating, 0);

  if (!VENDOR_CONFIG[vendorType]) {
    res.status(400).json({ error: "Vendor turi noto'g'ri." });
    return;
  }
  if (!customerName || !comment) {
    res.status(400).json({ error: "Ism va sharh majburiy." });
    return;
  }
  if (rating < 1 || rating > 5) {
    res.status(400).json({ error: "Reyting 1 dan 5 gacha bo'lishi kerak." });
    return;
  }

  const vendor = await getVendorDoc(vendorType, vendorId);
  if (!vendor) {
    res.status(404).json({ error: "Profil topilmadi." });
    return;
  }

  await Review.create({
    vendorType,
    vendorId: vendor._id,
    vendorName: vendor.name,
    customerName,
    customerPhone,
    rating,
    comment
  });
  await recalculateVendorRating(vendorType, vendor._id);

  res.status(201).json({ message: "Sharhingiz yuborildi. Rahmat." });
});

app.post("/api/auth/login", async (req, res) => {
  const email = sanitizeEmail(req.body.email);
  const password = String(req.body.password || "");

  if (!email || !password) {
    res.status(400).json({ error: "Email va parol majburiy." });
    return;
  }

  const user = await User.findOne({ email });
  if (!user || !user.isActive) {
    res.status(401).json({ error: "Login ma'lumotlari noto'g'ri." });
    return;
  }
  if (!(await bcrypt.compare(password, user.passwordHash))) {
    res.status(401).json({ error: "Login ma'lumotlari noto'g'ri." });
    return;
  }

  if (user.role !== "admin") {
    await ensureVendorProfile(user);
  }

  user.lastLoginAt = new Date();
  await user.save();

  const token = jwt.sign(
    {
      userId: String(user._id),
      role: user.role
    },
    JWT_SECRET,
    { expiresIn: "60d" }
  );

  res.json({
    token,
    user: serializeUser(user)
  });
});

app.get("/api/me", authRequired, async (req, res) => {
  const user = await User.findById(req.auth.userId);
  if (!user || !user.isActive) {
    res.status(401).json({ error: "Foydalanuvchi topilmadi." });
    return;
  }
  if (user.role !== "admin") {
    await ensureVendorProfile(user);
  }
  res.json({ user: serializeUser(user) });
});

app.patch("/api/me/password", authRequired, async (req, res) => {
  const user = await User.findById(req.auth.userId);
  if (!user) {
    res.status(404).json({ error: "Foydalanuvchi topilmadi." });
    return;
  }
  const currentPassword = String(req.body.currentPassword || "");
  const nextPassword = String(req.body.nextPassword || "");
  if (!currentPassword || nextPassword.length < 6) {
    res.status(400).json({ error: "Yangi parol kamida 6 belgidan iborat bo'lsin." });
    return;
  }
  if (!(await bcrypt.compare(currentPassword, user.passwordHash))) {
    res.status(400).json({ error: "Amaldagi parol noto'g'ri." });
    return;
  }
  user.passwordHash = await bcrypt.hash(nextPassword, 10);
  await user.save();
  res.json({ message: "Parol yangilandi." });
});

app.get("/api/dashboard/vendor", authRequired, requireRole("venue", "photographer"), async (req, res) => {
  const user = await User.findById(req.auth.userId);
  const profile = await ensureVendorProfile(user);
  const vendorType = user.role === "venue" ? "venue" : "photographer";
  const stats = await buildVendorStats(vendorType, profile._id);
  const recentBookings = await Booking.find({
    vendorType,
    vendorId: profile._id
  })
    .sort({ date: -1, createdAt: -1 })
    .limit(12)
    .lean();
  res.json({
    user: serializeUser(user),
    vendorType,
    profile: safeVendorPayload(profile, vendorType),
    stats,
    recentBookings,
    slots: SLOT_DEFINITIONS
  });
});

app.get("/api/me/bookings", authRequired, requireRole("venue", "photographer"), async (req, res) => {
  const user = await User.findById(req.auth.userId);
  const profile = await ensureVendorProfile(user);
  const vendorType = user.role === "venue" ? "venue" : "photographer";
  const query = {
    vendorType,
    vendorId: profile._id
  };
  if (req.query.month) {
    const range = monthRange(req.query.month);
    query.date = { $gte: range.start, $lt: range.endExclusive };
  }
  const items = await Booking.find(query)
    .sort({ date: 1, createdAt: -1 })
    .lean();
  res.json({ items, slots: SLOT_DEFINITIONS });
});

app.put(
  "/api/me/vendor-profile",
  authRequired,
  requireRole("venue", "photographer"),
  upload.fields([
    { name: "heroImage", maxCount: 1 },
    { name: "gallery", maxCount: 5 }
  ]),
  async (req, res) => {
    const user = await User.findById(req.auth.userId);
    const currentName = user.name;
    const profile = await ensureVendorProfile(user);
    const vendorType = user.role === "venue" ? "venue" : "photographer";
    const config = VENDOR_CONFIG[vendorType];
    const files = req.files || {};

    const name = String(req.body.name || profile.name).trim();
    if (!name) {
      res.status(400).json({ error: "Profil nomi majburiy." });
      return;
    }

    const payload = {
      name,
      city: String(req.body.city || profile.city).trim(),
      district: String(req.body.district || profile.district).trim(),
      address: String(req.body.address || profile.address).trim(),
      summary: String(req.body.summary || profile.summary).trim(),
      description: String(req.body.description || profile.description).trim(),
      phone: normalizePhone(req.body.phone || profile.phone),
      telegram: String(req.body.telegram || profile.telegram).trim(),
      instagram: String(req.body.instagram || profile.instagram).trim(),
      responseTime: String(req.body.responseTime || profile.responseTime).trim(),
      isPublished: String(req.body.isPublished || "true") !== "false"
    };

    if (files.heroImage?.[0]) {
      payload.heroImage = await saveUploadedFile(files.heroImage[0], `${vendorType}-hero`);
    }

    const replaceGallery = String(req.body.replaceGallery || "false") === "true";
    if (files.gallery?.length) {
      payload.gallery = await saveGallery(files.gallery, `${vendorType}-gallery`, replaceGallery ? [] : profile.gallery, config.galleryLimit);
    } else if (replaceGallery) {
      payload.gallery = [];
    }

    if (vendorType === "venue") {
      Object.assign(payload, {
        capacity: parseNumber(req.body.capacity, profile.capacity),
        minCapacity: parseNumber(req.body.minCapacity, profile.minCapacity),
        pricePerPerson: parseNumber(req.body.pricePerPerson, profile.pricePerPerson),
        hallCount: parseNumber(req.body.hallCount, profile.hallCount),
        parkingSpaces: parseNumber(req.body.parkingSpaces, profile.parkingSpaces),
        kitchen: String(req.body.kitchen || profile.kitchen).trim(),
        amenities: parseList(req.body.amenities),
        features: parseList(req.body.features)
      });
    } else {
      Object.assign(payload, {
        specialty: String(req.body.specialty || profile.specialty).trim(),
        experienceYears: parseNumber(req.body.experienceYears, profile.experienceYears),
        teamSize: parseNumber(req.body.teamSize, profile.teamSize),
        turnaroundDays: parseNumber(req.body.turnaroundDays, profile.turnaroundDays),
        startingPrice: parseNumber(req.body.startingPrice, profile.startingPrice),
        serviceCities: parseList(req.body.serviceCities),
        equipment: parseList(req.body.equipment)
      });
    }

    if (name !== profile.name) {
      profile.slug = uniqueSlug(name, String(profile._id));
      if (currentName === user.name) {
        user.name = name;
        await user.save();
      }
    }
    Object.assign(profile, payload);
    await profile.save();

    res.json({
      message: `${config.label} profili saqlandi.`,
      profile: safeVendorPayload(profile, vendorType)
    });
  }
);

app.post("/api/me/bookings/offline", authRequired, requireRole("venue", "photographer"), async (req, res) => {
  const user = await User.findById(req.auth.userId);
  const profile = await ensureVendorProfile(user);
  const vendorType = user.role === "venue" ? "venue" : "photographer";
  const date = String(req.body.date || "");
  const slot = String(req.body.slot || "");
  const note = String(req.body.note || "Offline band").trim();

  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    res.status(400).json({ error: "Sana noto'g'ri." });
    return;
  }
  if (!SLOT_DEFINITIONS.find((item) => item.key === slot)) {
    res.status(400).json({ error: "Vaqt oralig'i noto'g'ri." });
    return;
  }
  if (!(await ensureSlotAvailable(vendorType, profile._id, date, slot))) {
    res.status(409).json({ error: "Bu slot allaqachon band." });
    return;
  }

  const booking = await Booking.create({
    vendorType,
    vendorId: profile._id,
    vendorOwnerId: user._id,
    vendorName: profile.name,
    date,
    slot,
    status: "offline",
    source: "owner",
    customerName: "Offline band",
    customerPhone: user.phone || "",
    customerMessage: note,
    guestCount: 0,
    estimatedTotal: 0,
    notes: note
  });

  res.status(201).json({
    message: "Offline band qo'shildi.",
    booking
  });
});

app.patch("/api/bookings/:id/status", authRequired, async (req, res) => {
  const user = await User.findById(req.auth.userId);
  const booking = await Booking.findById(req.params.id);
  if (!user || !booking) {
    res.status(404).json({ error: "Buyurtma topilmadi." });
    return;
  }

  const nextStatus = String(req.body.status || "");
  const allowedStatuses = ["approved", "rejected", "cancelled", "offline"];
  if (!allowedStatuses.includes(nextStatus)) {
    res.status(400).json({ error: "Status noto'g'ri." });
    return;
  }

  const isAdmin = user.role === "admin";
  const ownsBooking = String(booking.vendorOwnerId) === String(user._id);
  if (!isAdmin && !ownsBooking) {
    res.status(403).json({ error: "Siz bu bronni boshqara olmaysiz." });
    return;
  }

  if (nextStatus === "approved" && !(await ensureSlotAvailable(booking.vendorType, booking.vendorId, booking.date, booking.slot, booking._id))) {
    res.status(409).json({ error: "Bu slot boshqa bron bilan band bo'lib qoldi." });
    return;
  }

  booking.status = nextStatus;
  booking.notes = String(req.body.notes || booking.notes || "").trim();
  await booking.save();

  res.json({
    message: "Bron holati yangilandi.",
    booking
  });
});

app.get("/api/dashboard/admin", authRequired, requireRole("admin"), async (req, res) => {
  const [stats, recentBookings, users, venues, photographers, settings] = await Promise.all([
    buildAdminStats(),
    Booking.find().sort({ createdAt: -1 }).limit(14).lean(),
    User.find().sort({ createdAt: -1 }).limit(10).lean(),
    Venue.find().sort({ createdAt: -1 }).limit(6).lean(),
    Photographer.find().sort({ createdAt: -1 }).limit(6).lean(),
    ensureSettings()
  ]);

  res.json({
    stats,
    recentBookings,
    users: users.map((user) => serializeUser(user)),
    venues: venues.map((item) => safeVendorPayload(item, "venue")),
    photographers: photographers.map((item) => safeVendorPayload(item, "photographer")),
    settings
  });
});

app.get("/api/admin/users", authRequired, requireRole("admin"), async (req, res) => {
  const items = await User.find().sort({ createdAt: -1 }).lean();
  res.json({
    items: items.map((user) => serializeUser(user))
  });
});

app.post("/api/admin/users", authRequired, requireRole("admin"), async (req, res) => {
  const name = String(req.body.name || "").trim();
  const email = sanitizeEmail(req.body.email);
  const role = String(req.body.role || "");
  const phone = normalizePhone(req.body.phone);
  const password = String(req.body.password || generatePassword(10));
  const profileName = String(req.body.profileName || name).trim();

  if (!name || !email || !["admin", "venue", "photographer"].includes(role)) {
    res.status(400).json({ error: "Majburiy maydonlar to'ldirilmagan." });
    return;
  }
  if (await User.findOne({ email })) {
    res.status(409).json({ error: "Bu email bilan foydalanuvchi mavjud." });
    return;
  }

  const user = await User.create({
    name,
    email,
    role,
    phone,
    passwordHash: await bcrypt.hash(password, 10)
  });

  if (role === "venue" || role === "photographer") {
    await createVendorProfile(user, {
      name: profileName,
      city: String(req.body.city || "Toshkent"),
      district: String(req.body.district || ""),
      address: String(req.body.address || "")
    });
  }

  res.status(201).json({
    message: "Hisob yaratildi.",
    user: serializeUser(user),
    generatedPassword: password
  });
});

app.patch("/api/admin/users/:id", authRequired, requireRole("admin"), async (req, res) => {
  const user = await User.findById(req.params.id);
  if (!user) {
    res.status(404).json({ error: "Foydalanuvchi topilmadi." });
    return;
  }
  if (typeof req.body.isActive !== "undefined") {
    user.isActive = Boolean(req.body.isActive);
  }
  if (req.body.name) {
    user.name = String(req.body.name).trim();
  }
  if (req.body.phone) {
    user.phone = normalizePhone(req.body.phone);
  }

  let generatedPassword = "";
  if (String(req.body.resetPassword || "").toLowerCase() === "true") {
    generatedPassword = generatePassword(10);
    user.passwordHash = await bcrypt.hash(generatedPassword, 10);
  }
  await user.save();

  res.json({
    message: "Foydalanuvchi yangilandi.",
    user: serializeUser(user),
    generatedPassword
  });
});

app.get("/api/admin/listings", authRequired, requireRole("admin"), async (req, res) => {
  const [venues, photographers] = await Promise.all([
    Venue.find().sort({ createdAt: -1 }).lean(),
    Photographer.find().sort({ createdAt: -1 }).lean()
  ]);
  res.json({
    venues: venues.map((item) => safeVendorPayload(item, "venue")),
    photographers: photographers.map((item) => safeVendorPayload(item, "photographer"))
  });
});

app.patch("/api/admin/listings/:vendorType/:id", authRequired, requireRole("admin"), async (req, res) => {
  const vendorType = String(req.params.vendorType || "");
  const config = VENDOR_CONFIG[vendorType];
  if (!config) {
    res.status(400).json({ error: "Vendor turi noto'g'ri." });
    return;
  }
  const profile = await config.model.findById(req.params.id);
  if (!profile) {
    res.status(404).json({ error: "Profil topilmadi." });
    return;
  }
  if (typeof req.body.isPublished !== "undefined") {
    profile.isPublished = Boolean(req.body.isPublished);
  }
  if (typeof req.body.isFeatured !== "undefined") {
    profile.isFeatured = Boolean(req.body.isFeatured);
  }
  await profile.save();
  res.json({
    message: "Profil statusi yangilandi.",
    profile: safeVendorPayload(profile, vendorType)
  });
});

app.put(
  "/api/settings",
  authRequired,
  requireRole("admin"),
  upload.fields([
    { name: "logo", maxCount: 1 },
    { name: "heroVideo", maxCount: 1 }
  ]),
  async (req, res) => {
    const settings = await ensureSettings();
    const files = req.files || {};
    const payload = {
      siteName: String(req.body.siteName || settings.siteName).trim(),
      tagline: String(req.body.tagline || settings.tagline).trim(),
      heroTitle: String(req.body.heroTitle || settings.heroTitle).trim(),
      heroSubtitle: String(req.body.heroSubtitle || settings.heroSubtitle).trim(),
      description: String(req.body.description || settings.description).trim(),
      primaryColor: String(req.body.primaryColor || settings.primaryColor).trim(),
      supportEmail: String(req.body.supportEmail || settings.supportEmail).trim(),
      contactPhone: normalizePhone(req.body.contactPhone || settings.contactPhone),
      address: String(req.body.address || settings.address).trim(),
      instagram: String(req.body.instagram || settings.instagram).trim(),
      telegram: String(req.body.telegram || settings.telegram).trim()
    };

    if (files.logo?.[0]) {
      payload.logo = await saveUploadedFile(files.logo[0], "branding");
    }
    if (files.heroVideo?.[0]) {
      payload.heroVideo = await saveUploadedFile(files.heroVideo[0], "hero-video");
    }

    Object.assign(settings, payload);
    await settings.save();
    res.json({
      message: "Sayt sozlamalari saqlandi.",
      settings
    });
  }
);

app.get("/api/admin/bookings", authRequired, requireRole("admin"), async (req, res) => {
  const items = await Booking.find().sort({ createdAt: -1 }).lean();
  res.json({ items });
});

app.get("/favicon.ico", (req, res) => {
  res.status(204).end();
});

app.use((req, res) => {
  res.status(404).json({ error: "Sahifa topilmadi." });
});

app.use((error, req, res, next) => {
  if (res.headersSent) {
    next(error);
    return;
  }

  if (isMongoRelatedError(error)) {
    console.error(`[MongoDB] ${req.method} ${req.originalUrl}: ${error.message}`);
    res.status(503).json({
      error: "Ma'lumotlar bazasi bilan aloqa vaqtincha uzildi. Iltimos bir necha soniyadan keyin qayta urinib ko'ring."
    });
    return;
  }

  console.error(`[Server] ${req.method} ${req.originalUrl}:`, error.stack || error.message);
  res.status(Number(error.status) || 500).json({
    error: error.expose ? error.message : "Serverda kutilmagan xatolik yuz berdi."
  });
});

async function start() {
  try {
    await mongoose.connect(process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/toyimbor", {
      serverSelectionTimeoutMS: 5000
    });
    await bootstrapDefaults();
    app.listen(PORT, () => {
      console.log(`ToyimBor server running on http://localhost:${PORT}`);
    });
  } catch (error) {
    console.error("Server failed to start:", error.message);
    process.exit(1);
  }
}

start();
