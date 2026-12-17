
import { useState, useEffect } from "react";
import "./App.css";

// BACKEND API CONFIGURATION
const BASE_URL = (
  import.meta.env.VITE_API_URL || "http://localhost:5000"
).replace(/\/+$/, "");

const API_URL = `${BASE_URL}/api/properties`;

const initialProperties = [
  {
    id: 1,
    name: "Modern Luxury Apartment",
    location: "Madhapur, Hyderabad",
    price: 25000,
    beds: 3,
    baths: 2,
    type: "Apartment",
    image:
      "https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?w=900",
    owner: "Demo Owner",
    availabilityStatus: "available"
  },
  {
    id: 2,
    name: "Peaceful Family Villa",
    location: "Gachibowli, Hyderabad",
    price: 40000,
    beds: 4,
    baths: 3,
    type: "Villa",
    image:
      "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?w=900",
    owner: "Demo Owner",
    availabilityStatus: "available"
  },
  {
    id: 3,
    name: "Affordable City Home",
    location: "Kukatpally, Hyderabad",
    price: 15000,
    beds: 2,
    baths: 1,
    type: "Apartment",
    image:
      "https://images.unsplash.com/photo-1600566753086-00f18fb6b3ea?w=900",
    owner: "Demo Owner",
    availabilityStatus: "available"
  }
];

function readStorage(key, fallback) {
  try {
    const value = localStorage.getItem(key);
    return value ? JSON.parse(value) : fallback;
  } catch {
    return fallback;
  }
}

function readSessionStorage(key, fallback) {
  try {
    const value = sessionStorage.getItem(key);
    return value ? JSON.parse(value) : fallback;
  } catch {
    return fallback;
  }
}

const FALLBACK_PROPERTY_IMAGE = "/property-placeholder.svg";

function formatProperty(property) {
  let image = property.image || "";

  // Support relative upload paths and older localhost URLs.
  if (image.startsWith("/uploads/")) {
    image = `${BASE_URL}${image}`;
  } else if (image.startsWith("uploads/")) {
    image = `${BASE_URL}/${image}`;
  } else if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/uploads\//i.test(image)) {
    try {
      const parsedImage = new URL(image);
      image = `${BASE_URL}${parsedImage.pathname}${parsedImage.search}`;
    } catch {
      image = FALLBACK_PROPERTY_IMAGE;
    }
  }

  return {
    ...property,
    id: property._id || property.id,
    beds: property.bedrooms ?? property.beds ?? 1,
    baths: property.bathrooms ?? property.baths ?? 1,
    image
  };
}

// PROPERTY VALIDATION
function validateProperty(property) {
  const name = String(property.name || "").trim();
  const location = String(property.location || "").trim();
  const price = Number(property.price);
  const beds = Number(property.beds);
  const baths = Number(property.baths);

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
    !Number.isInteger(beds) ||
    beds < 1 ||
    beds > 20
  ) {
    return "Bedrooms must be a whole number between 1 and 20.";
  }

  if (
    !Number.isInteger(baths) ||
    baths < 1 ||
    baths > 20
  ) {
    return "Bathrooms must be a whole number between 1 and 20.";
  }

  const validTypes = [
    "Apartment",
    "Villa",
    "Independent House"
  ];

  if (!validTypes.includes(property.type)) {
    return "Please select a valid property type.";
  }

  return "";
}

