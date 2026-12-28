(() => {
  "use strict";

  if (location.hash.toLowerCase().startsWith("#gestion")) return;
  const config = window.BAMBINO_SITE_CONFIG || {};
  const supabaseUrl = String(config.supabaseUrl || "").replace(/\/+$/, "");
  const publishableKey = config.supabaseAnonKey || "";
  if (!supabaseUrl || !publishableKey) {
    console.error("Bambino Analytics: falta la configuración pública de Supabase.");
    return;
  }

  const VISITOR_KEY = "bambino-web-visitor-v1";
  const SESSION_KEY = "bambino-web-session-v1";
  const LAST_PAGE_KEY = "bambino-web-last-page-v1";
  const SESSION_TIMEOUT = 30 * 60 * 1000;
  const readStorage = (area, key) => {
    try { return window[area].getItem(key); } catch (error) {
      console.warn("Bambino Analytics: no se pudo leer el almacenamiento local.", error);
      return null;
    }
  };
  const writeStorage = (area, key, value) => {
    try { window[area].setItem(key, value); } catch (error) {
      console.warn("Bambino Analytics: no se pudo guardar el almacenamiento local.", error);
    }
  };
  const uuid = () => {
    if (crypto.randomUUID) return crypto.randomUUID();
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    return [...bytes].map((value, index) =>
      `${[4, 6, 8, 10].includes(index) ? "-" : ""}${value.toString(16).padStart(2, "0")}`
    ).join("");
  };
  const normalizeKey = (value, fallback) => {
    const key = String(value || fallback || "")
      .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .toLowerCase().replace(/[^a-z0-9_-]+/g, "_").replace(/^_+|_+$/g, "")
      .slice(0, 80);
    return key || "site";
  };
  const visitorId = readStorage("localStorage", VISITOR_KEY) || uuid();
  writeStorage("localStorage", VISITOR_KEY, visitorId);
  let storedSession = null;
  try { storedSession = JSON.parse(readStorage("sessionStorage", SESSION_KEY) || "null"); } catch { storedSession = null; }
  const now = Date.now();
  const activeStoredSession = storedSession?.id && Number.isFinite(storedSession.startedAt)
    && Number.isFinite(storedSession.lastSeenAt) && now - storedSession.lastSeenAt < SESSION_TIMEOUT;
  let sessionId = activeStoredSession ? storedSession.id : uuid();
  let sessionStartedAt = activeStoredSession ? storedSession.startedAt : now;
  let lastActivityAt = now;
  let sessionReady = null;
  const pagePath = () => `${location.pathname}`.slice(0, 500) || "/";
  const getReferrerHost = () => {
    if (!document.referrer) return null;
    try {
      const host = new URL(document.referrer).hostname;
      return host === location.hostname ? null : host.slice(0, 253);
    } catch { return null; }
  };
  const deviceType = () => {
    const agent = navigator.userAgent;
    if (/ipad|tablet|kindle|silk/i.test(agent) || /android/i.test(agent) && !/mobile/i.test(agent)) return "tablet";
    if (/mobile|iphone|ipod|android/i.test(agent)) return "mobile";
    return "desktop";
  };
  const browserName = () => {
    const agent = navigator.userAgent;
    if (/edg\//i.test(agent)) return "Edge";
    if (/opr\//i.test(agent)) return "Opera";
    if (/samsungbrowser/i.test(agent)) return "Samsung Internet";
    if (/firefox\//i.test(agent)) return "Firefox";
    if (/chrome\//i.test(agent)) return "Chrome";
    if (/safari\//i.test(agent)) return "Safari";
    return "Other";
  };
  const operatingSystem = () => {
    const agent = navigator.userAgent;
    if (/windows/i.test(agent)) return "Windows";
    if (/android/i.test(agent)) return "Android";
    if (/iphone|ipad|ipod/i.test(agent)) return "iOS";
    if (/mac os/i.test(agent)) return "macOS";
    if (/linux/i.test(agent)) return "Linux";
    return "Other";
  };
  function touchSession() {
    const time = Date.now();
    const newSession = time - lastActivityAt >= SESSION_TIMEOUT;
    if (newSession) {
      sessionId = uuid();
      sessionStartedAt = time;
      sessionReady = null;
      writeStorage("sessionStorage", LAST_PAGE_KEY, "");
    }
    lastActivityAt = time;
    writeStorage("sessionStorage", SESSION_KEY, JSON.stringify({
      id: sessionId, startedAt: sessionStartedAt, lastSeenAt: lastActivityAt
    }));
    return newSession;
  }
  async function insertRow(table, row) {
    let response;
    try {
      response = await fetch(`${supabaseUrl}/rest/v1/${table}`, {
        method: "POST",
        headers: {
          apikey: publishableKey,
          "Content-Type": "application/json",
          Prefer: "return=minimal"
        },
        body: JSON.stringify(row),
        keepalive: true
      });
    } catch (error) {
      console.warn(`Bambino Analytics: no se pudo enviar un registro a ${table}.`, error);
      return false;
    }
    if (response.ok) return true;
    if (response.status === 409) {
      let details;
      try { details = await response.json(); } catch (error) {
        console.warn("Bambino Analytics: Supabase devolvió un error no legible.", error);
      }
      if (details?.code === "23505") return true;
    }
    console.warn(`Bambino Analytics: Supabase rechazó un registro en ${table} (${response.status}).`);
    return false;
  }
  function ensureSession() {
    if (!sessionReady) {
      sessionReady = insertRow("sessions", {
        id: sessionId,
        visitor_id: visitorId,
        referrer_host: getReferrerHost(),
        device_type: deviceType(),
        browser: browserName(),
        operating_system: operatingSystem()
      }).then((inserted) => {
        if (!inserted) sessionReady = null;
        return inserted;
      });
    }
    return sessionReady;
  }
  async function recordPageView(force = false) {
    const newSession = touchSession();
    let lastPage;
    try { lastPage = JSON.parse(readStorage("sessionStorage", LAST_PAGE_KEY) || "null"); } catch { lastPage = null; }
    const path = pagePath();
    if (!force && !newSession && lastPage?.sessionId === sessionId && lastPage.path === path
      && Date.now() - lastPage.at < 5000) return;
    if (!(await ensureSession())) return;
    const at = Date.now();
    const inserted = await insertRow("page_views", {
      id: uuid(),
      session_id: sessionId,
      page_path: path,
      page_title: document.title.slice(0, 200)
    });
    if (inserted) writeStorage("sessionStorage", LAST_PAGE_KEY, JSON.stringify({ sessionId, path, at }));
  }
  async function recordEvent(eventType, details = {}) {
    if (!/^[a-z][a-z0-9_]{0,49}$/.test(eventType)) return;
    const newSession = touchSession();
    if (!(await ensureSession())) return;
    if (newSession) await recordPageView(true);
    await insertRow("analytics_events", {
      id: uuid(),
      session_id: sessionId,
      event_type: eventType,
      page_path: pagePath(),
      section_key: details.sectionKey || null,
      section_label: details.sectionLabel || null,
      button_key: details.buttonKey || null,
      button_label: details.buttonLabel || null,
      duration_seconds: Number.isInteger(details.durationSeconds) ? details.durationSeconds : null,
      scroll_percent: Number.isInteger(details.scrollPercent) ? details.scrollPercent : null,
    });
  }

  function sectionInfo(element) {
    const product = element.matches("article.product-card") ? element : null;
    const productId = product?.querySelector("[data-product-detail]")?.dataset.productDetail;
    const heading = element.querySelector("h1, h2, h3, .photo-caption strong");
    const label = (product?.querySelector("h2")?.textContent || heading?.textContent
      || element.getAttribute("aria-label") || element.id || element.className || "Sección")
      .replace(/\s+/g, " ").trim().slice(0, 100);
    const sectionKey = normalizeKey(element.dataset.analyticsSection || element.id
      || (product && `producto_${productId || label}`) || label || element.className, "seccion");
    return { sectionKey, sectionLabel: label };
  }
  const activeSections = new Map();
  const pageAreaSelector = "main section, main article.product-card, main article.photo-card, main a.photo-card";
  let areaObserver;
  function endSection(element, start) {
    const durationSeconds = Math.floor((Date.now() - start.startedAt) / 1000);
    activeSections.delete(element);
    if (durationSeconds > 0) {
      recordEvent("section_engagement", { ...start.info, durationSeconds });
    }
  }
  function observePageAreas() {
    if (!("IntersectionObserver" in window)) return;
    if (!areaObserver) {
      areaObserver = new IntersectionObserver((entries) => {
        for (const entry of entries) {
          const active = activeSections.get(entry.target);
          if (entry.isIntersecting && entry.intersectionRatio >= 0.2 && !active) {
            const info = sectionInfo(entry.target);
            activeSections.set(entry.target, { info, startedAt: Date.now() });
            recordEvent("section_view", info);
          } else if ((!entry.isIntersecting || entry.intersectionRatio < 0.2) && active) {
            endSection(entry.target, active);
          }
        }
      }, { threshold: [0, 0.2, 0.6] });
    }
    document.querySelectorAll(pageAreaSelector).forEach((element) => {
      if (element.dataset.analyticsObserved) return;
      element.dataset.analyticsObserved = "true";
      areaObserver.observe(element);
    });
  }
  function flushVisibleSections() {
    for (const [element, start] of activeSections) endSection(element, start);
  }
  let pageVisibleSince = document.visibilityState === "hidden" ? null : Date.now();
  function flushPageEngagement() {
    if (!pageVisibleSince) return;
    const durationSeconds = Math.floor((Date.now() - pageVisibleSince) / 1000);
    pageVisibleSince = null;
    if (durationSeconds > 0) recordEvent("page_engagement", { durationSeconds });
  }

  recordPageView();
  observePageAreas();
  const mutationObserver = new MutationObserver((records) => {
    for (const record of records) {
      for (const node of record.removedNodes) {
        if (!(node instanceof Element)) continue;
        const removedAreas = [
          ...(node.matches(pageAreaSelector) ? [node] : []),
          ...node.querySelectorAll(pageAreaSelector)
        ];
        for (const element of removedAreas) {
          const active = activeSections.get(element);
          if (active) endSection(element, active);
          areaObserver?.unobserve(element);
          delete element.dataset.analyticsObserved;
        }
      }
    }
    observePageAreas();
  });
  mutationObserver.observe(document.body, { childList: true, subtree: true });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") {
      flushVisibleSections();
      flushPageEngagement();
    }
    else {
      touchSession();
      pageVisibleSince = Date.now();
      document.querySelectorAll("[data-analytics-observed]").forEach((element) => {
        areaObserver?.unobserve(element);
        delete element.dataset.analyticsObserved;
      });
      observePageAreas();
    }
  });
  window.addEventListener("pagehide", () => {
    flushVisibleSections();
    flushPageEngagement();
  });
  let maxScrollPercent = 0;
  let scrollTimer;
  window.addEventListener("scroll", () => {
    window.clearTimeout(scrollTimer);
    scrollTimer = window.setTimeout(() => {
      const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
      if (maxScroll <= 0) return;
      const percent = Math.min(100, Math.floor(window.scrollY / maxScroll * 100));
      const crossedThresholds = [25, 50, 75, 90]
        .filter((threshold) => percent >= threshold && maxScrollPercent < threshold);
      crossedThresholds.forEach((threshold) => recordEvent("scroll_depth", { scrollPercent: threshold }));
      maxScrollPercent = Math.max(maxScrollPercent, percent);
    }, 180);
  }, { passive: true });

  function buttonDetails(target, element, eventType) {
    const product = target.closest("article.product-card");
    const modalProductId = element.dataset.detailAdd;
    const modalProductName = modalProductId ? document.getElementById("detail-title")?.textContent : "";
    const productId = product?.querySelector("[data-product-detail]")?.dataset.productDetail || modalProductId;
    const productName = product?.querySelector("h2")?.textContent || modalProductName;
    const label = (element.dataset.analyticsLabel || productName || element.getAttribute("aria-label")
      || element.textContent || eventType)
      .replace(/\s+/g, " ").trim().slice(0, 100);
    const section = product || element.closest("main section");
    const sectionData = product ? sectionInfo(product) : productId && productName
      ? { sectionKey: normalizeKey(`producto_${productId}`, "producto"), sectionLabel: productName.slice(0, 100) }
      : section ? sectionInfo(section) : {};
    return {
      buttonKey: normalizeKey(element.dataset.analyticsKey
        || (productId ? `${eventType}_${productId}` : element.id || eventType), eventType),
      buttonLabel: label || eventType,
      ...sectionData
    };
  }
  function classifyClick(target) {
    const annotated = target.closest("[data-analytics-event]");
    if (annotated) return {
      eventType: normalizeKey(annotated.dataset.analyticsEvent.replace(/-/g, "_"), "button_click"),
      element: annotated
    };
    const productDetail = target.closest("[data-product-detail]");
    if (productDetail) return { eventType: "product_detail_open", element: productDetail };
    const productClick = target.closest("[data-cart-add], [data-detail-add]");
    if (productClick) return { eventType: "product_click", element: productClick };
    const galleryItem = target.closest(".photo-card");
    if (galleryItem) return { eventType: "gallery_item_open", element: galleryItem };
    const link = target.closest("a");
    const button = target.closest("button, [role='button']");
    const element = link || button;
    if (!element) return null;
    const href = link?.getAttribute("href") || "";
    if (/wa\.me|whatsapp\.com/i.test(href) || element.hasAttribute("data-checkout")) {
      return { eventType: "whatsapp_click", element };
    }
    if (/facebook\.com\/(share|sharer)|facebook\.com\/dialog\/share/i.test(href)) {
      return { eventType: "share_click", element };
    }
    if (/instagram\.com/i.test(href)) return { eventType: "instagram_click", element };
    if (/facebook\.com|fb\.com/i.test(href)) return { eventType: "facebook_click", element };
    if (/tiktok\.com/i.test(href)) return { eventType: "tiktok_click", element };
    if (/^(tel:|mailto:)/i.test(href)) return { eventType: "contact_click", element };
    if (link?.hasAttribute("download")) return { eventType: "file_download", element };
    if (link) {
      try {
        const destination = new URL(href || location.href, location.href);
        if (/^https?:$/.test(destination.protocol) && destination.hostname !== location.hostname) {
          return { eventType: "external_link_click", element };
        }
      } catch { return null; }
      return { eventType: "navigation_click", element };
    }
    if (button?.hasAttribute("data-menu")) return { eventType: "navigation_click", element };
    if (button) return { eventType: "button_click", element };
    return null;
  }
  document.addEventListener("click", (event) => {
    const target = event.target instanceof Element ? event.target : event.target?.parentElement;
    if (!target) return;
    const interaction = classifyClick(target);
    if (!interaction) return;
    recordEvent(interaction.eventType, buttonDetails(target, interaction.element, interaction.eventType));
  }, true);
  document.addEventListener("submit", (event) => {
    if (event.target instanceof HTMLFormElement) {
      recordEvent("form_submit", { buttonKey: normalizeKey(event.target.id, "form_submit"), buttonLabel: "Formulario enviado" });
    }
  }, true);

  if (typeof navigator.share === "function") {
    const nativeShare = navigator.share.bind(navigator);
    try {
      Object.defineProperty(navigator, "share", {
        configurable: true,
        value: async (...args) => {
          const result = await nativeShare(...args);
          recordEvent("share_completed", { buttonKey: "share_native", buttonLabel: "Compartir" });
          return result;
        }
      });
    } catch (error) {
      console.warn("Bambino Analytics: no se pudo observar la acción nativa de compartir.", error);
    }
  }
})();
