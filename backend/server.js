
const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const multer = require("multer");
const path = require("path");
const fs = require("fs");
const helmet = require("helmet");
const { rateLimit } = require("express-rate-limit");

require("dotenv").config();

const Property = require("./models/Property");
const User = require("./models/User");
const Favorite = require("./models/Favorite");
const RentalRequest = require("./models/RentalRequest");

const authRoutes = require("./routes/auth");
const favoriteRoutes = require("./routes/favorites");
const rentalRequestRoutes = require("./routes/rentalRequests");
const adminRoutes = require("./routes/admin");

const { protect, authorize } = require("./middleware/auth");

const app = express();

const PORT = process.env.PORT || 5000;

const FRONTEND_URL =
  process.env.FRONTEND_URL || "http://localhost:5173";

// CORS CONFIGURATION
const allowedOrigins = FRONTEND_URL
  .split(",")
  .map((origin) => origin.trim().replace(/\/+$/, ""));

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin) {
        return callback(null, true);
      }

      const normalizedOrigin = origin.replace(/\/+$/, "");

      if (allowedOrigins.includes(normalizedOrigin)) {
        return callback(null, true);
      }

      return callback(new Error("Not allowed by CORS"));
    },
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
    allowedHeaders: ["Content-Type", "Authorization"]
  })
);

// PROPERTY VALIDATION
const validPropertyTypes = [
  "Apartment",
  "Villa",
  "Independent House"
];

function validatePropertyDetails(property) {
  const name = String(property.name ?? "").trim();
  const location = String(property.location ?? "").trim();
  const price = Number(property.price);
  const bedrooms = Number(property.bedrooms);
  const bathrooms = Number(property.bathrooms);
  const type = String(property.type ?? "").trim();

  if (name.length < 5 || name.length > 100) {
    return "Property name must contain 5–100 characters.";
  }

  if (location.length < 3 || location.length > 150) {
    return "Location must contain 3–150 characters.";
  }

  if (
    !Number.isInteger(price) ||
    price < 1000 ||
    price > 1000000
  ) {
    return "Monthly rent must be between ₹1,000 and ₹10,00,000.";
  }

  if (
    !Number.isInteger(bedrooms) ||
    bedrooms < 1 ||
    bedrooms > 20
  ) {
    return "Bedrooms must be a whole number between 1 and 20.";
  }

  if (
    !Number.isInteger(bathrooms) ||
    bathrooms < 1 ||
    bathrooms > 20
  ) {
    return "Bathrooms must be a whole number between 1 and 20.";
  }

  if (!validPropertyTypes.includes(type)) {
    return "Please select a valid property type.";
  }

  return null;
}

// IMAGE STORAGE
const uploadDirectory = path.join(
  __dirname,
  "uploads",
  "property-images"
);

fs.mkdirSync(uploadDirectory, { recursive: true });

// DELETE A NEWLY UPLOADED FILE IF A REQUEST FAILS
async function removeNewUpload(file) {
  if (!file?.path) return;

  try {
    await fs.promises.unlink(file.path);
  } catch (error) {
    if (error.code !== "ENOENT") {
      console.error("Uploaded file cleanup error:", error.message);
    }
  }
}

// DELETE ONLY IMAGES STORED IN RENTNEST'S UPLOAD FOLDER
async function deleteUploadedImage(imageUrl) {
  if (!imageUrl) return;

  try {
    const parsedUrl = new URL(imageUrl);

    if (!parsedUrl.pathname.startsWith("/uploads/property-images/")) {
      return;
    }

    const filename = path.basename(
      decodeURIComponent(parsedUrl.pathname)
    );

    if (!filename) return;

    const filePath = path.join(uploadDirectory, filename);

    if (path.dirname(filePath) !== uploadDirectory) return;

    await fs.promises.unlink(filePath);
  } catch (error) {
    if (error.code !== "ENOENT") {
      console.error("Image cleanup error:", error.message);
    }
  }
}

// SECURITY
// Allow the React frontend (port 5173) to display uploaded images (port 5000).
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: "cross-origin" }
  })
);

app.use(express.json({ limit: "1mb" }));

// AUTH RATE LIMITING
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    message: "Too many authentication attempts. Please try again later."
  }
});

app.use("/api/auth", authLimiter);

// IMAGE VALIDATION
const allowedMimeTypes = [
  "image/jpeg",
  "image/png",
  "image/webp"
];

const allowedExtensions = [
  ".jpg",
  ".jpeg",
  ".jfif",
  ".png",
  ".webp"
];

