(() => {
  "use strict";

  const config = window.BAMBINO_SITE_CONFIG || {};
  const bucket = "bambino-site-public";
  const grid = document.getElementById("product-grid");
  const filterBar = document.getElementById("store-filters");
  const search = document.getElementById("store-search");
  const cartDialog = document.getElementById("cart-dialog");
  const detailDialog = document.getElementById("product-detail-dialog");
  const products = [];
  const cart = new Map();
  const money = new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 2 });
  let selectedCategory = "Todos";
  let searchQuery = "";
  let detailProduct = null;
  let detailPhotos = [];
  const supabase = window.supabase?.createClient && config.supabaseUrl && config.supabaseAnonKey
    ? window.supabase.createClient(config.supabaseUrl, config.supabaseAnonKey)
    : null;

  const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
  const whatsappUrl = (message) => `https://wa.me/${String(config.whatsapp || "").replace(/\D/g, "")}?text=${encodeURIComponent(message)}`;
  const imageUrl = (paths) => {
    const path = Array.isArray(paths) ? paths.find((item) => typeof item === "string" && item) : "";
    return path && supabase ? supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl : "";
  };
  const formatPrice = (value) => Number(value) > 0 ? money.format(Number(value)) : "Consultar precio";
  function stockStatus(product) {
    if (product.stock === null || product.stock === undefined || !Number.isFinite(Number(product.stock))) return null;
    const stock = Number(product.stock);
    if (stock <= 0) return { label: "Agotado", state: "empty" };
    const minimumStock = Number(product.minimumStock);
    if (product.minimumStock !== null && product.minimumStock !== undefined
      && Number.isFinite(minimumStock) && stock <= minimumStock) {
      return { label: "Últimas unidades en stock", state: "low" };
    }
    return null;
  }

  function showMessage(message, isError = false) {
    grid.innerHTML = `<div class="status-note"${isError ? ' data-state="error"' : ""}>${escapeHtml(message)}</div>`;
  }

  function renderProducts() {
    const categories = ["Todos", ...new Set(products.map((product) => product.category).filter(Boolean))];
    if (!categories.includes(selectedCategory)) selectedCategory = "Todos";
    filterBar.innerHTML = categories.map((category) =>
      `<button class="filter-chip${category === selectedCategory ? " active" : ""}" type="button" data-category="${escapeHtml(category)}" aria-pressed="${category === selectedCategory}">${escapeHtml(category)}</button>`
    ).join("");

    const query = searchQuery.trim().toLocaleLowerCase("es");
    const visibleProducts = products.filter((product) => {
      const matchesCategory = selectedCategory === "Todos" || product.category === selectedCategory;
      const searchable = `${product.name || ""} ${product.code || ""} ${product.category || ""} ${product.brand || ""}`.toLocaleLowerCase("es");
      return matchesCategory && (!query || searchable.includes(query));
    });

    if (!products.length) {
      showMessage("No hay productos publicados todavía. En Bambino, editá un producto y activá “Mostrar este producto en la tienda online”.");
      return;
    }
    if (!visibleProducts.length) {
      showMessage("No encontramos productos con esa búsqueda.");
      return;
    }

    grid.innerHTML = visibleProducts.map((product) => {
      const url = imageUrl(product.photos);
      const availability = stockStatus(product);
      return `<article class="product-card">
        <button class="product-image product-image-trigger" type="button" data-product-detail="${escapeHtml(product.id)}" aria-label="Ver foto y detalles de ${escapeHtml(product.name)}">
          ${url ? `<img src="${escapeHtml(url)}" alt="${escapeHtml(product.name)}" loading="lazy">` : '<span aria-hidden="true">✦</span>'}
          <span class="image-detail-hint">Ver detalles</span>
        </button>
        <div class="product-info">
          <span class="product-category">${escapeHtml(product.category || "Bambino")}</span>
          <h2>${escapeHtml(product.name)}</h2>
          <p>${escapeHtml(product.description || product.brand || "Consultanos por más información.")}</p>
          ${availability ? `<span class="product-stock-status product-stock-${availability.state}">${escapeHtml(availability.label)}</span>` : ""}
          <div class="product-bottom"><span class="product-price">${escapeHtml(formatPrice(product.price))}</span>
            <button class="button" type="button" data-cart-add="${escapeHtml(product.id)}"${product.available ? "" : " disabled"}>${product.available ? "＋ Agregar" : "Agotado"}</button>
          </div>
        </div>
      </article>`;
    }).join("");
  }

  function setDetailRow(rowId, valueId, value) {
    const row = document.getElementById(rowId);
    row.hidden = !value;
    document.getElementById(valueId).textContent = value || "";
  }

  function renderDetailPhoto(index) {
    const path = detailPhotos[index];
    const url = path ? imageUrl([path]) : "";
    const mainImage = document.getElementById("detail-main-image");
    mainImage.innerHTML = url
      ? `<img src="${escapeHtml(url)}" alt="${escapeHtml(detailProduct.name)}" loading="eager">`
      : '<span aria-hidden="true">✦</span>';
    document.querySelectorAll("[data-detail-photo]").forEach((button) => {
      button.setAttribute("aria-pressed", String(Number(button.dataset.detailPhoto) === index));
    });
  }

  function openProductDetails(productId) {
    detailProduct = products.find((product) => String(product.id) === productId);
    if (!detailProduct) return;

    document.getElementById("detail-title").textContent = detailProduct.name || "Producto Bambino";
    document.getElementById("detail-category").textContent = detailProduct.category || "Bambino";
    document.getElementById("detail-description").textContent =
      detailProduct.description || detailProduct.brand || "Consultanos por más información.";
    document.getElementById("detail-price").textContent = formatPrice(detailProduct.price);
    const availability = stockStatus(detailProduct);
    const availabilityElement = document.getElementById("detail-availability");
    availabilityElement.textContent = availability?.label || "Disponible para consultar";
    availabilityElement.dataset.stockStatus = availability?.state || "available";
    setDetailRow("detail-code-row", "detail-code", detailProduct.code);
    setDetailRow("detail-brand-row", "detail-brand", detailProduct.brand);
    setDetailRow("detail-unit-row", "detail-unit", detailProduct.unit);

    detailPhotos = Array.isArray(detailProduct.photos)
      ? detailProduct.photos.filter((path) => typeof path === "string" && path)
      : [];
    const thumbnails = document.getElementById("detail-thumbnails");
    thumbnails.innerHTML = detailPhotos.length > 1
      ? detailPhotos.map((path, index) => {
        const url = imageUrl([path]);
        return `<button class="detail-thumbnail" type="button" data-detail-photo="${index}" aria-label="Ver foto ${index + 1}" aria-pressed="${index === 0}">
          <img src="${escapeHtml(url)}" alt="" loading="lazy">
        </button>`;
      }).join("")
      : "";
    renderDetailPhoto(0);

    const addButton = document.querySelector("[data-detail-add]");
    addButton.dataset.detailAdd = String(detailProduct.id);
    addButton.disabled = !detailProduct.available;
    addButton.textContent = detailProduct.available ? "Agregar al carrito" : "Agotado";
    detailDialog.showModal();
  }

  function updateCartCount() {
    const count = [...cart.values()].reduce((sum, item) => sum + item.quantity, 0);
    document.getElementById("cart-count").textContent = String(count);
  }

  function renderCart() {
    const body = document.getElementById("cart-body");
    const items = [...cart.values()];
    const total = items.reduce((sum, item) => sum + (Number(item.product.price) || 0) * item.quantity, 0);
    body.innerHTML = items.length ? `${items.map(({ product, quantity }) => `
      <div class="cart-row">
        <div><strong>${escapeHtml(product.name)}</strong><span>${escapeHtml(formatPrice(product.price))} · ${escapeHtml(product.unit || "unidades")}</span></div>
        <div class="cart-controls"><button type="button" data-cart-change="${escapeHtml(product.id)}" data-delta="-1" aria-label="Quitar una unidad">−</button><strong>${quantity}</strong><button type="button" data-cart-change="${escapeHtml(product.id)}" data-delta="1" aria-label="Agregar una unidad">＋</button></div>
      </div>`).join("")}
      <div class="cart-total"><span>Total de productos con precio publicado</span><span>${money.format(total)}</span></div>
      <p class="cart-hint">Los productos sin precio publicado se cotizan por WhatsApp. El envío y la disponibilidad final se confirman al responder.</p>`
      : '<div class="empty-note">Tu carrito está vacío. Agregá productos para armar tu pedido.</div>';
    document.querySelector("[data-checkout]").disabled = !items.length;
  }

  function checkoutCart() {
    const items = [...cart.values()];
    if (!items.length) return;
    const lines = items.map(({ product, quantity }) =>
      `• ${product.name} (${product.code || "sin código"}) x ${quantity} — ${Number(product.price) > 0 ? money.format(Number(product.price) * quantity) : "precio a confirmar"}`
    );
    const total = items.reduce((sum, item) => sum + (Number(item.product.price) || 0) * item.quantity, 0);
    const message = [
      "Hola Bambino Construcciones, quiero consultar por este pedido:",
      "",
      ...lines,
      "",
      `Subtotal de productos con precio publicado: ${money.format(total)}`,
      "Por favor, confirmen disponibilidad, envío y total final."
    ].join("\n");
    window.open(whatsappUrl(message), "_blank", "noopener,noreferrer");
  }

  function addProductToCart(product, quantity = 1) {
    if (!product?.available) return;
    const current = cart.get(product.id);
    cart.set(product.id, { product, quantity: (current?.quantity || 0) + quantity });
    updateCartCount();
    renderCart();
  }

  filterBar.addEventListener("click", (event) => {
    const button = event.target.closest("[data-category]");
    if (!button) return;
    selectedCategory = button.dataset.category;
    renderProducts();
  });
  search.addEventListener("input", () => {
    searchQuery = search.value;
    renderProducts();
    search.focus();
    search.setSelectionRange(search.value.length, search.value.length);
  });
  document.addEventListener("click", (event) => {
    const target = event.target.closest("button");
    if (!target) return;
    if (target.hasAttribute("data-open-cart")) {
      renderCart();
      cartDialog.showModal();
    } else if (target.hasAttribute("data-close-cart")) {
      cartDialog.close();
    } else if (target.hasAttribute("data-close-detail")) {
      detailDialog.close();
    } else if (target.dataset.productDetail) {
      openProductDetails(target.dataset.productDetail);
    } else if (target.dataset.detailPhoto !== undefined) {
      renderDetailPhoto(Number(target.dataset.detailPhoto));
    } else if (target.dataset.detailAdd) {
      const product = products.find((item) => String(item.id) === target.dataset.detailAdd);
      if (!product) return;
      addProductToCart(product);
      detailDialog.close();
      renderCart();
      cartDialog.showModal();
    } else if (target.hasAttribute("data-checkout")) {
      checkoutCart();
    } else if (target.dataset.cartAdd) {
      const product = products.find((item) => String(item.id) === target.dataset.cartAdd);
      if (!product) return;
      addProductToCart(product);
    } else if (target.dataset.cartChange) {
      const item = cart.get(target.dataset.cartChange);
      if (!item) return;
      item.quantity += Number(target.dataset.delta);
      if (item.quantity <= 0) cart.delete(target.dataset.cartChange);
      updateCartCount();
      renderCart();
    }
  });

  cartDialog.addEventListener("click", (event) => {
    if (event.target === cartDialog) cartDialog.close();
  });
  detailDialog.addEventListener("click", (event) => {
    if (event.target === detailDialog) detailDialog.close();
  });
  document.querySelector("[data-whatsapp]").href = whatsappUrl("Hola, quiero consultar por sus productos.");
  document.querySelector("[data-year]").textContent = String(new Date().getFullYear());

  async function loadProducts() {
    if (!supabase) {
      showMessage("No se pudo conectar con el catálogo. Revisá la configuración pública de Supabase.", true);
      return;
    }
    const { data, error } = await supabase.rpc("bambino_public_products");
    if (error) {
      console.error("No se pudo cargar el catálogo público:", error);
      showMessage(error.code === "PGRST202"
        ? "La tienda todavía no está activada. Ejecutá supabase-public-site.sql en Supabase y volvé a cargar esta página."
        : "No se pudieron cargar los productos. Revisá la conexión con Supabase e intentá nuevamente.", true);
      return;
    }
    products.push(...(Array.isArray(data) ? data : []));
    renderProducts();
  }

  loadProducts();
})();
