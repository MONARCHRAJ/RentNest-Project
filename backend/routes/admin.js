const express = require("express");
const mongoose = require("mongoose");
const path = require("path");
const fs = require("fs");

const User = require("../models/User");
const Property = require("../models/Property");
const Favorite = require("../models/Favorite");
const RentalRequest = require("../models/RentalRequest");

const { protect, authorize } = require("../middleware/auth");

const router = express.Router();

// DELETE AN UPLOADED PROPERTY IMAGE SAFELY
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

    const uploadDirectory = path.join(
      __dirname,
      "..",
      "uploads",
      "property-images"
    );

    const filePath = path.resolve(uploadDirectory, filename);

    if (path.dirname(filePath) !== path.resolve(uploadDirectory)) {
      return;
    }

    await fs.promises.unlink(filePath);
  } catch (error) {
    if (error.code !== "ENOENT") {
      console.error("Admin image cleanup error:", error.message);
    }
  }
}

// ADMIN DASHBOARD
router.get(
  "/dashboard",
  protect,
  authorize("admin"),
  async (req, res) => {
    try {
      const [users, properties] = await Promise.all([
        User.find()
          .select("-password")
          .sort({ createdAt: -1 }),

        Property.find().sort({ createdAt: -1 })
      ]);

      return res.status(200).json({
        users,
        properties
      });
    } catch (error) {
      console.error("Admin dashboard error:", error);

      return res.status(500).json({
        message: "Failed to load admin dashboard."
      });
    }
  }
);

// ADMIN: DELETE PROPERTY AND RELATED RECORDS
router.delete(
  "/properties/:id",
  protect,
  authorize("admin"),
  async (req, res) => {
    try {
      const { id } = req.params;

      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.status(400).json({
          message: "Invalid property ID."
        });
      }

      const property = await Property.findById(id);

      if (!property) {
        return res.status(404).json({
          message: "Property not found."
        });
      }

      await Property.deleteOne({ _id: id });

      // Clean up related records and the uploaded image.
      const cleanupResults = await Promise.allSettled([
        Favorite.deleteMany({ property: id }),
        RentalRequest.deleteMany({ property: id }),
        deleteUploadedImage(property.image)
      ]);

      cleanupResults.forEach((result) => {
        if (result.status === "rejected") {
          console.error(
            "Admin property cleanup error:",
            result.reason
          );
        }
      });

      const favoriteResult = cleanupResults[0];
      const requestResult = cleanupResults[1];

      return res.status(200).json({
        message: "Property and related records deleted successfully.",
        deletedFavorites:
          favoriteResult.status === "fulfilled"
            ? favoriteResult.value.deletedCount
            : 0,
        deletedRentalRequests:
          requestResult.status === "fulfilled"
            ? requestResult.value.deletedCount
            : 0
      });
    } catch (error) {
      console.error("Admin property deletion error:", error);

      return res.status(500).json({
        message: "Failed to delete property."
      });
    }
  }
);

// ADMIN: CHANGE USER ROLE
router.patch(
  "/users/:id/role",
  protect,
  authorize("admin"),
  async (req, res) => {
    try {
      const { id } = req.params;
      const { role } = req.body;

      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.status(400).json({
          message: "Invalid user ID."
        });
      }

      if (!["tenant", "owner"].includes(role)) {
        return res.status(400).json({
          message: "Role must be tenant or owner."
        });
      }

      if (id === String(req.user.id)) {
        return res.status(403).json({
          message: "You cannot change your own admin role."
        });
      }

      const user = await User.findById(id);

      if (!user) {
        return res.status(404).json({
          message: "User not found."
        });
      }

      if (user.role === "admin") {
        return res.status(403).json({
          message: "Admin accounts cannot be changed here."
        });
      }

      user.role = role;
      await user.save();

      return res.status(200).json({
        message: `User role changed to ${role}.`,
        user: {
          id: user._id,
          name: user.name,
          email: user.email,
          role: user.role
        }
      });
    } catch (error) {
      console.error("Admin role update error:", error);

      return res.status(500).json({
        message: "Failed to update user role."
      });
    }
  }
);

module.exports = router;