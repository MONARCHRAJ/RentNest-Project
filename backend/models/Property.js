const mongoose = require("mongoose");

const propertySchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true
    },
    location: {
      type: String,
      required: true
    },
    price: {
      type: Number,
      required: true
    },
    bedrooms: {
      type: Number,
      default: 1
    },
    bathrooms: {
      type: Number,
      default: 1
    },
    type: {
      type: String,
      default: "Apartment"
    },
    image: {
      type: String,
      default: ""
    },
    availabilityStatus: {
  type: String,
  enum: ["available", "rented"],
  default: "available"
},
    owner: {
      type: String,
      default: ""
    }
  },
  { timestamps: true }
);

module.exports = mongoose.model("Property", propertySchema);