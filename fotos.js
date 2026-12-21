(() => {
  "use strict";

  const config = window.BAMBINO_SITE_CONFIG || {};
  const bucket = "bambino-site-public";
  const filterBar = document.getElementById("gallery-filters");
  const gallery = document.getElementById("gallery-grid");
  const notice = document.getElementById("gallery-notice");
  const works = [
    {
      title: "Vestidor",
      category: "Muebles de melamina",
      photos: ["assets/proyectos/vestidor/ACF47B23-6D8B-4763-A693-2B3B67079F61.JPG"]
    },
    {
      title: "Vereda",
      category: "Albañilería",
      photos: ["assets/proyectos/vereda/IMG_1007.jpg"]
    },
    {
      title: "Parrilla con cantero integrado",
      category: "Albañilería",
      photos: [
        "assets/proyectos/parrilla-con-cantero-integrado/IMG_2108.jpg",
        "assets/proyectos/parrilla-con-cantero-integrado/IMG_2113.jpg"
      ]
    },
    {
      title: "Mesita con 2 sillitas de pino",
      category: "Muebles de pino",
      photos: ["assets/proyectos/bambino muebles/Mesita con 2 sillitas pino.png"]
    }
  ];
  let selectedCategory = "Todos";
  let showDemo = true;
  const demoWorks = [
    { title: "Mueble a medida en melamina", category: "Muebles de melamina", image: "assets/demo-gallery/melamina.svg" },
    { title: "Mueble de madera de pino", category: "Muebles de pino", image: "assets/demo-gallery/pino.svg" },
    { title: "Instalación eléctrica", category: "Electricidad", image: "assets/demo-gallery/electricidad.svg" },
    { title: "Construcción y refacciones", category: "Construcción y refacciones", image: "assets/demo-gallery/refacciones.svg" },
    { title: "Soluciones para el hogar", category: "Otros trabajos", image: "assets/demo-gallery/otros.svg" }
  ];
  const supabase = window.supabase?.createClient && config.supabaseUrl && config.supabaseAnonKey
    ? window.supabase.createClient(config.supabaseUrl, config.supabaseAnonKey)
    : null;

  const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
  const imageUrl = (path) => /^assets[\\/]/i.test(path)
    ? path.replace(/\\/g, "/")
    : supabase?.storage.from(bucket).getPublicUrl(path).data.publicUrl || "";

  function showNotice(message, isError = false) {
    notice.hidden = !message;
    notice.textContent = message;
    if (isError) notice.dataset.state = "error";
    else delete notice.dataset.state;
  }

  function renderGallery() {
    const sourceWorks = showDemo ? demoWorks : works;
    const categories = ["Todos", ...new Set(sourceWorks.map((work) => work.category).filter(Boolean))];
    if (!categories.includes(selectedCategory)) selectedCategory = "Todos";
    filterBar.innerHTML = categories.map((category) =>
      `<button class="filter-chip${category === selectedCategory ? " active" : ""}" type="button" data-category="${escapeHtml(category)}" aria-pressed="${category === selectedCategory}">${escapeHtml(category)}</button>`
    ).join("");

    const tiles = showDemo
      ? demoWorks
        .filter((work) => selectedCategory === "Todos" || work.category === selectedCategory)
        .map((work) => ({ work, url: work.image, demo: true }))
      : works
        .filter((work) => selectedCategory === "Todos" || work.category === selectedCategory)
        .flatMap((work) => (Array.isArray(work.photos) ? work.photos : [])
          .filter((path) => typeof path === "string" && path)
          .map((path) => ({ work, url: imageUrl(path), demo: false })));
    if (!tiles.length) {
      gallery.innerHTML = `<div class="empty-note">Todavía no hay fotos publicadas en esta categoría.</div>`;
      return;
    }

    gallery.innerHTML = tiles.map(({ work, url, demo }) => {
      const card = `<div class="photo-image"><img src="${escapeHtml(url)}" alt="${escapeHtml(demo ? `Imagen de prueba: ${work.title}` : `${work.title} · ${work.category}`)}" loading="lazy"></div>
        <div class="photo-caption"><strong>${escapeHtml(work.title)}</strong><span>${escapeHtml(work.category || "Bambino Construcciones")}${demo ? " · Imagen de prueba" : ""}</span></div>`;
      return demo
        ? `<article class="photo-card photo-card-demo">${card}</article>`
        : `<a class="photo-card" href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${card}</a>`;
    }).join("");
  }

  filterBar.addEventListener("click", (event) => {
    const button = event.target.closest("[data-category]");
    if (!button) return;
    selectedCategory = button.dataset.category;
    renderGallery();
  });

  document.querySelector("[data-whatsapp]").href =
    `https://wa.me/${String(config.whatsapp || "").replace(/\D/g, "")}?text=${encodeURIComponent("Hola, quiero consultar por sus trabajos.")}`;
  document.querySelector("[data-year]").textContent = String(new Date().getFullYear());

  async function loadGallery() {
    if (!supabase) {
      showDemo = false;
      showNotice("");
      renderGallery();
      return;
    }
    const { data, error } = await supabase.rpc("bambino_public_portfolio_items");
    if (error) {
      console.error("No se pudo cargar la galería pública:", error);
      showDemo = false;
      showNotice("Las fotos locales siguen disponibles. No se pudo actualizar la galería remota.", true);
      renderGallery();
      return;
    }
    works.push(...(Array.isArray(data) ? data : []));
    const hasPhotos = works.some((work) => Array.isArray(work.photos) && work.photos.length > 0);
    showDemo = !hasPhotos;
    showNotice(showDemo
      ? "Estas cinco imágenes son ilustrativas de prueba, no son trabajos realizados por Bambino. Se reemplazarán al publicar fotos reales."
      : "");
    renderGallery();
  }

  loadGallery();
})();
