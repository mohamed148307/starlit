(() => {
  "use strict";

  const DEFAULT_DOWNLOAD_URL = "https://github.com/mohamed148307/starlit/releases/latest/download/STARLIT-Setup.exe";
  const reducedQ = window.matchMedia("(prefers-reduced-motion: reduce)");

  const state = {
    groups: [],
    ribbon: [],
    tools: [],
    toolMap: new Map(),
    ribbonOrder: [],
    annPacks: [],
    utilTools: [],
    selectedId: null,
    activeMediaTab: "usage",
    query: "",
    latest: null,
    lastFocus: null,
  };

  // ---------- Sticky Header Height & Scroll Progress ----------
  const siteBar = document.getElementById("site-bar");
  const syncBarHeight = () => {
    if (siteBar) {
      document.documentElement.style.setProperty("--barh", siteBar.offsetHeight + "px");
    }
  };
  syncBarHeight();
  window.addEventListener("resize", syncBarHeight, { passive: true });

  const syncScrollMeter = () => {
    const max = document.documentElement.scrollHeight - window.innerHeight;
    const p = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
    document.documentElement.style.setProperty("--scroll-p", p.toFixed(4));
  };
  syncScrollMeter();
  window.addEventListener("scroll", syncScrollMeter, { passive: true });
  window.addEventListener("resize", syncScrollMeter, { passive: true });

  // ---------- Past Hero CTA ----------
  const heroActions = document.querySelector(".hero-actions");
  const barDl = document.getElementById("bar-dl");
  if (heroActions && barDl && "IntersectionObserver" in window) {
    new IntersectionObserver(
      (entries) => {
        const past = !entries[0].isIntersecting && entries[0].boundingClientRect.top < 0;
        document.documentElement.classList.toggle("past-hero", past);
        barDl.tabIndex = past ? 0 : -1;
      },
      { threshold: 0 }
    ).observe(heroActions);
  }

  // ---------- Section Nav Highlight ----------
  const navLinks = Array.from(document.querySelectorAll(".nav-link"));
  const navSections = Array.from(document.querySelectorAll("[data-nav-sec]"));
  const setNavCurrent = (id) => {
    for (const link of navLinks) {
      if (link.dataset.sec === id) {
        link.setAttribute("aria-current", "location");
      } else {
        link.removeAttribute("aria-current");
      }
    }
  };
  const updateActiveNav = () => {
    const probe = (siteBar ? siteBar.offsetHeight : 58) + 90;
    let activeId = "";
    for (const sec of navSections) {
      const r = sec.getBoundingClientRect();
      if (r.top <= probe && r.bottom > probe) {
        activeId = sec.dataset.navSec === "top" ? "" : sec.dataset.navSec;
      }
    }
    setNavCurrent(activeId);
  };
  updateActiveNav();
  window.addEventListener("scroll", updateActiveNav, { passive: true });
  window.addEventListener("resize", updateActiveNav, { passive: true });

  // ---------- Helpers ----------
  function esc(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function parseVideoSource(rawUrl) {
    const url = (rawUrl || "").trim();
    if (!url) return { type: "none" };
    const ytMatch = url.match(
      /(?:youtube\.com\/(?:watch\?.*?v=|embed\/|shorts\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/
    );
    if (ytMatch) {
      return { type: "youtube", id: ytMatch[1], url };
    }
    return { type: "mp4", url };
  }
  window.__starlitParseVideo = parseVideoSource;

  function groupNameById(id) {
    const g = state.groups.find((item) => item.id === id);
    return g ? g.name : id;
  }

  // ---------- Latest Release Metadata (latest.json) ----------
  async function loadLatest() {
    const dlLinks = [
      document.getElementById("download-btn"),
      document.getElementById("bar-dl"),
    ].filter(Boolean);
    dlLinks.forEach((a) => {
      a.href = DEFAULT_DOWNLOAD_URL;
    });

    try {
      const res = await fetch("latest.json?t=" + Date.now(), { cache: "no-store" });
      if (!res.ok) return;
      const d = await res.json();
      state.latest = d;

      // Website display version/size are decoupled from the updater channel:
      // `site_version`/`site_installer_size` describe the installer the Download
      // button serves (GitHub "latest" release). `version` stays the pyRevit
      // updater channel so existing clients are not disturbed.
      const ver = d.site_version || d.version || "1.2.0";
      const sizeBytes = d.site_installer_size || d.installer_size;
      const targetUrl = d.installer_url || DEFAULT_DOWNLOAD_URL;
      dlLinks.forEach((a) => {
        a.href = targetUrl;
      });

      const barVer = document.getElementById("bar-ver");
      const heroVer = document.getElementById("hero-ver");
      const heroSize = document.getElementById("hero-size");
      const footerVer = document.getElementById("footer-ver");
      const ribbonVer = document.getElementById("rb-brand-ver");

      if (barVer) barVer.textContent = "v" + ver;
      // Report a problem: open the issue form with the version already filled in.
      const reportLink = document.getElementById("report-link");
      if (reportLink) reportLink.href = "https://github.com/mohamed148307/starlit/issues/new?template=problem-report.yml&version=" + encodeURIComponent(ver);
      if (heroVer) heroVer.textContent = "v" + ver;
      if (ribbonVer) ribbonVer.textContent = "VERSION " + ver;
      if (heroSize && sizeBytes) {
        heroSize.textContent = "· " + (sizeBytes / (1024 * 1024)).toFixed(1) + " MB";
      }
      if (footerVer) {
        const relDate = d.date || d.published_at || "";
        const tag = d.site_tag || d.tag || "Windows";
        footerVer.textContent = relDate
          ? `Version ${ver} · ${relDate}`
          : `Version ${ver} · ${tag}`;
      }
    } catch (_) {
      // Keep safe defaults
    }
  }

  // ---------- DOM References ----------
  const rbViewport = document.getElementById("rb-viewport");
  const rbPanels = document.getElementById("rb-panels");
  const rbScrollCtrl = document.getElementById("rb-scroll-ctrl");
  const rbPrev = document.getElementById("rb-prev");
  const rbNext = document.getElementById("rb-next");
  const utilButtons = document.getElementById("util-buttons");
  const allToolsList = document.getElementById("all-tools-list");
  const allToolsCount = document.getElementById("all-tools-count");
  const allToolsDetails = document.getElementById("all-tools-details");

  const searchInput = document.getElementById("tool-search");
  const searchClear = document.getElementById("search-clear");
  const searchMatches = document.getElementById("search-matches");

  const viewer = document.getElementById("tool-viewer");
  const tvIcon = document.getElementById("tv-icon");
  const tvGroup = document.getElementById("tv-group");
  const tvPos = document.getElementById("tv-pos");
  const tvTitle = document.getElementById("tv-title");
  const tvSummary = document.getElementById("tv-summary");
  const tvPrev = document.getElementById("tv-prev");
  const tvNext = document.getElementById("tv-next");
  const tvClose = document.getElementById("tv-close");
  const tvPacks = document.getElementById("tv-packs");
  const tvPacksList = document.getElementById("tv-packs-list");
  const tabUsage = document.getElementById("tab-usage");
  const tabOutput = document.getElementById("tab-output");
  const tvStage = document.getElementById("tv-stage");
  const tvCaption = document.getElementById("tv-caption");

  const tooltip = document.getElementById("rb-tooltip");
  const ttIcon = document.getElementById("tt-icon");
  const ttTitle = document.getElementById("tt-title");
  const ttGroup = document.getElementById("tt-group");
  const ttSummary = document.getElementById("tt-summary");

  // ---------- Floating Revit Tooltip ----------
  function showTooltip(el, toolId) {
    const tool = state.toolMap.get(toolId);
    if (!tool || !tooltip) return;
    if (ttIcon) ttIcon.src = tool.icon;
    if (ttTitle) ttTitle.textContent = tool.name;
    if (ttGroup) ttGroup.textContent = `${groupNameById(tool.group)} · ${tool.component}`;
    if (ttSummary) ttSummary.textContent = tool.summary;

    tooltip.hidden = false;
    const rect = el.getBoundingClientRect();
    const tw = tooltip.offsetWidth || 280;
    const th = tooltip.offsetHeight || 86;
    const left = Math.min(window.innerWidth - tw - 12, Math.max(12, rect.left + rect.width / 2 - tw / 2));
    let top = rect.bottom + 8;
    if (top + th > window.innerHeight - 12) {
      top = Math.max(12, rect.top - th - 8);
    }
    tooltip.style.left = Math.round(left) + "px";
    tooltip.style.top = Math.round(top) + "px";
  }

  function hideTooltip() {
    if (tooltip) tooltip.hidden = true;
  }

  function bindCommandEvents(el, toolId) {
    el.addEventListener("click", () => selectTool(toolId, el, { scrollRibbon: false, scrollViewer: true }));
    el.addEventListener("mouseenter", () => showTooltip(el, toolId));
    el.addEventListener("mouseleave", hideTooltip);
    el.addEventListener("focus", () => showTooltip(el, toolId));
    el.addEventListener("blur", hideTooltip);
  }

  // ---------- Render Ribbon ----------
  function renderRibbon() {
    if (!rbPanels) return;
    state.ribbonOrder = [];

    const panelHtml = state.ribbon
      .map((panel) => {
        if (panel.kind === "brand") {
          const about = state.toolMap.get("starlit-about");
          const upd = state.toolMap.get("starlit-update");
          const rel = state.toolMap.get("starlit-reload");
          state.ribbonOrder.push("starlit-about", "starlit-update", "starlit-reload");
          const ver = (state.latest && (state.latest.site_version || state.latest.version)) || "2.0.6";
          return `
            <div class="rb-panel rb-panel-brand" data-panel="${esc(panel.id)}">
              <div class="rb-panel-body">
                <button type="button" class="rb-cmd rb-brand-main" data-tool-id="starlit-about" aria-pressed="false" aria-label="${esc(about ? about.name : "STARLIT")}">
                  <img class="rb-brand-mark" src="assets/starlit-mark-white.svg" alt="" width="30" height="30">
                  <span class="rb-brand-copy">
                    <img class="rb-brand-word" src="assets/starlit-wordmark-white-gold.svg" alt="STARLIT" width="84" height="11">
                    <span class="rb-brand-ver" id="rb-brand-ver">VERSION ${esc(ver)}</span>
                  </span>
                </button>
                <div class="rb-brand-actions">
                  <button type="button" class="rb-cmd rb-mini-btn" data-tool-id="starlit-update" aria-pressed="false">
                    <img src="${esc(upd ? upd.icon : "")}" alt="" width="13" height="13">
                    <span>UPDATE</span>
                  </button>
                  <button type="button" class="rb-cmd rb-mini-btn" data-tool-id="starlit-reload" aria-pressed="false">
                    <img src="${esc(rel ? rel.icon : "")}" alt="" width="13" height="13">
                    <span>RELOAD</span>
                  </button>
                </div>
              </div>
              <div class="rb-panel-title">${esc(panel.title)}</div>
            </div>
          `;
        }

        const itemsHtml = (panel.items || [])
          .map((item) => {
            if (item.type === "large") {
              const t = state.toolMap.get(item.id);
              if (!t) return "";
              state.ribbonOrder.push(item.id);
              return `
                <button type="button" class="rb-cmd rb-btn-lg" data-tool-id="${esc(item.id)}" aria-pressed="false">
                  <img src="${esc(t.icon)}" alt="" width="30" height="30">
                  <span>${esc(item.label)}</span>
                </button>
              `;
            }
            if (item.type === "combobox") {
              return `
                <div class="rb-combo" data-combo="${esc(item.id)}">
                  <span class="rb-combo-label">${esc(item.value || "ALL TOOLS")}</span>
                  <svg class="rb-combo-caret" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
                </div>
              `;
            }
            if (item.type === "stack") {
              const rows = (item.items || [])
                .map((sub) => {
                  const t = state.toolMap.get(sub.id);
                  if (!t) return "";
                  state.ribbonOrder.push(sub.id);
                  return `
                    <button type="button" class="rb-cmd rb-btn-sm" data-tool-id="${esc(sub.id)}" aria-pressed="false">
                      <img src="${esc(t.icon)}" alt="" width="15" height="15">
                      <span>${esc(sub.label)}</span>
                    </button>
                  `;
                })
                .join("");
              return `<div class="rb-stack rows-${item.items.length}" data-stack="${esc(item.title)}">${rows}</div>`;
            }
            return "";
          })
          .join("");

        return `
          <div class="rb-panel" data-panel="${esc(panel.id)}">
            <div class="rb-panel-body">${itemsHtml}</div>
            <div class="rb-panel-title">${esc(panel.title)}</div>
          </div>
        `;
      })
      .join("");

    rbPanels.innerHTML = panelHtml;
    rbPanels.querySelectorAll(".rb-cmd").forEach((btn) => {
      bindCommandEvents(btn, btn.dataset.toolId);
    });
    syncRibbonScrollControls();
  }

  function syncRibbonScrollControls() {
    if (!rbViewport || !rbScrollCtrl) return;
    const needsScroll = rbViewport.scrollWidth > rbViewport.clientWidth + 4;
    rbScrollCtrl.hidden = !needsScroll;
  }

  if (rbPrev && rbNext && rbViewport) {
    const stepPanel = (dir) => {
      const panels = Array.from(rbViewport.querySelectorAll(".rb-panel"));
      if (!panels.length) return;
      const cur = rbViewport.scrollLeft;
      if (dir > 0) {
        const next = panels.find((p) => p.offsetLeft > cur + 12);
        rbViewport.scrollTo({
          left: next ? next.offsetLeft : cur + 260,
          behavior: reducedQ.matches ? "auto" : "smooth",
        });
      } else {
        const prev = [...panels].reverse().find((p) => p.offsetLeft < cur - 12);
        rbViewport.scrollTo({
          left: prev ? prev.offsetLeft : 0,
          behavior: reducedQ.matches ? "auto" : "smooth",
        });
      }
    };
    rbPrev.addEventListener("click", () => stepPanel(-1));
    rbNext.addEventListener("click", () => stepPanel(1));
    window.addEventListener("resize", syncRibbonScrollControls, { passive: true });
  }

  // ---------- Render STARLIT UTILITY Strip ----------
  function renderUtilityStrip() {
    if (!utilButtons) return;
    utilButtons.innerHTML = state.utilTools
      .map(
        (t) => `
          <button type="button" class="rb-cmd util-btn" data-tool-id="${esc(t.id)}" aria-pressed="false">
            <img src="${esc(t.icon)}" alt="" width="20" height="20">
            <span>${esc(t.name)}</span>
          </button>
        `
      )
      .join("");

    utilButtons.querySelectorAll(".util-btn").forEach((btn) => {
      bindCommandEvents(btn, btn.dataset.toolId);
    });
  }

  // ---------- Render Compact All Tools List ----------
  function renderAllToolsList() {
    if (!allToolsList) return;
    if (allToolsCount) allToolsCount.textContent = `${state.tools.length} tools`;
    allToolsList.innerHTML = state.tools
      .map(
        (t) => `
          <button type="button" class="all-row" data-tool-id="${esc(t.id)}">
            <img src="${esc(t.icon)}" alt="" width="18" height="18">
            <strong>${esc(t.name)}</strong>
            <span class="all-sum">${esc(t.summary)}</span>
            <span class="all-grp">${esc(groupNameById(t.group))}</span>
          </button>
        `
      )
      .join("");

    allToolsList.querySelectorAll(".all-row").forEach((row) => {
      row.addEventListener("click", () => {
        selectTool(row.dataset.toolId, row, { scrollRibbon: true, scrollViewer: true });
      });
    });
  }

  // ---------- Viewer & Media Stage ----------
  function hasMediaEntry(entry) {
    return Boolean(entry && ((entry.video || "").trim() || (entry.file || "").trim()));
  }

  function renderStageMedia(tool, tabKey) {
    if (!tvStage) return;
    const media = tool.media || {};
    const entry = tabKey === "output" ? media.output : media.usage;
    const videoUrl = (entry && entry.video) || (tabKey === "usage" ? tool.video : "") || "";
    const fileUrl = (entry && entry.file) || "";
    const caption = (entry && entry.caption) || "";

    const parsed = parseVideoSource(videoUrl);
    if (parsed.type === "mp4") {
      const posterAttr = fileUrl || tool.poster ? ` poster="${esc(fileUrl || tool.poster)}"` : "";
      tvStage.innerHTML = `<video class="video-player" controls playsinline preload="metadata"${posterAttr}><source src="${esc(parsed.url)}"></video>`;
    } else if (parsed.type === "youtube") {
      const poster = fileUrl || tool.poster;
      const posterImg = poster
        ? `<img class="yt-poster" src="${esc(poster)}" alt="">`
        : `<img src="${esc(tool.icon)}" alt="" width="40" height="40">`;
      tvStage.innerHTML = `
        <button type="button" class="yt-cover" id="yt-play-btn">
          ${posterImg}
          <span class="yt-play">Play walkthrough</span>
        </button>
      `;
      const playBtn = document.getElementById("yt-play-btn");
      if (playBtn) {
        playBtn.addEventListener("click", () => {
          tvStage.innerHTML = `<iframe class="yt-frame" src="https://www.youtube-nocookie.com/embed/${esc(parsed.id)}?autoplay=1&rel=0" title="${esc(tool.name)}" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe>`;
        });
      }
    } else if (fileUrl) {
      tvStage.innerHTML = `<img class="tv-media-img" src="${esc(fileUrl)}" alt="${esc(tool.name)}">`;
    } else {
      tvStage.innerHTML = `
        <div class="video-coming">
          <img src="${esc(tool.icon)}" alt="" width="40" height="40">
          <strong>Video coming</strong>
          <span>${esc(tool.summary)}</span>
        </div>
      `;
    }

    if (tvCaption) {
      tvCaption.hidden = !caption;
      tvCaption.textContent = caption;
    }
  }

  function renderAnnotationsPackList(activeId) {
    if (!tvPacks || !tvPacksList) return;
    const showPacks = activeId === "annotations-launch" || activeId.startsWith("ann-");
    tvPacks.hidden = !showPacks;
    if (!showPacks) return;

    tvPacksList.innerHTML = state.annPacks
      .map((p) => {
        const hasOut = hasMediaEntry(p.media && p.media.output);
        const hasUse = hasMediaEntry(p.media && p.media.usage);
        const isActive = p.id === activeId;
        const dot = hasOut || hasUse ? '<span class="pack-dot" title="Preview available"></span>' : "";
        return `
          <button type="button" class="pack-btn ${isActive ? "is-active" : ""}" data-tool-id="${esc(p.id)}">
            <img src="${esc(p.icon)}" alt="" width="16" height="16">
            <span class="pack-name">${esc(p.name)}</span>
            ${dot}
          </button>
        `;
      })
      .join("");

    tvPacksList.querySelectorAll(".pack-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        selectTool(btn.dataset.toolId, btn, { scrollRibbon: false, scrollViewer: false });
      });
    });
  }

  function getSequenceForTool(toolId) {
    if (toolId.startsWith("ann-")) {
      return state.annPacks.map((t) => t.id);
    }
    if (toolId.startsWith("util-")) {
      return state.utilTools.map((t) => t.id);
    }
    return state.ribbonOrder;
  }

  function selectTool(toolId, triggerEl, opts = {}) {
    const tool = state.toolMap.get(toolId);
    if (!tool || !viewer) return;
    hideTooltip();

    state.selectedId = toolId;
    if (triggerEl) state.lastFocus = triggerEl;

    // Update lit button on ribbon & utility strip
    const highlightId = toolId.startsWith("ann-") ? "annotations-launch" : toolId;
    document.querySelectorAll(".rb-cmd").forEach((btn) => {
      const on = btn.dataset.toolId === highlightId;
      btn.classList.toggle("is-selected", on);
      btn.setAttribute("aria-pressed", on ? "true" : "false");
      if (on && opts.scrollRibbon && rbViewport && rbViewport.contains(btn)) {
        btn.scrollIntoView({ block: "nearest", inline: "center", behavior: reducedQ.matches ? "auto" : "smooth" });
      }
    });

    // Populate viewer header
    if (tvIcon) tvIcon.src = tool.icon;
    if (tvGroup) tvGroup.textContent = `${groupNameById(tool.group)} · ${tool.component}`;
    if (tvTitle) tvTitle.textContent = tool.name;
    if (tvSummary) tvSummary.textContent = tool.summary;

    const seq = getSequenceForTool(toolId);
    const idx = seq.indexOf(toolId);
    if (tvPos) {
      tvPos.textContent = idx >= 0 ? `${idx + 1} / ${seq.length}` : "";
    }

    // Media tabs: show Output only when present; default to Output if usage is empty and output exists
    const m = tool.media || {};
    const hasOutput = hasMediaEntry(m.output);
    const hasUsage = hasMediaEntry(m.usage) || Boolean((tool.video || "").trim());
    if (tabOutput) tabOutput.hidden = !hasOutput;

    const preferredTab = !hasUsage && hasOutput ? "output" : "usage";
    setActiveMediaTab(preferredTab, tool);

    renderAnnotationsPackList(toolId);

    viewer.hidden = false;
    if (window.location.hash !== "#" + toolId) {
      history.replaceState(null, "", "#" + toolId);
    }

    if (opts.scrollViewer) {
      const r = viewer.getBoundingClientRect();
      const barH = siteBar ? siteBar.offsetHeight : 58;
      if (r.top < barH || r.bottom > window.innerHeight) {
        const ribEl = document.getElementById("revit-ribbon");
        const targetEl = ribEl || viewer;
        const targetTop = targetEl.getBoundingClientRect().top + window.scrollY - barH - 10;
        window.scrollTo({ top: Math.max(0, targetTop), behavior: reducedQ.matches ? "auto" : "smooth" });
      }
    }
  }

  function setActiveMediaTab(tabKey, toolObj) {
    const tool = toolObj || state.toolMap.get(state.selectedId);
    if (!tool) return;
    if (tabKey === "output" && !hasMediaEntry(tool.media && tool.media.output)) {
      tabKey = "usage";
    }
    state.activeMediaTab = tabKey;

    if (tabUsage) {
      const on = tabKey === "usage";
      tabUsage.classList.toggle("is-active", on);
      tabUsage.setAttribute("aria-selected", on ? "true" : "false");
    }
    if (tabOutput) {
      const on = tabKey === "output";
      tabOutput.classList.toggle("is-active", on);
      tabOutput.setAttribute("aria-selected", on ? "true" : "false");
    }
    renderStageMedia(tool, tabKey);
  }

  function stepSelectedTool(delta) {
    if (!state.selectedId || !viewer || viewer.hidden) return;
    const seq = getSequenceForTool(state.selectedId);
    if (!seq.length) return;
    const idx = seq.indexOf(state.selectedId);
    const nextIdx = (idx + delta + seq.length) % seq.length;
    const nextId = seq[nextIdx];
    const targetBtn =
      document.querySelector(`.rb-cmd[data-tool-id="${nextId}"]`) ||
      document.querySelector(`.pack-btn[data-tool-id="${nextId}"]`);
    selectTool(nextId, targetBtn, { scrollRibbon: true, scrollViewer: false });
  }

  function closeViewer() {
    if (!viewer || viewer.hidden) return;
    viewer.hidden = true;
    if (tvStage) tvStage.innerHTML = "";
    state.selectedId = null;
    document.querySelectorAll(".rb-cmd.is-selected").forEach((btn) => {
      btn.classList.remove("is-selected");
      btn.setAttribute("aria-pressed", "false");
    });
    if (window.location.hash) {
      history.replaceState(null, "", window.location.pathname + window.location.search);
    }
    if (state.lastFocus && typeof state.lastFocus.focus === "function") {
      state.lastFocus.focus();
    }
  }

  if (tabUsage) tabUsage.addEventListener("click", () => setActiveMediaTab("usage"));
  if (tabOutput) tabOutput.addEventListener("click", () => setActiveMediaTab("output"));
  if (tvPrev) tvPrev.addEventListener("click", () => stepSelectedTool(-1));
  if (tvNext) tvNext.addEventListener("click", () => stepSelectedTool(1));
  if (tvClose) tvClose.addEventListener("click", closeViewer);

  // ---------- Search ----------
  function applySearch() {
    const q = (state.query || "").trim().toLowerCase();
    if (searchClear) searchClear.hidden = !q;

    const allCmds = Array.from(document.querySelectorAll(".rb-cmd"));
    if (!q) {
      allCmds.forEach((btn) => btn.classList.remove("is-match", "is-dim"));
      if (searchMatches) {
        searchMatches.hidden = true;
        searchMatches.innerHTML = "";
      }
      return;
    }

    const hits = state.tools.filter((t) => {
      const grp = groupNameById(t.group).toLowerCase();
      return (
        t.name.toLowerCase().includes(q) ||
        t.summary.toLowerCase().includes(q) ||
        grp.includes(q) ||
        t.component.toLowerCase().includes(q)
      );
    });

    const hitSet = new Set(hits.map((t) => t.id));
    const annMatched = hits.some((t) => t.id.startsWith("ann-"));

    allCmds.forEach((btn) => {
      const id = btn.dataset.toolId;
      const isHit = hitSet.has(id) || (id === "annotations-launch" && annMatched);
      btn.classList.toggle("is-match", isHit);
      btn.classList.toggle("is-dim", !isHit);
    });

    if (searchMatches) {
      searchMatches.hidden = false;
      if (!hits.length) {
        searchMatches.innerHTML = `<span class="sm-count">0 matches for "${esc(state.query.trim())}"</span>`;
      } else {
        const shown = hits.slice(0, 12);
        const chips = shown
          .map(
            (t) => `
              <button type="button" class="sm-chip" data-tool-id="${esc(t.id)}">
                <img src="${esc(t.icon)}" alt="" width="14" height="14">
                <span>${esc(t.name)}</span>
              </button>
            `
          )
          .join("");
        const more = hits.length > shown.length ? `<span class="sm-count">+${hits.length - shown.length} more</span>` : "";
        searchMatches.innerHTML = `<span class="sm-count">${hits.length} ${hits.length === 1 ? "match" : "matches"}</span>${chips}${more}`;
        searchMatches.querySelectorAll(".sm-chip").forEach((chip) => {
          chip.addEventListener("click", () => {
            selectTool(chip.dataset.toolId, chip, { scrollRibbon: true, scrollViewer: true });
          });
        });
      }
    }
  }

  if (searchInput) {
    searchInput.addEventListener("input", () => {
      state.query = searchInput.value;
      applySearch();
    });
  }
  if (searchClear) {
    searchClear.addEventListener("click", () => {
      state.query = "";
      if (searchInput) searchInput.value = "";
      applySearch();
      if (searchInput) searchInput.focus();
    });
  }

  // ---------- Release Notes Modal ----------
  const notesModal = document.getElementById("notes-modal");
  const notesClose = document.getElementById("notes-close");
  const notesPre = document.getElementById("notes-pre");
  const notesSub = document.getElementById("notes-sub");
  const openNotesBtn = document.getElementById("open-notes");

  function openNotesModal(triggerEl) {
    if (!notesModal) return;
    state.lastFocus = triggerEl || document.activeElement;
    const d = state.latest;
    if (notesSub) notesSub.textContent = d ? `Version ${d.site_version || d.version || "1.2.0"} · ${d.site_tag || d.tag || ""}` : "STARLIT Release Notes";
    if (notesPre) notesPre.textContent = (d && (d.site_notes || d.notes)) ? (d.site_notes || d.notes) : "Release notes are loaded from latest.json.";
    notesModal.hidden = false;
    if (notesClose) notesClose.focus();
  }

  function closeNotesModal() {
    if (!notesModal || notesModal.hidden) return;
    notesModal.hidden = true;
    if (state.lastFocus && typeof state.lastFocus.focus === "function") {
      state.lastFocus.focus();
    }
  }

  if (openNotesBtn) openNotesBtn.addEventListener("click", () => openNotesModal(openNotesBtn));
  if (notesClose) notesClose.addEventListener("click", closeNotesModal);
  if (notesModal) {
    notesModal.addEventListener("click", (e) => {
      if (e.target === notesModal) closeNotesModal();
    });
  }

  // ---------- Global Keyboard Shortcuts ----------
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if (notesModal && !notesModal.hidden) {
        closeNotesModal();
        return;
      }
      closeViewer();
      return;
    }

    const activeTag = document.activeElement ? document.activeElement.tagName : "";
    if (activeTag === "INPUT" || activeTag === "TEXTAREA") return;
    if (notesModal && !notesModal.hidden) return;

    if (viewer && !viewer.hidden) {
      if (e.key === "ArrowRight") {
        e.preventDefault();
        stepSelectedTool(1);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        stepSelectedTool(-1);
      }
    }
  });

  // ---------- Load Tools & Boot ----------
  async function loadTools() {
    try {
      const res = await fetch("tools.json?t=" + Date.now(), { cache: "no-store" });
      if (!res.ok) throw new Error("Failed to load tools.json");
      const data = await res.json();

      state.groups = Array.isArray(data.groups) ? data.groups : [];
      state.ribbon = Array.isArray(data.ribbon) ? data.ribbon : [];
      state.tools = Array.isArray(data.tools) ? data.tools : [];
      state.toolMap = new Map(state.tools.map((t) => [t.id, t]));
      state.annPacks = state.tools.filter((t) => t.component === "ANNOTATIONS pane");
      state.utilTools = state.tools.filter((t) => t.component === "STARLIT UTILITY");

      renderRibbon();
      renderUtilityStrip();
      renderAllToolsList();

      const hashId = (window.location.hash || "").replace(/^#/, "");
      if (hashId && state.toolMap.has(hashId)) {
        const btn = document.querySelector(`.rb-cmd[data-tool-id="${hashId}"]`);
        selectTool(hashId, btn, { scrollRibbon: true, scrollViewer: true });
      }
    } catch (_) {
      if (rbPanels) {
        rbPanels.innerHTML = '<div style="padding:18px;color:var(--muted)">Could not load tools.json.</div>';
      }
    }
  }

  loadLatest();
  loadTools();
})();
