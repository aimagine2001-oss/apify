const state = {
  listings: [],
  filtered: [],
  selectedCities: new Set(),
  cityCenters: new Map(),
  radiusCenter: null
};

const els = {
  sourceMeta: document.querySelector("#sourceMeta"),
  visibleCount: document.querySelector("#visibleCount"),
  avgPrice: document.querySelector("#avgPrice"),
  minPrice: document.querySelector("#minPrice"),
  maxPrice: document.querySelector("#maxPrice"),
  searchInput: document.querySelector("#searchInput"),
  minInput: document.querySelector("#minInput"),
  maxInput: document.querySelector("#maxInput"),
  conditionSelect: document.querySelector("#conditionSelect"),
  sortSelect: document.querySelector("#sortSelect"),
  hideSoldToggle: document.querySelector("#hideSoldToggle"),
  pricedOnlyToggle: document.querySelector("#pricedOnlyToggle"),
  centerCitySelect: document.querySelector("#centerCitySelect"),
  radiusSelect: document.querySelector("#radiusSelect"),
  useLocationButton: document.querySelector("#useLocationButton"),
  clearZoneButton: document.querySelector("#clearZoneButton"),
  cityChecks: document.querySelector("#cityChecks"),
  cityCount: document.querySelector("#cityCount"),
  zoneStatus: document.querySelector("#zoneStatus"),
  uploadStatus: document.querySelector("#uploadStatus"),
  jsonFileInput: document.querySelector("#jsonFileInput"),
  resetButton: document.querySelector("#resetButton"),
  resultsGrid: document.querySelector("#resultsGrid"),
  emptyState: document.querySelector("#emptyState")
};

const currency = new Intl.NumberFormat("es-AR", {
  style: "currency",
  currency: "ARS",
  maximumFractionDigits: 0
});

const dateFormat = new Intl.DateTimeFormat("es-AR", {
  day: "2-digit",
  month: "short",
  year: "numeric"
});

function formatPrice(value) {
  return value > 0 ? currency.format(value) : "Sin precio";
}

function normalizeText(value) {
  return String(value || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function formatDate(value) {
  if (!value) return "Sin fecha";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Sin fecha" : dateFormat.format(date);
}

function uniqueValues(key) {
  return [...new Set(state.listings.map((item) => item[key]).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b, "es"));
}

function fillSelect(select, values) {
  for (const value of values) {
    const option = document.createElement("option");
    option.value = value;
    option.textContent = value;
    select.append(option);
  }
}

function resetSelect(select, firstLabel) {
  select.innerHTML = "";
  const option = document.createElement("option");
  option.value = "";
  option.textContent = firstLabel;
  select.append(option);
}

function extractRows(payload) {
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload?.listings)) return payload.listings;
  if (Array.isArray(payload?.items)) return payload.items;
  if (Array.isArray(payload?.data)) return payload.data;
  if (Array.isArray(payload?.results)) return payload.results;
  if (payload && typeof payload === "object") return [payload];
  return [];
}

function normalizeListing(row, index) {
  const existingNormalized = "price" in row && "title" in row;
  if (existingNormalized) {
    return {
      id: String(row.id || index),
      title: row.title || "Sin titulo",
      price: asNumber(row.price),
      priceLabel: row.priceLabel || formatPrice(asNumber(row.price)),
      currency: row.currency || "ARS",
      condition: row.condition || "Sin condicion",
      location: row.location || row.locationText?.text || "Sin ubicacion",
      timestamp: row.timestamp || row.createdAt || "",
      description: row.description || "",
      image: row.image || "",
      url: row.url || "",
      isLive: Boolean(row.isLive),
      isSold: Boolean(row.isSold),
      isPending: Boolean(row.isPending),
      isHidden: Boolean(row.isHidden),
      photoCount: asNumber(row.photoCount),
      latitude: asCoordinate(row.latitude),
      longitude: asCoordinate(row.longitude)
    };
  }

  const price = asNumber(row?.listingPrice?.amount ?? row?.price?.amount ?? row?.price ?? row?.amount);
  const photos = Array.isArray(row?.listingPhotos) ? row.listingPhotos : [];
  const image = row?.primaryListingPhoto?.photo_image_url ||
    photos[0]?.image?.uri ||
    row?.image ||
    row?.imageUrl ||
    row?.thumbnail ||
    "";
  const description = row?.description?.text || row?.description || row?.body || "";
  const location = row?.locationText?.text ||
    row?.location?.reverse_geocode?.city ||
    row?.city ||
    row?.location ||
    "Sin ubicacion";

  return {
    id: String(row?.id || row?.itemId || row?.url || index),
    title: row?.listingTitle || row?.title || row?.name || "Sin titulo",
    price,
    priceLabel: row?.listingPrice?.formatted_amount_zeros_stripped || row?.priceLabel || formatPrice(price),
    currency: row?.listingPrice?.currency || row?.currency || "ARS",
    condition: row?.condition || row?.listingAttributes?.find?.((attr) => attr?.attribute_name === "Condition")?.label || "Sin condicion",
    location,
    timestamp: row?.timestamp || row?.createdAt || row?.date || "",
    description: typeof description === "string" ? description : "",
    image,
    url: row?.itemUrl || row?.url || row?.facebookUrl || "",
    isLive: Boolean(row?.isLive),
    isSold: Boolean(row?.isSold),
    isPending: Boolean(row?.isPending),
    isHidden: Boolean(row?.isHidden),
    photoCount: photos.length || asNumber(row?.photoCount),
    latitude: asCoordinate(row?.location?.latitude ?? row?.latitude ?? row?.lat),
    longitude: asCoordinate(row?.location?.longitude ?? row?.longitude ?? row?.lng ?? row?.lon)
  };
}