function App() {
  const [properties, setProperties] = useState(() =>
    readStorage("rentnest_properties", initialProperties)
  );

  const [users, setUsers] = useState(() =>
    readStorage("rentnest_users", [])
  );

  const [currentUser, setCurrentUser] = useState(() =>
    readSessionStorage("rentnest_currentUser", null)
  );

  const [favorites, setFavorites] = useState(() =>
    readStorage("rentnest_favorites", [])
  );

  const [rentalRequests, setRentalRequests] = useState([]);
  const [adminData, setAdminData] = useState(null);
  const [adminLoading, setAdminLoading] = useState(false);

  const [requestMessage, setRequestMessage] = useState("");
  const [requestLoading, setRequestLoading] = useState(false);

  const [search, setSearch] = useState("");
  const [type, setType] = useState("All");
  const [page, setPage] = useState("home");

  const [authMode, setAuthMode] = useState("register");
  const [showAuth, setShowAuth] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const [form, setForm] = useState({
    name: "",
    email: "",
    password: "",
    role: "tenant"
  });

  const [propertyForm, setPropertyForm] = useState({
    name: "",
    location: "",
    price: "",
    beds: "",
    baths: "",
    type: "Apartment",
    image: ""
  });

  const [editingProperty, setEditingProperty] = useState(null);
  const [selectedProperty, setSelectedProperty] = useState(null);

  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState("");

  function save(key, value) {
    localStorage.setItem(key, JSON.stringify(value));
  }

  // Keep login during this browser tab session. Refreshes preserve sessionStorage,
  // while closing the tab/window session clears it.
  useEffect(() => {
    let cancelled = false;

    async function restoreSession() {
      const token = sessionStorage.getItem("rentnest_token");

      if (!token) {
        sessionStorage.removeItem("rentnest_currentUser");
        if (!cancelled) setCurrentUser(null);
        return;
      }

      try {
        const response = await fetch(`${BASE_URL}/api/auth/me`, {
          headers: {
            Authorization: `Bearer ${token}`
          }
        });

        const data = await response.json();

        if (response.status === 401 || response.status === 403) {
          // Clear only a token that the backend has explicitly rejected.
          sessionStorage.removeItem("rentnest_token");
          sessionStorage.removeItem("rentnest_currentUser");
          localStorage.removeItem("rentnest_favorites");

          if (!cancelled) {
            setCurrentUser(null);
            setFavorites([]);
          }
          return;
        }

        if (!response.ok || !data.user) {
          throw new Error(data.message || "Could not verify the saved session.");
        }

        if (!cancelled) {
          setCurrentUser(data.user);
          sessionStorage.setItem("rentnest_currentUser", JSON.stringify(data.user));
        }
      } catch (sessionError) {
        // Keep the current tab session during a temporary server/network outage.
        // The backend still verifies the JWT for every protected operation.
        console.warn("Could not verify saved session right now:", sessionError.message);
      }
    }

    restoreSession();

    return () => {
      cancelled = true;
    };
  }, []);

  // LOAD PROPERTIES
  useEffect(() => {
    async function loadProperties() {
      try {
        const response = await fetch(API_URL);

        if (!response.ok) {
          throw new Error("Could not load properties.");
        }

        const data = await response.json();
        const formatted = data.map(formatProperty);

        setProperties(formatted);
        save("rentnest_properties", formatted);
      } catch (err) {
        console.error("Property loading error:", err);
      } finally {
        setLoading(false);
      }
    }

    loadProperties();
  }, []);

  // LOAD TENANT FAVORITES
  useEffect(() => {
    async function loadFavorites() {
      if (!currentUser || currentUser.role !== "tenant") {
        setFavorites([]);
        return;
      }

      try {
        const token = sessionStorage.getItem("rentnest_token");

        const response = await fetch(
          `${BASE_URL}/api/favorites`,
          {
            headers: {
              Authorization: `Bearer ${token}`
            }
          }
        );

        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.message || "Could not load favorites.");
        }

        const favoriteIds = data
          .filter((item) => item.property)
          .map((item) => item.property._id);

        setFavorites(favoriteIds);
        save("rentnest_favorites", favoriteIds);
      } catch (err) {
        console.error("Loading favorites error:", err);
      }
    }

    loadFavorites();
  }, [currentUser]);

  const filtered = properties.filter((property) => {
    const matchesSearch =
      (property.location || "")
        .toLowerCase()
        .includes(search.toLowerCase()) ||
      (property.name || "")
        .toLowerCase()
        .includes(search.toLowerCase());

    const matchesType =
      type === "All" || property.type === type;

    return matchesSearch && matchesType;
  });

  // LOAD RENTAL REQUESTS
  async function loadRentalRequests() {
    if (!currentUser || currentUser.role === "admin") {
      setRentalRequests([]);
      return;
    }

    const token = sessionStorage.getItem("rentnest_token");

    if (!token) {
      setRentalRequests([]);
      return;
    }

    const endpoint =
      currentUser.role === "owner"
        ? `${BASE_URL}/api/rental-requests/owner-requests`
        : `${BASE_URL}/api/rental-requests/my-requests`;

    try {
      const response = await fetch(endpoint, {
        headers: {
          Authorization: `Bearer ${token}`
        }
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.message || "Could not load rental requests."
        );
      }

      setRentalRequests(data);
    } catch (err) {
      console.error("Rental requests error:", err);
    }
  }

  function getRentalRequestForProperty(propertyId) {
    return rentalRequests.find((request) => {
      const requestedPropertyId =
        request.property?._id || request.property;

      return String(requestedPropertyId) === String(propertyId);
    });
  }

  // TENANT: SEND RENTAL REQUEST
  async function sendRentalRequest(propertyId) {
    if (!currentUser || currentUser.role !== "tenant") {
      alert("Please log in with a tenant account.");
      return;
    }

    const token = sessionStorage.getItem("rentnest_token");

    if (!token) {
      alert("Please log in first.");
      return;
    }

    setRequestLoading(true);

    try {
      const response = await fetch(
        `${BASE_URL}/api/rental-requests/${propertyId}`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`
          },
          body: JSON.stringify({
            message: requestMessage
          })
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Request failed.");
      }

      alert("Rental request sent successfully!");
      setRequestMessage("");
      await loadRentalRequests();
    } catch (err) {
      alert(err.message);
    } finally {
      setRequestLoading(false);
    }
  }

  // OWNER: ACCEPT OR REJECT REQUEST
  async function updateRentalRequest(requestId, status) {
    const token = sessionStorage.getItem("rentnest_token");

    if (!token) {
      alert("Please log in first.");
      return;
    }

    try {
      const response = await fetch(
        `${BASE_URL}/api/rental-requests/${requestId}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`
          },
          body: JSON.stringify({ status })
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.message || "Could not update request."
        );
      }

      await loadRentalRequests();

      if (status === "accepted") {
        const propertyResponse = await fetch(API_URL);

        if (!propertyResponse.ok) {
          throw new Error("Could not refresh properties.");
        }

        const propertyData = await propertyResponse.json();
        const formattedProperties = propertyData.map(formatProperty);

        setProperties(formattedProperties);
        save("rentnest_properties", formattedProperties);
      }

      alert(data.message || `Rental request ${status} successfully!`);
    } catch (err) {
      console.error("Rental request update error:", err);
      alert(err.message);
    }
  }

  // LOAD REQUESTS WHEN USER CHANGES
  useEffect(() => {
    loadRentalRequests();
  }, [currentUser]);

  // LOAD ADMIN DASHBOARD
  async function loadAdminDashboard() {
    const token = sessionStorage.getItem("rentnest_token");

    if (!token || currentUser?.role !== "admin") {
      return;
    }

    setAdminLoading(true);

    try {
      const response = await fetch(
        `${BASE_URL}/api/admin/dashboard`,
        {
          headers: {
            Authorization: `Bearer ${token}`
          }
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.message || "Could not load admin dashboard."
        );
      }

      setAdminData(data);
    } catch (err) {
      console.error("Admin dashboard error:", err);
      alert(err.message);
    } finally {
      setAdminLoading(false);
    }
  }

  // LOAD ADMIN DATA WHEN ADMIN LOGS IN
  useEffect(() => {
    if (currentUser?.role === "admin") {
      loadAdminDashboard();
    } else {
      setAdminData(null);
    }
  }, [currentUser]);

  // ADMIN PROPERTY DELETION
  async function adminDeleteProperty(propertyId) {
    if (
      !window.confirm(
        "Are you sure you want to remove this property?"
      )
    ) {
      return;
    }

    try {
      const token = sessionStorage.getItem("rentnest_token");

      const response = await fetch(
        `${BASE_URL}/api/admin/properties/${propertyId}`,
        {
          method: "DELETE",
          headers: {
            Authorization: `Bearer ${token}`
          }
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.message || "Could not remove property."
        );
      }

      setProperties((previous) =>
        previous.filter((property) => property.id !== propertyId)
      );

      await loadAdminDashboard();
      alert("Property removed successfully!");
    } catch (err) {
      alert(err.message);
    }
  }

  // ADMIN: CHANGE USER ROLE
  async function adminUpdateUserRole(userId, newRole) {
    const roleName =
      newRole === "owner" ? "Property Owner" : "Tenant";

    if (
      !window.confirm(
        `Are you sure you want to change this user's role to ${roleName}?`
      )
    ) {
      return;
    }

    try {
      const token = sessionStorage.getItem("rentnest_token");

      const response = await fetch(
        `${BASE_URL}/api/admin/users/${userId}/role`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`
          },
          body: JSON.stringify({
            role: newRole
          })
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.message || "Could not update user role."
        );
      }

      alert(data.message || "User role updated successfully!");
      await loadAdminDashboard();
    } catch (err) {
      alert(err.message);
      console.error("User role update error:", err);
    }
  }

  const myProperties = properties.filter(
    (property) => property.owner === currentUser?.email
  );

  function updateForm(e) {
    setForm({
      ...form,
      [e.target.name]: e.target.value
    });
  }

  function updatePropertyForm(e) {
    setPropertyForm({
      ...propertyForm,
      [e.target.name]: e.target.value
    });
  }

  // IMAGE SELECTION
  function handleImageChange(e) {
    const file = e.target.files[0];

    if (!file) return;

    const allowedTypes = [
      "image/jpeg",
      "image/png",
      "image/webp"
    ];
    const extension = file.name.split(".").pop()?.toLowerCase();
    const isJfif = extension === "jfif" && file.type === "image/jpeg";

    if (!allowedTypes.includes(file.type) && !isJfif) {
      alert("Only JPG, JPEG, JFIF, PNG and WEBP images are allowed.");
      e.target.value = "";
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      alert("Image size must not exceed 5 MB.");
      e.target.value = "";
      return;
    }

    setImageFile(file);

    if (imagePreview.startsWith("blob:")) {
      URL.revokeObjectURL(imagePreview);
    }

    setImagePreview(URL.createObjectURL(file));
  }

  // REGISTER AND LOGIN
  async function handleAuth(e) {
    e.preventDefault();
    setError("");

    try {
      const endpoint =
        authMode === "register"
          ? `${BASE_URL}/api/auth/register`
          : `${BASE_URL}/api/auth/login`;

      const requestBody =
        authMode === "register"
          ? form
          : {
              email: form.email,
              password: form.password
            };

      const response = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify(requestBody)
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.message || "Authentication failed."
        );
      }

      sessionStorage.setItem("rentnest_token", data.token);

      setCurrentUser(data.user);
      sessionStorage.setItem("rentnest_currentUser", JSON.stringify(data.user));

      setShowAuth(false);
      setPage("dashboard");

      setForm({
        name: "",
        email: "",
        password: "",
        role: "tenant"
      });

      alert(
        authMode === "register"
          ? "Account created successfully!"
          : "Login successful!"
      );
    } catch (err) {
      setError(err.message);
    }
  }

  // LOGOUT
  function logout() {
    setCurrentUser(null);
    setAdminData(null);
    setRentalRequests([]);
    setFavorites([]);

    sessionStorage.removeItem("rentnest_currentUser");
    sessionStorage.removeItem("rentnest_token");
    localStorage.removeItem("rentnest_favorites");

    setPage("home");
  }

  // FAVORITES
  async function toggleFavorite(id) {
    if (!currentUser) {
      setError("Please log in to save properties.");
      setAuthMode("login");
      setShowAuth(true);
      return;
    }

    if (currentUser.role !== "tenant") {
      alert("Only tenant accounts can save favorites.");
      return;
    }

    try {
      const token = sessionStorage.getItem("rentnest_token");
      const isFavorite = favorites.includes(id);

      const response = await fetch(
        `${BASE_URL}/api/favorites/${id}`,
        {
          method: isFavorite ? "DELETE" : "POST",
          headers: {
            Authorization: `Bearer ${token}`
          }
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.message || "Favorite update failed."
        );
      }

      const updated = isFavorite
        ? favorites.filter((item) => item !== id)
        : [...favorites, id];

      setFavorites(updated);
      save("rentnest_favorites", updated);
    } catch (err) {
      alert(err.message);
      console.error("Favorite error:", err);
    }
  }

  // ADD PROPERTY
  async function addProperty(e) {
    e.preventDefault();

    const validationError = validateProperty(propertyForm);

    if (validationError) {
      alert(validationError);
      return;
    }

    try {
      const token = sessionStorage.getItem("rentnest_token");
      const newProperty = new FormData();

      newProperty.append("name", propertyForm.name.trim());
      newProperty.append("location", propertyForm.location.trim());
      newProperty.append("price", Number(propertyForm.price));
      newProperty.append("bedrooms", Number(propertyForm.beds));
      newProperty.append("bathrooms", Number(propertyForm.baths));
      newProperty.append("type", propertyForm.type);

      if (imageFile) {
        newProperty.append("image", imageFile);
      }

      const response = await fetch(API_URL, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`
        },
        body: newProperty
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.message || "Failed to publish property."
        );
      }

      const savedProperty = formatProperty(data);

      setProperties((previous) => {
        const updated = [...previous, savedProperty];
        save("rentnest_properties", updated);
        return updated;
      });

      setPropertyForm({
        name: "",
        location: "",
        price: "",
        beds: "",
        baths: "",
        type: "Apartment",
        image: ""
      });

      setImageFile(null);

      if (imagePreview.startsWith("blob:")) {
        URL.revokeObjectURL(imagePreview);
      }

      setImagePreview("");
      setPage("dashboard");

      alert("Property published successfully!");
    } catch (err) {
      alert(err.message);
      console.error("Add property error:", err);
    }
  }

  // OWNER: DELETE PROPERTY
  async function deleteProperty(id) {
    const confirmDelete = window.confirm(
      "Are you sure you want to delete this property?"
    );

    if (!confirmDelete) return;

    try {
      const token = sessionStorage.getItem("rentnest_token");

      const response = await fetch(`${API_URL}/${id}`, {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${token}`
        }
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.message || "Failed to delete property."
        );
      }

      const updated = properties.filter(
        (property) => property.id !== id
      );

      setProperties(updated);
      save("rentnest_properties", updated);

      setFavorites((previous) => {
        const updatedFavorites = previous.filter(
          (item) => item !== id
        );

        save("rentnest_favorites", updatedFavorites);
        return updatedFavorites;
      });

      alert("Property deleted successfully!");
    } catch (err) {
      alert(err.message);
    }
  }

  // UPDATE PROPERTY AVAILABILITY
  async function togglePropertyAvailability(property) {
    const newStatus =
      property.availabilityStatus === "rented"
        ? "available"
        : "rented";

    try {
      const response = await fetch(
        `${API_URL}/${property.id}/availability`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${sessionStorage.getItem(
              "rentnest_token"
            )}`
          },
          body: JSON.stringify({
            availabilityStatus: newStatus
          })
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.message || "Could not update availability."
        );
      }

      const confirmedStatus =
        data.property?.availabilityStatus || newStatus;

      const updatedProperties = properties.map((item) =>
        item.id === property.id
          ? { ...item, availabilityStatus: confirmedStatus }
          : item
      );

      setProperties(updatedProperties);
      save("rentnest_properties", updatedProperties);

      setSelectedProperty((previous) =>
        previous && previous.id === property.id
          ? { ...previous, availabilityStatus: confirmedStatus }
          : previous
      );

      alert(`Property marked as ${confirmedStatus}.`);
    } catch (err) {
      alert(err.message);
    }
  }

  // EDIT PROPERTY
  async function editProperty(e) {
    e.preventDefault();

    const validationError = validateProperty(propertyForm);

    if (validationError) {
      alert(validationError);
      return;
    }

    try {
      const token = sessionStorage.getItem("rentnest_token");
      const updatedData = new FormData();

      updatedData.append("name", propertyForm.name.trim());
      updatedData.append("location", propertyForm.location.trim());
      updatedData.append("price", Number(propertyForm.price));
      updatedData.append("bedrooms", Number(propertyForm.beds));
      updatedData.append("bathrooms", Number(propertyForm.baths));
      updatedData.append("type", propertyForm.type);

      if (imageFile) {
        updatedData.append("image", imageFile);
      }

      const response = await fetch(
        `${API_URL}/${editingProperty.id}`,
        {
          method: "PUT",
          headers: {
            Authorization: `Bearer ${token}`
          },
          body: updatedData
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.message || "Failed to update property."
        );
      }

      const savedProperty = formatProperty(data);

      setProperties((previous) => {
        const updated = previous.map((property) =>
          property.id === editingProperty.id
            ? savedProperty
            : property
        );

        save("rentnest_properties", updated);
        return updated;
      });

      setEditingProperty(null);
      setImageFile(null);

      if (imagePreview.startsWith("blob:")) {
        URL.revokeObjectURL(imagePreview);
      }

      setImagePreview("");
      setPage("dashboard");

      alert("Property updated successfully!");
    } catch (err) {
      alert(err.message);
      console.error("Edit property error:", err);
    }
  }

  // PROPERTY CARDS
  function PropertyCards({ items, showDelete = false }) {
    return (
      <div className="property-grid">
        {items.map((property) => (
          <article className="property-card" key={property.id}>
            <div className="property-image">
              <img
                src={property.image || FALLBACK_PROPERTY_IMAGE}
                alt={property.name}
                loading="lazy"
                decoding="async"
                onError={(event) => {
                  event.currentTarget.onerror = null;
                  event.currentTarget.src = FALLBACK_PROPERTY_IMAGE;
                }}
              />

              <span className="property-tag">
                {property.type}
              </span>

              <button
                className="favorite-btn"
                onClick={() => toggleFavorite(property.id)}
              >
                {favorites.includes(property.id) ? "♥" : "♡"}
              </button>
            </div>

            <div className="property-info">
              <h3>{property.name}</h3>

              <p className="location">
                ⌖ {property.location}
              </p>

              <p
                className={
                  property.availabilityStatus === "rented"
                    ? "availability-status rented"
                    : "availability-status available"
                }
              >
                {property.availabilityStatus === "rented"
                  ? "Rented"
                  : "Available"}
              </p>

              <div className="property-details">
                <span>{property.beds} Bedrooms</span>
                <span>{property.baths} Bathrooms</span>
              </div>

              <div className="property-bottom">
                <p>
                  ₹{Number(property.price).toLocaleString("en-IN")}
                  <small> / month</small>
                </p>

                <button
                  className="details-btn"
                  onClick={() => {
                    setSelectedProperty(property);
                    setPage("property-details");
                  }}
                >
                  View details
                </button>
              </div>

              {currentUser?.role === "tenant" && (() => {
                const existingRequest =
                  getRentalRequestForProperty(property.id);

                if (property.availabilityStatus === "rented") {
                  return <button disabled>Currently Rented</button>;
                }

                if (existingRequest?.status === "pending") {
                  return <button disabled>Request Pending</button>;
                }

                if (existingRequest?.status === "accepted") {
                  return <button disabled>Request Accepted</button>;
                }

                if (existingRequest?.status === "rejected") {
                  return (
                    <button
                      disabled={requestLoading}
                      onClick={() => sendRentalRequest(property.id)}
                    >
                      {requestLoading
                        ? "Sending..."
                        : "Send Another Request"}
                    </button>
                  );
                }

                return (
                  <button
                    disabled={requestLoading}
                    onClick={() => sendRentalRequest(property.id)}
                  >
                    {requestLoading ? "Sending..." : "Request to Rent"}
                  </button>
                );
              })()}

              {showDelete && (
                <>
                  <button
                    className="owner-btn"
                    onClick={() => {
                      setEditingProperty(property);

                      setPropertyForm({
                        name: property.name,
                        location: property.location,
                        price: property.price,
                        beds: property.beds,
                        baths: property.baths,
                        type: property.type,
                        image: property.image || ""
                      });

                      setImageFile(null);
                      setImagePreview(property.image || "");
                      setPage("edit-property");
                    }}
                  >
                    Edit Property
                  </button>

                  <button
                    onClick={() =>
                      togglePropertyAvailability(property)
                    }
                    className="availability-button"
                  >
                    {property.availabilityStatus === "rented"
                      ? "Mark as Available"
                      : "Mark as Rented"}
                  </button>

                  <button
                    className="login-btn"
                    onClick={() => deleteProperty(property.id)}
                  >
                    Delete Property
                  </button>
                </>
              )}
            </div>
          </article>
        ))}
      </div>
    );
  }

  // ADMIN DATA
  const adminUsers = adminData?.users || [];

  const adminProperties = (
    adminData?.properties || []
  ).map(formatProperty);

  const totalUsers = adminUsers.length;

  const totalTenants = adminUsers.filter(
    (user) => user.role === "tenant"
  ).length;

  const totalOwners = adminUsers.filter(
    (user) => user.role === "owner"
  ).length;

  const totalAdmins = adminUsers.filter(
    (user) => user.role === "admin"
  ).length;

  const totalProperties = adminProperties.length;

  const availableProperties = adminProperties.filter(
    (property) => property.availabilityStatus !== "rented"
  ).length;

  const rentedProperties = adminProperties.filter(
    (property) => property.availabilityStatus === "rented"
  ).length;

  return (
    <div className="app">
      {/* NAVBAR */}
      <nav className="navbar">
        <a
          href="#home"
          className="logo"
          onClick={() => setPage("home")}
        >
          Rent<span>Nest.</span>
        </a>

        <div className="nav-links">
          <a href="#home" onClick={() => setPage("home")}>
            Home
          </a>

          <a
            href="#properties"
            onClick={() => setPage("home")}
          >
            Properties
          </a>

          <a href="#about" onClick={() => setPage("home")}>
            About
          </a>
        </div>

        <div className="nav-actions">
          {currentUser ? (
            <>
              <button
                className="login-btn"
                onClick={() => setPage("dashboard")}
              >
                Dashboard
              </button>

              <button
                className="owner-btn"
                onClick={logout}
              >
                Logout
              </button>
            </>
          ) : (
            <>
              <button
                className="login-btn"
                onClick={() => {
                  setAuthMode("login");
                  setShowAuth(true);
                  setError("");
                }}
              >
                Login
              </button>

              <button
                className="owner-btn"
                onClick={() => {
                  setAuthMode("register");
                  setShowAuth(true);
                  setError("");
                }}
              >
                Get Started
              </button>
            </>
          )}
        </div>
      </nav>

      {/* HOME PAGE */}
      {page === "home" && (
        <main>
          <section className="hero" id="home">
            <div className="hero-content">
              <span className="eyebrow">
                FIND YOUR PERFECT PLACE
              </span>

              <h1>
                Find a place
                <br />
                you'll <span>love to call home.</span>
              </h1>

              <p>
                Discover beautiful rental homes, apartments and
                villas. Your next home is just a search away.
              </p>

              <div className="search-box">
                <div className="search-field">
                  <label>LOCATION</label>

                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search Hyderabad, Madhapur..."
                  />
                </div>

                <button
                  className="search-btn"
                  onClick={() =>
                    document
                      .getElementById("properties")
                      ?.scrollIntoView({ behavior: "smooth" })
                  }
                >
                  Search Homes
                </button>
              </div>

              <div className="hero-stats">
                <div>
                  <strong>500+</strong>
                  <span>Properties</span>
                </div>

                <div>
                  <strong>1,200+</strong>
                  <span>Happy tenants</span>
                </div>

                <div>
                  <strong>100%</strong>
                  <span>Easy search</span>
                </div>
              </div>
            </div>
          </section>

          {/* PROPERTIES */}
          <section
            className="properties-section"
            id="properties"
          >
            <div className="section-heading">
              <div>
                <span className="eyebrow">
                  EXPLORE HOMES
                </span>

                <h2>Featured properties</h2>

                <p>
                  Handpicked homes for your next chapter.
                </p>
              </div>

              <select
                value={type}
                onChange={(e) => setType(e.target.value)}
                className="filter-select"
              >
                <option value="All">All properties</option>
                <option value="Apartment">Apartments</option>
                <option value="Villa">Villas</option>
                <option value="Independent House">
                  Independent Houses
                </option>
              </select>
            </div>

            {currentUser?.role === "tenant" && (
              <div className="request-message-box">
                <h3>Message to Property Owner</h3>

                <textarea
                  placeholder="Introduce yourself or write a message to the owner (optional)..."
                  value={requestMessage}
                  onChange={(e) => setRequestMessage(e.target.value)}
                  rows="3"
                />
              </div>
            )}

            {loading ? (
              <p className="empty">
                Loading properties...
              </p>
            ) : (
              <>
                <PropertyCards items={filtered} />

                {filtered.length === 0 && (
                  <p className="empty">
                    No properties found.
                  </p>
                )}
              </>
            )}
          </section>

          {/* OWNER BANNER */}
          <section className="owner-banner" id="about">
            <div>
              <span className="eyebrow">
                PROPERTY OWNERS
              </span>

              <h2>Have a property to rent?</h2>

              <p>
                Reach potential tenants and manage your listings
                with RentNest.
              </p>
            </div>

            <button
              onClick={() => {
                setAuthMode("register");
                setShowAuth(true);
                setForm({
                  ...form,
                  role: "owner"
                });
                setError("");
              }}
            >
              List Your Property →
            </button>
          </section>
        </main>
      )}

      {/* PROPERTY DETAILS PAGE */}
      {page === "property-details" && selectedProperty && (
        <main className="property-details-page">
          <button
            className="login-btn"
            onClick={() => setPage("home")}
          >
            ← Back to Properties
          </button>

          <div className="property-details-layout">
            <div className="property-details-image">
              <img
                src={selectedProperty.image || FALLBACK_PROPERTY_IMAGE}
                alt={selectedProperty.name}
                onError={(event) => {
                  event.currentTarget.onerror = null;
                  event.currentTarget.src = FALLBACK_PROPERTY_IMAGE;
                }}
              />
            </div>

            <div className="property-details-info">
              <span className="property-tag">
                {selectedProperty.type}
              </span>

              <h1>{selectedProperty.name}</h1>

              <p>⌖ {selectedProperty.location}</p>

              <h2>
                ₹
                {Number(selectedProperty.price).toLocaleString("en-IN")}{" "}
                / month
              </h2>

              <p>
                Bedrooms:{" "}
                {selectedProperty.beds ??
                  selectedProperty.bedrooms ??
                  1}
              </p>

              <p>
                Bathrooms:{" "}
                {selectedProperty.baths ??
                  selectedProperty.bathrooms ??
                  1}
              </p>

              <p>
                Owner:{" "}
                {selectedProperty.owner ||
                  "Information unavailable"}
              </p>

              {currentUser?.role === "tenant" && (() => {
                const existingRequest =
                  getRentalRequestForProperty(selectedProperty.id);

                if (selectedProperty.availabilityStatus === "rented") {
                  return <button disabled>Currently Rented</button>;
                }

                if (existingRequest?.status === "pending") {
                  return <button disabled>Request Pending</button>;
                }

                if (existingRequest?.status === "accepted") {
                  return <button disabled>Request Accepted</button>;
                }

                if (existingRequest?.status === "rejected") {
                  return (
                    <button
                      disabled={requestLoading}
                      onClick={() =>
                        sendRentalRequest(selectedProperty.id)
                      }
                    >
                      {requestLoading
                        ? "Sending..."
                        : "Send Another Request"}
                    </button>
                  );
                }

                return (
                  <button
                    disabled={requestLoading}
                    onClick={() =>
                      sendRentalRequest(selectedProperty.id)
                    }
                  >
                    {requestLoading ? "Sending..." : "Request to Rent"}
                  </button>
                );
              })()}
            </div>
          </div>
        </main>
      )}

      {/* DASHBOARD */}
      {page === "dashboard" && (
        currentUser ? (
          <main className="dashboard">
            <span className="eyebrow">
              RENTNEST ACCOUNT
            </span>

            <h1>Welcome, {currentUser.name}!</h1>

            <p>
              You are logged in as a {currentUser.role}.
            </p>

            {/* ADMIN DASHBOARD */}
            {currentUser.role === "admin" ? (
              <section className="admin-dashboard">
                <div className="dashboard-heading">
                  <div>
                    <h2>Admin Dashboard</h2>
                    <p>
                      Manage RentNest users and property listings.
                    </p>
                  </div>

                  <button
                    className="owner-btn"
                    onClick={loadAdminDashboard}
                    disabled={adminLoading}
                  >
                    {adminLoading
                      ? "Refreshing..."
                      : "Refresh Dashboard"}
                  </button>
                </div>

                {adminLoading && !adminData ? (
                  <p>Loading admin dashboard...</p>
                ) : adminData ? (
                  <>
                    {/* ADMIN STATISTICS */}
                    <div className="admin-stats-grid">
                      <div className="admin-stat-card">
                        <h3>Total Users</h3>
                        <strong>{totalUsers}</strong>
                      </div>

                      <div className="admin-stat-card">
                        <h3>Tenants</h3>
                        <strong>{totalTenants}</strong>
                      </div>

                      <div className="admin-stat-card">
                        <h3>Property Owners</h3>
                        <strong>{totalOwners}</strong>
                      </div>

                      <div className="admin-stat-card">
                        <h3>Administrators</h3>
                        <strong>{totalAdmins}</strong>
                      </div>

                      <div className="admin-stat-card">
                        <h3>Total Properties</h3>
                        <strong>{totalProperties}</strong>
                      </div>

                      <div className="admin-stat-card">
                        <h3>Available Properties</h3>
                        <strong>{availableProperties}</strong>
                      </div>

                      <div className="admin-stat-card">
                        <h3>Rented Properties</h3>
                        <strong>{rentedProperties}</strong>
                      </div>
                    </div>

                    {/* REGISTERED USERS */}
                    <section className="admin-section">
                      <h2>Registered Users</h2>

                      {adminUsers.length === 0 ? (
                        <p>No registered users found.</p>
                      ) : (
                        <div className="admin-table-wrapper">
                          <table className="admin-table">
                            <thead>
                              <tr>
                                <th>Name</th>
                                <th>Email</th>
                                <th>Role</th>
                                <th>Joined</th>
                                <th>Manage Role</th>
                              </tr>
                            </thead>

                            <tbody>
                              {adminUsers.map((user) => (
                                <tr key={user._id || user.id}>
                                  <td>{user.name}</td>
                                  <td>{user.email}</td>

                                  <td>
                                    <span className="admin-role">
                                      {user.role}
                                    </span>
                                  </td>

                                  <td>
                                    {user.createdAt
                                      ? new Date(
                                          user.createdAt
                                        ).toLocaleDateString("en-IN")
                                      : "Unavailable"}
                                  </td>

                                  <td>
                                    {user.role === "tenant" ? (
                                      <button
                                        className="admin-promote-btn"
                                        onClick={() =>
                                          adminUpdateUserRole(
                                            user._id || user.id,
                                            "owner"
                                          )
                                        }
                                      >
                                        Promote to Owner
                                      </button>
                                    ) : user.role === "owner" ? (
                                      <button
                                        className="admin-demote-btn"
                                        onClick={() =>
                                          adminUpdateUserRole(
                                            user._id || user.id,
                                            "tenant"
                                          )
                                        }
                                      >
                                        Change to Tenant
                                      </button>
                                    ) : (
                                      <span className="admin-protected">
                                        Protected
                                      </span>
                                    )}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </section>

                    {/* ALL PROPERTY LISTINGS */}
                    <section className="admin-section">
                      <h2>All Property Listings</h2>

                      {adminProperties.length === 0 ? (
                        <p>No property listings found.</p>
                      ) : (
                        <div className="admin-table-wrapper">
                          <table className="admin-table">
                            <thead>
                              <tr>
                                <th>Property</th>
                                <th>Location</th>
                                <th>Monthly Rent</th>
                                <th>Owner</th>
                                <th>Status</th>
                                <th>Action</th>
                              </tr>
                            </thead>

                            <tbody>
                              {adminProperties.map((property) => (
                                <tr key={property.id}>
                                  <td>{property.name}</td>
                                  <td>{property.location}</td>
                                  <td>
                                    ₹
                                    {Number(
                                      property.price
                                    ).toLocaleString("en-IN")}
                                  </td>
                                  <td>
                                    {property.owner || "Unavailable"}
                                  </td>
                                  <td>
                                    {property.availabilityStatus ===
                                    "rented"
                                      ? "Rented"
                                      : "Available"}
                                  </td>
                                  <td>
                                    <button
                                      className="login-btn"
                                      onClick={() =>
                                        adminDeleteProperty(property.id)
                                      }
                                    >
                                      Remove
                                    </button>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </section>
                  </>
                ) : (
                  <div>
                    <p>
                      Admin dashboard data is not available.
                    </p>

                    <button
                      className="owner-btn"
                      onClick={loadAdminDashboard}
                    >
                      Try Again
                    </button>
                  </div>
                )}
              </section>
            ) : currentUser.role === "owner" ? (
              <>
                {/* OWNER DASHBOARD */}
                <div className="dashboard-heading">
                  <h2>My Properties</h2>

                  <button
                    className="owner-btn"
                    onClick={() => {
                      setPropertyForm({
                        name: "",
                        location: "",
                        price: "",
                        beds: "",
                        baths: "",
                        type: "Apartment",
                        image: ""
                      });
                      setImageFile(null);
                      setImagePreview("");
                      setEditingProperty(null);
                      setPage("add-property");
                    }}
                  >
                    + Add Property
                  </button>
                </div>

                <PropertyCards
                  items={myProperties}
                  showDelete={true}
                />

                {myProperties.length === 0 && (
                  <p>
                    You haven't listed any properties yet.
                  </p>
                )}

                <div className="rental-requests-section">
                  <h2>Incoming Rental Requests</h2>

                  {rentalRequests.length === 0 ? (
                    <p>
                      No rental requests received yet.
                    </p>
                  ) : (
                    rentalRequests.map((request) => (
                      <div
                        className="request-card"
                        key={request._id}
                      >
                        <h3>
                          {request.property?.name || "Property"}
                        </h3>

                        <p>
                          Tenant:{" "}
                          {request.tenant?.name || "Unknown"}
                        </p>

                        <p>
                          Email:{" "}
                          {request.tenant?.email || "Unavailable"}
                        </p>

                        <p>
                          Message:{" "}
                          {request.message || "No message provided"}
                        </p>

                        <p>
                          Status:{" "}
                          <strong>{request.status}</strong>
                        </p>

                        {request.status === "pending" && (
                          <>
                            <button
                              className="owner-btn"
                              onClick={() =>
                                updateRentalRequest(
                                  request._id,
                                  "accepted"
                                )
                              }
                            >
                              Accept
                            </button>

                            <button
                              className="login-btn"
                              onClick={() =>
                                updateRentalRequest(
                                  request._id,
                                  "rejected"
                                )
                              }
                            >
                              Reject
                            </button>
                          </>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </>
            ) : (
              <>
                {/* TENANT DASHBOARD */}
                <h2>My Favorite Properties</h2>

                <PropertyCards
                  items={properties.filter((property) =>
                    favorites.includes(property.id)
                  )}
                />

                {favorites.length === 0 && (
                  <p>
                    No favorites yet. Explore homes and tap ♡ to
                    save them.
                  </p>
                )}

                <div className="rental-requests-section">
                  <h2>My Rental Requests</h2>

                  {rentalRequests.length === 0 ? (
                    <p>
                      You haven't sent any rental requests yet.
                    </p>
                  ) : (
                    rentalRequests.map((request) => (
                      <div
                        className="request-card"
                        key={request._id}
                      >
                        <h3>
                          {request.property?.name || "Property"}
                        </h3>

                        <p>
                          Location:{" "}
                          {request.property?.location || "Unavailable"}
                        </p>

                        <p>
                          Monthly Rent: ₹
                          {request.property?.price
                            ? Number(
                                request.property.price
                              ).toLocaleString("en-IN")
                            : "Unavailable"}
                        </p>

                        <p>
                          Your Message:{" "}
                          {request.message || "No message provided"}
                        </p>

                        <p>
                          Status:{" "}
                          <strong>
                            {(request.status || "pending").toUpperCase()}
                          </strong>
                        </p>
                      </div>
                    ))
                  )}
                </div>

                <button
                  className="owner-btn"
                  onClick={() => setPage("home")}
                >
                  Explore Properties
                </button>
              </>
            )}
          </main>
        ) : (
          <main className="dashboard">
            <h1>Login Required</h1>

            <p>
              Please log in to access your RentNest dashboard.
            </p>

            <button
              className="owner-btn"
              onClick={() => {
                setAuthMode("login");
                setShowAuth(true);
              }}
            >
              Login
            </button>
          </main>
        )
      )}

      {/* ADD PROPERTY PAGE */}
      {page === "add-property" &&
        currentUser?.role === "owner" && (
          <main className="dashboard">
            <h1>List Your Property</h1>

            <p>
              Enter the details of your rental property.
            </p>

            <form
              className="property-form"
              onSubmit={addProperty}
            >
              <label>Property Name</label>
              <input
                name="name"
                type="text"
                minLength={5}
                maxLength={100}
                value={propertyForm.name}
                onChange={updatePropertyForm}
                placeholder="e.g. Modern Family Apartment"
                required
              />

              <label>Location</label>
              <input
                name="location"
                type="text"
                minLength={3}
                maxLength={150}
                value={propertyForm.location}
                onChange={updatePropertyForm}
                placeholder="Madhapur, Hyderabad"
                required
              />

              <label>Monthly Rent (₹)</label>
              <input
                name="price"
                type="number"
                min={1000}
                max={1000000}
                step={1}
                value={propertyForm.price}
                onChange={updatePropertyForm}
                placeholder="Enter monthly rent"
                required
              />

              <label>Bedrooms</label>
              <input
                name="beds"
                type="number"
                min={1}
                max={20}
                step={1}
                value={propertyForm.beds}
                onChange={updatePropertyForm}
                required
              />

              <label>Bathrooms</label>
              <input
                name="baths"
                type="number"
                min={1}
                max={20}
                step={1}
                value={propertyForm.baths}
                onChange={updatePropertyForm}
                required
              />

              <label>Property Type</label>
              <select
                name="type"
                value={propertyForm.type}
                onChange={updatePropertyForm}
                required
              >
                <option value="Apartment">Apartment</option>
                <option value="Villa">Villa</option>
                <option value="Independent House">
                  Independent House
                </option>
              </select>

              <label>Upload Property Image (optional)</label>
              <input
                type="file"
                accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                onChange={handleImageChange}
              />

              {imagePreview && (
                <div className="image-preview">
                  <p>Image Preview</p>
                  <img
                    src={imagePreview || FALLBACK_PROPERTY_IMAGE}
                    alt="Property preview"
                    onError={(event) => {
                      event.currentTarget.onerror = null;
                      event.currentTarget.src = FALLBACK_PROPERTY_IMAGE;
                    }}
                  />
                </div>
              )}

              <button
                className="owner-btn"
                type="submit"
              >
                Publish Property
              </button>

              <button
                type="button"
                className="login-btn"
                onClick={() => setPage("dashboard")}
              >
                Cancel
              </button>
            </form>
          </main>
        )}

      {/* EDIT PROPERTY PAGE */}
      {page === "edit-property" &&
        currentUser?.role === "owner" &&
        editingProperty && (
          <main className="dashboard">
            <h1>Edit Your Property</h1>

            <p>
              Update the details of your rental property.
            </p>

            <form
              className="property-form"
              onSubmit={editProperty}
            >
              <label>Property Name</label>
              <input
                name="name"
                type="text"
                minLength={5}
                maxLength={100}
                value={propertyForm.name}
                onChange={updatePropertyForm}
                required
              />

              <label>Location</label>
              <input
                name="location"
                type="text"
                minLength={3}
                maxLength={150}
                value={propertyForm.location}
                onChange={updatePropertyForm}
                required
              />

              <label>Monthly Rent (₹)</label>
              <input
                name="price"
                type="number"
                min={1000}
                max={1000000}
                step={1}
                value={propertyForm.price}
                onChange={updatePropertyForm}
                required
              />

              <label>Bedrooms</label>
              <input
                name="beds"
                type="number"
                min={1}
                max={20}
                step={1}
                value={propertyForm.beds}
                onChange={updatePropertyForm}
                required
              />

              <label>Bathrooms</label>
              <input
                name="baths"
                type="number"
                min={1}
                max={20}
                step={1}
                value={propertyForm.baths}
                onChange={updatePropertyForm}
                required
              />

              <label>Property Type</label>
              <select
                name="type"
                value={propertyForm.type}
                onChange={updatePropertyForm}
                required
              >
                <option value="Apartment">Apartment</option>
                <option value="Villa">Villa</option>
                <option value="Independent House">
                  Independent House
                </option>
              </select>

              <label>Change Property Image (optional)</label>
              <input
                type="file"
                accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                onChange={handleImageChange}
              />

              {imagePreview && (
                <div className="image-preview">
                  <p>Current / Selected Image</p>
                  <img
                    src={imagePreview || FALLBACK_PROPERTY_IMAGE}
                    alt="Property preview"
                    onError={(event) => {
                      event.currentTarget.onerror = null;
                      event.currentTarget.src = FALLBACK_PROPERTY_IMAGE;
                    }}
                  />
                </div>
              )}

              <button
                className="owner-btn"
                type="submit"
              >
                Save Changes
              </button>

              <button
                type="button"
                className="login-btn"
                onClick={() => {
                  setEditingProperty(null);
                  setImageFile(null);

                  if (imagePreview.startsWith("blob:")) {
                    URL.revokeObjectURL(imagePreview);
                  }

                  setImagePreview("");
                  setPage("dashboard");
                }}
              >
                Cancel
              </button>
            </form>
          </main>
        )}

      {/* FOOTER */}
      <footer>
        <a
          href="#home"
          className="logo"
          onClick={() => setPage("home")}
        >
          Rent<span>Nest.</span>
        </a>

        <p>
          Making your house-hunting journey simpler.
        </p>

        <p>
          © 2026 RentNest. All rights reserved.
        </p>
      </footer>

      {/* LOGIN / REGISTER MODAL */}
      {showAuth && (
        <div className="auth-overlay">
          <div className="auth-modal">
            <button
              type="button"
              className="auth-close"
              onClick={() => {
                setShowAuth(false);
                setError("");
              }}
            >
              ×
            </button>

            <h2>
              {authMode === "register"
                ? "Create Account"
                : "Welcome Back"}
            </h2>

            <p>
              {authMode === "register"
                ? "Join RentNest and find your perfect home."
                : "Login to continue to RentNest."}
            </p>

            <form onSubmit={handleAuth}>
              {authMode === "register" && (
                <>
                  <label>Full Name</label>

                  <input
                    type="text"
                    placeholder="Enter your full name"
                    value={form.name}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        name: e.target.value
                      })
                    }
                    required
                  />

                  <label>Register As</label>

                  <select
                    value={form.role}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        role: e.target.value
                      })
                    }
                  >
                    <option value="tenant">Tenant</option>
                    <option value="owner">
                      Property Owner
                    </option>
                  </select>
                </>
              )}

              <label>Email Address</label>

              <input
                type="email"
                placeholder="Enter your email"
                value={form.email}
                onChange={(e) =>
                  setForm({
                    ...form,
                    email: e.target.value
                  })
                }
                required
              />

              <label>Password</label>

              <input
                type="password"
                placeholder="Enter your password"
                value={form.password}
                onChange={(e) =>
                  setForm({
                    ...form,
                    password: e.target.value
                  })
                }
                required
              />

              {error && (
                <p className="auth-error">{error}</p>
              )}

              <button
                className="owner-btn auth-submit"
                type="submit"
              >
                {authMode === "register"
                  ? "Create Account"
                  : "Login"}
              </button>

              <button
                type="button"
                className="login-btn"
                style={{
                  width: "100%",
                  marginTop: "10px"
                }}
                onClick={() => {
                  setShowAuth(false);
                  setError("");

                  setForm({
                    name: "",
                    email: "",
                    password: "",
                    role: "tenant"
                  });
                }}
              >
                Cancel
              </button>
            </form>

            <p className="auth-switch">
              {authMode === "register"
                ? "Already have an account?"
                : "Don't have an account?"}

              <span
                onClick={() => {
                  setAuthMode(
                    authMode === "register"
                      ? "login"
                      : "register"
                  );
                  setError("");
                }}
              >
                {authMode === "register"
                  ? " Login"
                  : " Create Account"}
              </span>
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