const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, uploadDirectory);
  },

  filename: function (req, file, cb) {
    const extension = path.extname(file.originalname).toLowerCase();

    const uniqueName =
      Date.now() +
      "-" +
      Math.round(Math.random() * 1e9) +
      extension;

    cb(null, uniqueName);
  }
});

const fileFilter = (req, file, cb) => {
  const extension = path.extname(file.originalname).toLowerCase();

  if (
    allowedMimeTypes.includes(file.mimetype) &&
    allowedExtensions.includes(extension)
  ) {
    return cb(null, true);
  }

  cb(new Error("Only JPG, JPEG, JFIF, PNG and WEBP images are allowed."));
};

const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 5 * 1024 * 1024,
    files: 1
  }
});

// SERVE UPLOADED IMAGES
app.use(
  "/uploads",
  express.static(path.join(__dirname, "uploads"))
);

// API ROUTES
app.use("/api/auth", authRoutes);
app.use("/api/favorites", favoriteRoutes);
app.use("/api/rental-requests", rentalRequestRoutes);
app.use("/api/admin", adminRoutes);

// HOME
app.get("/", (req, res) => {
  res.send("RentNest Backend is running securely!");
});

// GET ALL PROPERTIES
app.get("/api/properties", async (req, res) => {
  try {
    const properties = await Property.find().sort({
      createdAt: -1
    });

    res.json(properties);
  } catch (error) {
    console.error("Property fetch error:", error);

    res.status(500).json({
      message: "Unable to fetch properties."
    });
  }
});

// ADD PROPERTY
app.post(
  "/api/properties",
  protect,
  authorize("owner"),
  upload.single("image"),
  async (req, res) => {
    try {
      const validationError = validatePropertyDetails(req.body);

      if (validationError) {
        await removeNewUpload(req.file);

        return res.status(400).json({
          message: validationError
        });
      }

      const user = await User.findById(req.user.userId);

      if (!user) {
        await removeNewUpload(req.file);

        return res.status(401).json({
          message: "User not found."
        });
      }

      const imageUrl = req.file
        ? `${req.protocol}://${req.get("host")}/uploads/property-images/${req.file.filename}`
        : "https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?w=900";

      const property = new Property({
        name: String(req.body.name).trim(),
        location: String(req.body.location).trim(),
        price: Number(req.body.price),
        bedrooms: Number(req.body.bedrooms),
        bathrooms: Number(req.body.bathrooms),
        type: String(req.body.type).trim(),
        image: imageUrl,
        owner: user.email
      });

      const savedProperty = await property.save();

      res.status(201).json(savedProperty);
    } catch (error) {
      await removeNewUpload(req.file);

      console.error("Add property error:", error);

      res.status(400).json({
        message: error.message || "Unable to add property."
      });
    }
  }
);

// UPDATE PROPERTY
app.put(
  "/api/properties/:id",
  protect,
  authorize("owner"),
  upload.single("image"),
  async (req, res) => {
    try {
      if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
        await removeNewUpload(req.file);

        return res.status(400).json({
          message: "Invalid property ID."
        });
      }

      const user = await User.findById(req.user.userId);

      if (!user) {
        await removeNewUpload(req.file);

        return res.status(401).json({
          message: "User not found."
        });
      }

      const existingProperty = await Property.findOne({
        _id: req.params.id,
        owner: user.email
      });

      if (!existingProperty) {
        await removeNewUpload(req.file);

        return res.status(404).json({
          message: "Property not found or you do not own it."
        });
      }

      const allowedFields = [
        "name",
        "location",
        "price",
        "bedrooms",
        "bathrooms",
        "type"
      ];

      const updates = {};

      allowedFields.forEach((field) => {
        if (req.body[field] !== undefined) {
          updates[field] = req.body[field];
        }
      });

      // VALIDATE THE COMPLETE PROPERTY AFTER APPLYING CHANGES
      const propertyToValidate = {
        name: updates.name ?? existingProperty.name,
        location: updates.location ?? existingProperty.location,
        price: updates.price ?? existingProperty.price,
        bedrooms: updates.bedrooms ?? existingProperty.bedrooms,
        bathrooms: updates.bathrooms ?? existingProperty.bathrooms,
        type: updates.type ?? existingProperty.type
      };

      const validationError =
        validatePropertyDetails(propertyToValidate);

      if (validationError) {
        await removeNewUpload(req.file);

        return res.status(400).json({
          message: validationError
        });
      }

      // CONVERT AND CLEAN VALUES BEFORE SAVING
      updates.name = String(propertyToValidate.name).trim();
      updates.location = String(propertyToValidate.location).trim();
      updates.price = Number(propertyToValidate.price);
      updates.bedrooms = Number(propertyToValidate.bedrooms);
      updates.bathrooms = Number(propertyToValidate.bathrooms);
      updates.type = String(propertyToValidate.type).trim();

      if (req.file) {
        updates.image =
          `${req.protocol}://${req.get("host")}/uploads/property-images/${req.file.filename}`;
      }

      const updatedProperty = await Property.findOneAndUpdate(
        {
          _id: req.params.id,
          owner: user.email
        },
        updates,
        {
          new: true,
          runValidators: true
        }
      );

      if (!updatedProperty) {
        await removeNewUpload(req.file);

        return res.status(404).json({
          message: "Property not found or you do not own it."
        });
      }

      if (req.file && existingProperty.image !== updatedProperty.image) {
        await deleteUploadedImage(existingProperty.image);
      }

      res.json(updatedProperty);
    } catch (error) {
      await removeNewUpload(req.file);

      console.error("Update property error:", error);

      res.status(400).json({
        message: error.message || "Unable to update property."
      });
    }
  }
);

