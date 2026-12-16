
const express = require("express");
const mongoose = require("mongoose");

const RentalRequest = require("../models/RentalRequest");
const Property = require("../models/Property");
const { protect, authorize } = require("../middleware/auth");

const router = express.Router();

// Get the authenticated user's ID consistently.
function getUserId(req) {
  return req.user?.userId || req.user?.id || req.user?._id;
}

// TENANT: SEND RENTAL REQUEST
router.post(
  "/:propertyId",
  protect,
  authorize("tenant"),
  async (req, res) => {
    try {
      const tenantId = getUserId(req);
      const { propertyId } = req.params;

      if (!tenantId) {
        return res.status(401).json({
          message: "User authentication information is missing."
        });
      }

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

      if (property.owner === req.user.email) {
        return res.status(403).json({
          message: "You cannot request your own property."
        });
      }

      if (property.availabilityStatus !== "available") {
        return res.status(409).json({
          message: "This property is not available."
        });
      }

      const existingRequest = await RentalRequest.findOne({
        property: propertyId,
        tenant: tenantId,
        status: { $in: ["pending", "accepted"] }
      });

      if (existingRequest) {
        return res.status(409).json({
          message: "You already have an active request."
        });
      }

      const message =
        typeof req.body.message === "string"
          ? req.body.message.trim()
          : "";

      if (message.length > 500) {
        return res.status(400).json({
          message: "Message cannot exceed 500 characters."
        });
      }

      const rentalRequest = await RentalRequest.create({
        property: propertyId,
        tenant: tenantId,
        owner: property.owner,
        message
      });

      return res.status(201).json({
        message: "Rental request sent successfully.",
        rentalRequest
      });
    } catch (error) {
      console.error("Rental request error:", error);

      return res.status(500).json({
        message: "Unable to send rental request."
      });
    }
  }
);

// TENANT: VIEW OWN REQUESTS
router.get(
  "/my-requests",
  protect,
  authorize("tenant"),
  async (req, res) => {
    try {
      const tenantId = getUserId(req);

      if (!tenantId) {
        return res.status(401).json({
          message: "User authentication information is missing."
        });
      }

      const requests = await RentalRequest.find({
        tenant: tenantId
      })
        .populate("property")
        .sort({ createdAt: -1 });

      return res.json(requests);
    } catch (error) {
      console.error("Fetch tenant requests error:", error);

      return res.status(500).json({
        message: "Unable to fetch your rental requests."
      });
    }
  }
);

// OWNER: VIEW INCOMING REQUESTS
router.get(
  "/owner-requests",
  protect,
  authorize("owner"),
  async (req, res) => {
    try {
      if (!req.user.email) {
        return res.status(401).json({
          message: "Owner email is missing from authentication."
        });
      }

      const requests = await RentalRequest.find({
        owner: req.user.email
      })
        .populate("property")
        .populate("tenant", "name email")
        .sort({ createdAt: -1 });

      return res.json(requests);
    } catch (error) {
      console.error("Fetch owner requests error:", error);

      return res.status(500).json({
        message: "Unable to fetch incoming requests."
      });
    }
  }
);

// OWNER: ACCEPT OR REJECT REQUEST
router.patch(
  "/:requestId",
  protect,
  authorize("owner"),
  async (req, res) => {
    try {
      const { requestId } = req.params;
      const { status } = req.body;
      const ownerEmail = req.user.email;

      if (!ownerEmail) {
        return res.status(401).json({
          message: "Owner email is missing from authentication."
        });
      }

      if (!mongoose.Types.ObjectId.isValid(requestId)) {
        return res.status(400).json({
          message: "Invalid request ID."
        });
      }

      if (!["accepted", "rejected"].includes(status)) {
        return res.status(400).json({
          message: "Invalid request status."
        });
      }

      // Update only a request that is still pending
      // and belongs to the logged-in owner.
      const rentalRequest = await RentalRequest.findOneAndUpdate(
        {
          _id: requestId,
          owner: ownerEmail,
          status: "pending"
        },
        {
          $set: { status }
        },
        { new: true }
      );

      if (!rentalRequest) {
        const existing = await RentalRequest.findById(requestId);

        if (!existing) {
          return res.status(404).json({
            message: "Rental request not found."
          });
        }

        if (existing.owner !== ownerEmail) {
          return res.status(403).json({
            message: "You cannot manage this request."
          });
        }

        return res.status(409).json({
          message: "This request has already been processed."
        });
      }

      // REJECT REQUEST
      if (status === "rejected") {
        return res.json({
          message: "Rental request rejected successfully.",
          rentalRequest
        });
      }

      // ACCEPT REQUEST: claim the property only if available.
      const property = await Property.findOneAndUpdate(
        {
          _id: rentalRequest.property,
          owner: ownerEmail,
          availabilityStatus: "available"
        },
        {
          $set: { availabilityStatus: "rented" }
        },
        { new: true }
      );

      // If the property could not be claimed,
      // restore this request to pending.
      if (!property) {
        await RentalRequest.updateOne(
          {
            _id: rentalRequest._id,
            owner: ownerEmail,
            status: "accepted"
          },
          {
            $set: { status: "pending" }
          }
        );

        return res.status(409).json({
          message: "This property is no longer available."
        });
      }

      // Reject all other pending requests for this property.
      await RentalRequest.updateMany(
        {
          property: rentalRequest.property,
          _id: { $ne: rentalRequest._id },
          status: "pending"
        },
        {
          $set: { status: "rejected" }
        }
      );

      return res.json({
        message: "Request accepted. Property marked as rented.",
        rentalRequest
      });
    } catch (error) {
      console.error("Update rental request error:", error);

      return res.status(500).json({
        message: "Unable to update rental request."
      });
    }
  }
);

module.exports = router;
