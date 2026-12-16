
const express = require("express");
const mongoose = require("mongoose");

const Favorite = require("../models/Favorite");
const Property = require("../models/Property");

const { protect, authorize } = require("../middleware/auth");

const router = express.Router();

// GET TENANT FAVORITES
router.get(
  "/",
  protect,
  authorize("tenant"),
  async (req, res) => {
    try {
      const favorites = await Favorite.find({
        user: req.user.userId
      })
        .populate("property")
        .sort({ createdAt: -1 });

      return res.json(favorites);
    } catch (error) {
      console.error("Fetch favorites error:", error);

      return res.status(500).json({
        message: "Could not fetch favorites."
      });
    }
  }
);

// ADD PROPERTY TO FAVORITES
router.post(
  "/:propertyId",
  protect,
  authorize("tenant"),
  async (req, res) => {
    try {
      const { propertyId } = req.params;

      if (!mongoose.Types.ObjectId.isValid(propertyId)) {
        return res.status(400).json({
          message: "Invalid property ID."
        });
      }

      const property = await Property.findById(propertyId);

      if (!property) {
        return res.status(404).json({
          message: "Property not found."
        });
      }

      const favorite = await Favorite.findOneAndUpdate(
        {
          user: req.user.userId,
          property: propertyId
        },
        {
          $setOnInsert: {
            user: req.user.userId,
            property: propertyId
          }
        },
        {
          upsert: true,
          new: true,
          setDefaultsOnInsert: true
        }
      ).populate("property");

      return res.status(200).json({
        message: "Property added to favorites.",
        favorite
      });
    } catch (error) {
      console.error("Add favorite error:", error);

      return res.status(500).json({
        message: "Could not add favorite."
      });
    }
  }
);

// REMOVE PROPERTY FROM FAVORITES
router.delete(
  "/:propertyId",
  protect,
  authorize("tenant"),
  async (req, res) => {
    try {
      const { propertyId } = req.params;

      if (!mongoose.Types.ObjectId.isValid(propertyId)) {
        return res.status(400).json({
          message: "Invalid property ID."
        });
      }

      await Favorite.findOneAndDelete({
        user: req.user.userId,
        property: propertyId
      });

      return res.json({
        message: "Property removed from favorites."
      });
    } catch (error) {
      console.error("Remove favorite error:", error);

      return res.status(500).json({
        message: "Could not remove favorite."
      });
    }
  }
);

module.exports = router;