// UPDATE PROPERTY AVAILABILITY
app.patch(
  "/api/properties/:id/availability",
  protect,
  authorize("owner"),
  async (req, res) => {
    try {
      if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
        return res.status(400).json({
          message: "Invalid property ID."
        });
      }

      const { availabilityStatus } = req.body;

      if (!["available", "rented"].includes(availabilityStatus)) {
        return res.status(400).json({
          message: "Invalid availability status."
        });
      }

      const user = await User.findById(req.user.userId);

      if (!user) {
        return res.status(401).json({
          message: "User not found."
        });
      }

      const property = await Property.findOne({
        _id: req.params.id,
        owner: user.email
      });

      if (!property) {
        return res.status(404).json({
          message: "Property not found or you do not own it."
        });
      }

      property.availabilityStatus = availabilityStatus;

      await property.save();

      res.json({
        message: "Availability updated successfully.",
        property
      });
    } catch (error) {
      console.error("Availability update error:", error);

      res.status(500).json({
        message: "Failed to update availability."
      });
    }
  }
);

// DELETE PROPERTY
app.delete(
  "/api/properties/:id",
  protect,
  authorize("owner"),
  async (req, res) => {
    try {
      if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
        return res.status(400).json({
          message: "Invalid property ID."
        });
      }

      const user = await User.findById(req.user.userId);

      if (!user) {
        return res.status(401).json({
          message: "User not found."
        });
      }

      const property = await Property.findOneAndDelete({
        _id: req.params.id,
        owner: user.email
      });

      if (!property) {
        return res.status(404).json({
          message: "Property not found or you do not own it."
        });
      }

      // REMOVE RELATED RECORDS FOR THE DELETED PROPERTY
      const cleanupResults = await Promise.allSettled([
        Favorite.deleteMany({ property: property._id }),
        RentalRequest.deleteMany({ property: property._id }),
        deleteUploadedImage(property.image)
      ]);

      cleanupResults.forEach((result) => {
        if (result.status === "rejected") {
          console.error("Property cleanup error:", result.reason);
        }
      });

      res.json({
        message: "Property deleted successfully."
      });
    } catch (error) {
      console.error("Delete property error:", error);

      res.status(500).json({
        message: "Unable to delete property."
      });
    }
  }
);

// HANDLE ERRORS
app.use((error, req, res, next) => {
  if (error instanceof multer.MulterError) {
    if (error.code === "LIMIT_FILE_SIZE") {
      return res.status(400).json({
        message: "Image must be smaller than 5 MB."
      });
    }

    return res.status(400).json({
      message: error.message
    });
  }

  if (error) {
    return res.status(400).json({
      message: error.message || "Something went wrong."
    });
  }

  next();
});

// CONNECT DATABASE AND START SERVER
if (!process.env.MONGO_URI) {
  console.error("MONGO_URI is missing from backend/.env");
  process.exit(1);
}

if (!process.env.JWT_SECRET) {
  console.error("JWT_SECRET is missing from backend/.env");
  process.exit(1);
}

mongoose
  .connect(process.env.MONGO_URI)
  .then(() => {
    console.log("MongoDB connected successfully!");

    app.listen(PORT, () => {
      console.log(`RentNest server running on port ${PORT}`);
    });
  })
  .catch((error) => {
    console.error("MongoDB connection failed:", error.message);
    process.exit(1);
  });