function asNumber(value) {
  if (typeof value === "string") {
    const cleaned = value.replace(/[^\d.,-]/g, "");
    const hasComma = cleaned.includes(",");
    const hasDot = cleaned.includes(".");
    let normalized = cleaned;

    if (hasComma && hasDot) {
      normalized = cleaned.lastIndexOf(",") > cleaned.lastIndexOf(".")
        ? cleaned.replace(/\./g, "").replace(",", ".")
        : cleaned.replace(/,/g, "");
    } else if (hasComma) {
      const [, decimals = ""] = cleaned.split(",");
      normalized = decimals.length === 3 ? cleaned.replace(/,/g, "") : cleaned.replace(",", ".");
    }

    const parsed = Number(normalized);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function asCoordinate(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function setListingsFromPayload(payload, label) {
  const rows = extractRows(payload);
  const listings = rows.map(normalizeListing).filter((item) => item.title || item.url || item.price);
  if (!listings.length) {
    throw new Error("El JSON no tiene publicaciones reconocibles.");
  }

  state.listings = listings;
  state.selectedCities.clear();
  state.radiusCenter = null;
  resetDynamicControls();
  els.sourceMeta.textContent = `${listings.length} publicaciones cargadas`;
  els.uploadStatus.textContent = `Dataset activo: ${label}`;
  setupFilters();
  applyFilters();
}

function resetDynamicControls() {
  resetSelect(els.conditionSelect, "Todas");
  resetSelect(els.centerCitySelect, "Sin centro");
  els.cityChecks.innerHTML = "";
  els.centerCitySelect.value = "";
  els.radiusSelect.value = "0";
  updateCityCount();
  updateZoneStatus();
}

function buildCityCenters() {
  const grouped = new Map();

  for (const item of state.listings) {
    if (!item.location || !Number.isFinite(item.latitude) || !Number.isFinite(item.longitude)) continue;
    const group = grouped.get(item.location) || { lat: 0, lon: 0, count: 0 };
    group.lat += item.latitude;
    group.lon += item.longitude;
    group.count += 1;
    grouped.set(item.location, group);
  }

  state.cityCenters = new Map(
    [...grouped.entries()].map(([city, group]) => [
      city,
      {
        label: city,
        latitude: group.lat / group.count,
        longitude: group.lon / group.count
      }
    ])
  );
}

function renderCityChecks() {
  els.cityChecks.innerHTML = uniqueValues("location").map((city) => `
    <label class="city-chip">
      <input type="checkbox" value="${escapeHtml(city)}">
      <span>${escapeHtml(city)}</span>
    </label>
  `).join("");

  els.cityChecks.querySelectorAll("input").forEach((input) => {
    input.addEventListener("change", () => {
      if (input.checked) {
        state.selectedCities.add(input.value);
      } else {
        state.selectedCities.delete(input.value);
      }
      updateCityCount();
      applyFilters();
    });
  });
}

function updateCityCount() {
  els.cityCount.textContent = state.selectedCities.size
    ? `${state.selectedCities.size} seleccionadas`
    : "Todas";
}

function setupFilters() {
  buildCityCenters();
  renderCityChecks();
  fillSelect(els.centerCitySelect, [...state.cityCenters.keys()].sort((a, b) => a.localeCompare(b, "es")));
  fillSelect(els.conditionSelect, uniqueValues("condition"));

  const prices = state.listings.map((item) => item.price).filter((price) => price > 0);
  if (prices.length) {
    els.maxInput.placeholder = String(Math.max(...prices));
  }

  [
    els.searchInput,
    els.minInput,
    els.maxInput,
    els.conditionSelect,
    els.sortSelect,
    els.hideSoldToggle,
    els.pricedOnlyToggle,
    els.centerCitySelect,
    els.radiusSelect
  ].forEach((control) => {
    control.removeEventListener("input", applyFilters);
    control.addEventListener("input", applyFilters);
  });

  els.centerCitySelect.onchange = () => {
    const center = state.cityCenters.get(els.centerCitySelect.value);
    state.radiusCenter = center || null;
    updateZoneStatus();
    applyFilters();
  };

  els.radiusSelect.onchange = () => {
    updateZoneStatus();
    applyFilters();
  };

  els.useLocationButton.onclick = useBrowserLocation;
  els.clearZoneButton.onclick = () => clearZone();

  els.resetButton.onclick = () => {
    els.searchInput.value = "";
    els.minInput.value = "";
    els.maxInput.value = "";
    els.conditionSelect.value = "";
    els.sortSelect.value = "dateDesc";
    els.hideSoldToggle.checked = true;
    els.pricedOnlyToggle.checked = true;
    clearZone(false);
    applyFilters();
  };

  els.jsonFileInput.onchange = handleJsonUpload;

  updateCityCount();
  updateZoneStatus();
}

function handleJsonUpload(event) {
  const file = event.target.files?.[0];
  if (!file) return;

  const reader = new FileReader();
  els.uploadStatus.textContent = `Leyendo ${file.name}`;
  reader.onload = () => {
    try {
      const payload = JSON.parse(String(reader.result || ""));
      setListingsFromPayload(payload, file.name);
    } catch (error) {
      els.uploadStatus.textContent = `No pude cargar ${file.name}: ${error.message}`;
    } finally {
      event.target.value = "";
    }
  };
  reader.onerror = () => {
    els.uploadStatus.textContent = `No pude leer ${file.name}`;
    event.target.value = "";
  };
  reader.readAsText(file);
}

function applyFilters() {
  const query = normalizeText(els.searchInput.value);
  const min = Number(els.minInput.value || 0);
  const max = Number(els.maxInput.value || Number.MAX_SAFE_INTEGER);
  const condition = els.conditionSelect.value;
  const radius = Number(els.radiusSelect.value || 0);

  state.filtered = state.listings.filter((item) => {
    const haystack = normalizeText(`${item.title} ${item.description} ${item.location} ${item.condition}`);
    if (query && !haystack.includes(query)) return false;
    if (item.price < min) return false;
    if (item.price > max) return false;
    if (state.selectedCities.size && !state.selectedCities.has(item.location)) return false;
    if (radius && state.radiusCenter && !isWithinRadius(item, state.radiusCenter, radius)) return false;
    if (condition && item.condition !== condition) return false;
    if (els.hideSoldToggle.checked && item.isSold) return false;
    if (els.pricedOnlyToggle.checked && item.price <= 0) return false;
    return true;
  });

  sortListings();
  renderStats();
  renderCards();
}

function isWithinRadius(item, center, radiusKm) {
  if (!Number.isFinite(item.latitude) || !Number.isFinite(item.longitude)) return false;
  return distanceKm(center.latitude, center.longitude, item.latitude, item.longitude) <= radiusKm;
}

function distanceKm(lat1, lon1, lat2, lon2) {
  const earthRadiusKm = 6371;
  const dLat = toRadians(lat2 - lat1);
  const dLon = toRadians(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(lat1)) * Math.cos(toRadians(lat2)) *
    Math.sin(dLon / 2) ** 2;
  return 2 * earthRadiusKm * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function toRadians(degrees) {
  return degrees * Math.PI / 180;
}

function useBrowserLocation() {
  if (!navigator.geolocation) {
    els.zoneStatus.textContent = "Tu navegador no permite obtener ubicacion.";
    return;
  }

  els.useLocationButton.disabled = true;
  els.useLocationButton.textContent = "Buscando ubicacion";
  navigator.geolocation.getCurrentPosition(
    (position) => {
      state.radiusCenter = {
        label: "Mi ubicacion",
        latitude: position.coords.latitude,
        longitude: position.coords.longitude
      };
      els.centerCitySelect.value = "";
      if (els.radiusSelect.value === "0") els.radiusSelect.value = "50";
      els.useLocationButton.disabled = false;
      els.useLocationButton.textContent = "Usar mi ubicacion";
      updateZoneStatus();
      applyFilters();
    },
    () => {
      els.zoneStatus.textContent = "No pude acceder a tu ubicacion. Podes elegir una ciudad como centro.";
      els.useLocationButton.disabled = false;
      els.useLocationButton.textContent = "Usar mi ubicacion";
    },
    {
      enableHighAccuracy: false,
      timeout: 9000,
      maximumAge: 300000
    }
  );
}

function clearZone(shouldApply = true) {
  state.selectedCities.clear();
  state.radiusCenter = null;
  els.centerCitySelect.value = "";
  els.radiusSelect.value = "0";
  els.cityChecks.querySelectorAll("input").forEach((input) => {
    input.checked = false;
  });
  updateCityCount();
  updateZoneStatus();
  if (shouldApply) applyFilters();
}

function updateZoneStatus() {
  const radius = Number(els.radiusSelect.value || 0);
  if (radius && state.radiusCenter) {
    els.zoneStatus.textContent = `Radio de ${radius} km alrededor de ${state.radiusCenter.label}.`;
  } else if (radius && !state.radiusCenter) {
    els.zoneStatus.textContent = "Elegiste radio, falta elegir centro o usar tu ubicacion.";
  } else {
    els.zoneStatus.textContent = "Elegis varias ciudades o un radio alrededor de una ubicacion.";
  }
}

function sortListings() {
  const sort = els.sortSelect.value;
  const byDate = (item) => new Date(item.timestamp || 0).getTime();

  state.filtered.sort((a, b) => {
    if (sort === "priceAsc") return a.price - b.price;
    if (sort === "priceDesc") return b.price - a.price;
    if (sort === "titleAsc") return a.title.localeCompare(b.title, "es");
    return byDate(b) - byDate(a);
  });
}

function renderStats() {
  const priced = state.filtered.map((item) => item.price).filter((price) => price > 0);
  const avg = priced.length ? priced.reduce((sum, price) => sum + price, 0) / priced.length : 0;

  els.visibleCount.textContent = String(state.filtered.length);
  els.avgPrice.textContent = formatPrice(avg);
  els.minPrice.textContent = priced.length ? formatPrice(Math.min(...priced)) : "$0";
  els.maxPrice.textContent = priced.length ? formatPrice(Math.max(...priced)) : "$0";
}

function statusLabel(item) {
  if (item.isSold) return "Vendido";
  if (item.isPending) return "Pendiente";
  if (item.isLive) return "Activo";
  return "Sin estado";
}

function cardTemplate(item) {
  const description = item.description || "Sin descripcion publicada.";
  const image = item.image || "";
  const imageMarkup = image
    ? `<img src="${escapeHtml(image)}" alt="${escapeHtml(item.title)}" loading="lazy">`
    : "";

  return `
    <article class="card">
      <div class="thumb">
        ${imageMarkup}
        <span class="badge ${item.isSold ? "sold" : ""}">${statusLabel(item)}</span>
      </div>
      <div class="card-body">
        <div class="price">${formatPrice(item.price)}</div>
        <h3 class="title">${escapeHtml(item.title)}</h3>
        <div class="meta">${escapeHtml(item.location)} - ${escapeHtml(item.condition)}</div>
        <p class="desc">${escapeHtml(description)}</p>
        <div class="card-foot">
          <span class="date">${formatDate(item.timestamp)} - ${item.photoCount} fotos</span>
          <a class="market-button" href="${escapeHtml(item.url)}" target="_blank" rel="noreferrer">Ver item</a>
        </div>
      </div>
    </article>
  `;
}

function renderCards() {
  els.resultsGrid.innerHTML = state.filtered.map(cardTemplate).join("");
  els.emptyState.hidden = state.filtered.length > 0;
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

async function init() {
  try {
    const response = await fetch("./data/listings.json");
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const payload = await response.json();

    setListingsFromPayload(payload, "dataset incluido");
  } catch (error) {
    els.sourceMeta.textContent = "No se pudo cargar listings.json";
    els.resultsGrid.innerHTML = "";
    els.emptyState.hidden = false;
    els.emptyState.querySelector("h2").textContent = "Error cargando los datos";
    els.emptyState.querySelector("p").textContent = "Abri esta carpeta con un servidor local para permitir fetch de JSON.";
    console.error(error);
  }
}

init();
