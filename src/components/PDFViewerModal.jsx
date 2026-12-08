import { useState, useEffect, useCallback, useRef } from "react";
import { Modal, IconButton, Box, Backdrop, Typography, Menu, MenuItem, useMediaQuery } from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import DownloadIcon from "@mui/icons-material/Download";
import ZoomInIcon from "@mui/icons-material/ZoomIn";
import ZoomOutIcon from "@mui/icons-material/ZoomOut";
import FitScreenIcon from "@mui/icons-material/FitScreen";
import RotateRightIcon from "@mui/icons-material/RotateRight";
import ArrowDropDownIcon from "@mui/icons-material/ArrowDropDown";
import MenuIcon from "@mui/icons-material/Menu";
import { isBase64DataUrl } from "../utils/fileType";
import * as pdfjsLib from "pdfjs-dist";
import pdfjsWorker from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { silenceWarn } from "../utils/silentWarn";

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorker;

const ZOOM_PRESETS = [
  { label: "Fit width", value: null },
  { label: "50%", value: 0.5 },
  { label: "75%", value: 0.75 },
  { label: "100%", value: 1 },
  { label: "125%", value: 1.25 },
  { label: "150%", value: 1.5 },
  { label: "200%", value: 2 },
];

const THUMB_WIDTH = 150;

const base64ToUint8Array = (base64) => {
  const stripped = base64.replace(/\s/g, "");
  const binaryString = atob(stripped);
  const bytes = new Uint8Array(binaryString.length);
  for (let i = 0; i < binaryString.length; i++) bytes[i] = binaryString.charCodeAt(i);
  return bytes;
};

const PDFViewerModal = ({ pdfUrl, isOpen, onClose, showDownload, filename = "document.pdf", title }) => {
  const isDesktop = useMediaQuery("(min-width:900px)");
  const [numPages, setNumPages] = useState(0);
  const [visiblePage, setVisiblePage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [zoom, setZoom] = useState(null);
  const [rotation, setRotation] = useState(0);
  const [displayZoom, setDisplayZoom] = useState("Fit");
  const [anchorEl, setAnchorEl] = useState(null);
  const [thumbnails, setThumbnails] = useState([]);
  const [overviewOpen, setOverviewOpen] = useState(true);
  const [downloading, setDownloading] = useState(false);
  const pdfRef = useRef(null);
  const containerRef = useRef(null);
  const pagesContainerRef = useRef(null);
  const renderTaskRef = useRef(null);
  const fitScaleRef = useRef(1);
  const obRef = useRef(null);
  const roRef = useRef(null);
  const renderingRef = useRef(false);
  const renderDirtyRef = useRef(false);

  const handleDownload = useCallback(async () => {
    if (!pdfUrl || downloading) return;
    setDownloading(true);
    // Sanitize: basename only, no path separators/quotes, capped, .pdf enforced.
    const safeName = (() => {
      const base = String(filename || "document.pdf")
        .split(/[/\\]/).pop()
        .replace(/["':<>|?*]/g, "")
        .split("")
        .filter((ch) => ch >= " " && ch !== "")
        .join("")
        .trim()
        .slice(0, 100) || "document.pdf";
      return /\.pdf$/i.test(base) ? base : `${base}.pdf`;
    })();
    let objectUrl = null;
    try {
      if (isBase64DataUrl(pdfUrl)) {
        const base64 = pdfUrl.split(",")[1];
        const byteCharacters = atob(base64);
        const byteNumbers = new Array(byteCharacters.length);
        for (let i = 0; i < byteCharacters.length; i++) byteNumbers[i] = byteCharacters.charCodeAt(i);
        const byteArray = new Uint8Array(byteNumbers);
        objectUrl = URL.createObjectURL(new Blob([byteArray], { type: "application/pdf" }));
      } else {
        // The `download` attribute is ignored on cross-origin URLs, so a plain
        // anchor navigates instead of downloading. Fetch to a blob first —
        // Supabase storage serves CORS `*`, so this works for hosted CVs.
        const res = await fetch(pdfUrl);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        objectUrl = URL.createObjectURL(await res.blob());
      }
      const a = document.createElement("a");
      a.href = objectUrl;
      a.download = safeName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(objectUrl), 4000);
    } catch (e) {
      if (objectUrl) { try { URL.revokeObjectURL(objectUrl); } catch { /* noop */ } }
      console.error("Download failed, opening in new tab:", e?.message || e);
      window.open(pdfUrl, "_blank", "noopener");
    } finally {
      setDownloading(false);
    }
  }, [pdfUrl, filename, downloading]);

  const renderThumbnails = useCallback(async (pdf) => {
    if (!pdf) return;
    const imgs = [];
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const viewport = page.getViewport({ scale: 1 });
      const scale = THUMB_WIDTH / viewport.width;
      const thumbViewport = page.getViewport({ scale });
      const canvas = document.createElement("canvas");
      canvas.width = thumbViewport.width;
      canvas.height = thumbViewport.height;
      const ctx = canvas.getContext("2d");
      const restoreWarn = silenceWarn();
      try {
        await page.render({ canvasContext: ctx, viewport: thumbViewport }).promise;
      } finally {
        restoreWarn();
      }
      imgs.push(canvas.toDataURL("image/jpeg", 0.6));
    }
    setThumbnails(imgs);
  }, []);

  useEffect(() => {
    if (!isOpen || !pdfUrl) return;
    let cancelled = false;
    setLoading(true);
    setNumPages(0);
    setVisiblePage(1);
    pdfRef.current = null;
    setZoom(null);
    setRotation(0);
    setDisplayZoom("Fit");
    setThumbnails([]);

    const loadPdf = async () => {
      const restoreWarn = silenceWarn();
      try {
        const src = isBase64DataUrl(pdfUrl)
          ? { data: base64ToUint8Array(pdfUrl.split(",")[1]) }
          : { url: pdfUrl };
        const pdf = await pdfjsLib.getDocument({ ...src, verbosity: pdfjsLib.VerbosityLevel.ERRORS }).promise;
        if (cancelled) return;
        pdfRef.current = pdf;
        setNumPages(pdf.numPages);
        renderThumbnails(pdf);
      } catch (err) {
        if (!cancelled) console.error("PDF load failed:", err);
      } finally {
        if (!cancelled) setLoading(false);
        restoreWarn();
      }
    };
    loadPdf();
    return () => { cancelled = true; };
  }, [pdfUrl, isOpen, renderThumbnails]);

  const renderAllPages = useCallback(async () => {
    if (renderingRef.current) { renderDirtyRef.current = true; return; }
    const pdf = pdfRef.current;
    const container = pagesContainerRef.current;
    if (!pdf || !container) return;

    renderingRef.current = true;

    if (renderTaskRef.current) {
      try { await renderTaskRef.current.cancel(); } catch { /* already cancelled */ }
    }

    const containerWidth = container.clientWidth || 800;
    const existing = container.querySelectorAll("[data-page]");
    // ponytail: render only visible ±1, full render when zoom/rotation changes via fast path
    const lo = Math.max(1, visiblePage - 1);
    const hi = Math.min(pdf.numPages, visiblePage + 1);

    try {
      if (existing.length === pdf.numPages) {
        for (const wrapper of existing) {
          const pageNum = Number(wrapper.dataset.page);
          if (pageNum < lo || pageNum > hi) continue;
          const page = await pdf.getPage(pageNum);
          const canvas = wrapper.querySelector("canvas");
          if (!canvas) continue;

          const unscaled = page.getViewport({ scale: 1, rotation });
          const fitScale = containerWidth / unscaled.width;
          if (pageNum === 1) fitScaleRef.current = fitScale;
          const s = zoom !== null ? zoom : fitScale;
          const viewport = page.getViewport({ scale: s, rotation });

          const ctx = canvas.getContext("2d");
          const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
          canvas.width = viewport.width * dpr;
          canvas.height = viewport.height * dpr;
          canvas.style.width = `${viewport.width}px`;
          canvas.style.height = `${viewport.height}px`;
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

          const restoreWarn = silenceWarn();
          try {
            await page.render({ canvasContext: ctx, viewport }).promise;
          } finally {
            restoreWarn();
          }
        }
      } else {
        if (obRef.current) { obRef.current.disconnect(); obRef.current = null; }
        container.innerHTML = "";

        for (let i = 1; i <= pdf.numPages; i++) {
          const page = await pdf.getPage(i);

          const wrapper = document.createElement("div");
          wrapper.style.cssText = "display:flex;flex-direction:column;align-items:center;padding-bottom:16px;width:100%;";
          wrapper.dataset.page = i;

          const canvas = document.createElement("canvas");
          wrapper.appendChild(canvas);
          container.appendChild(wrapper);

          const unscaled = page.getViewport({ scale: 1, rotation });
          const fitScale = containerWidth / unscaled.width;
          if (i === 1) fitScaleRef.current = fitScale;
          const s = zoom !== null ? zoom : fitScale;
          const viewport = page.getViewport({ scale: s, rotation });

          const ctx = canvas.getContext("2d");
          const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
          canvas.width = viewport.width * dpr;
          canvas.height = viewport.height * dpr;
          canvas.style.width = `${viewport.width}px`;
          canvas.style.height = `${viewport.height}px`;
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

          if (i < lo || i > hi) continue;
          const restoreWarn = silenceWarn();
          try {
            await page.render({ canvasContext: ctx, viewport }).promise;
          } finally {
            restoreWarn();
          }
        }
      }

      if (obRef.current) obRef.current.disconnect();
      const pageEls = container.querySelectorAll("[data-page]");
      obRef.current = new IntersectionObserver(
        (entries) => {
          let maxRatio = 0;
          let best = 0;
          for (const entry of entries) {
            if (entry.intersectionRatio > maxRatio) {
              maxRatio = entry.intersectionRatio;
              best = Number(entry.target.dataset.page);
            }
          }
          if (best) setVisiblePage(best);
        },
        { threshold: [0, 0.25, 0.5, 0.75, 1] }
      );
      for (const el of pageEls) obRef.current.observe(el);

      setDisplayZoom(zoom !== null ? Math.round((zoom !== null ? zoom : fitScaleRef.current) * 100) + "%" : "Fit");
    } catch (err) {
      if (err?.name !== "RenderingCancelledException") console.error("PDF render failed:", err);
    } finally {
      renderingRef.current = false;
      if (renderDirtyRef.current) {
        renderDirtyRef.current = false;
        renderAllPages();
      }
    }
  }, [zoom, rotation, visiblePage]);

  useEffect(() => {
    if (!isOpen || loading || !pdfRef.current) return;
    renderAllPages();
  }, [visiblePage, isOpen, loading, renderAllPages]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || !pdfRef.current || loading) return;

    const ro = new ResizeObserver(() => {
      if (!pdfRef.current) return;
      if (renderingRef.current) {
        renderDirtyRef.current = true;
        return;
      }
      renderAllPages();
    });
    ro.observe(container);
    roRef.current = ro;

    return () => { ro.disconnect(); roRef.current = null; };
  }, [renderAllPages, loading]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA") return;
      if (e.key === "Escape") { onClose(); return; }
      if (e.key === "=" || e.key === "+") { e.preventDefault(); handleZoomIn(); return; }
      if (e.key === "-") { e.preventDefault(); handleZoomOut(); return; }
      if (e.key === "0" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); setZoom(null); return; }
      if (e.key === "r" || e.key === "R") { setRotation(r => (r + 90) % 360); return; }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    document.body.style.overflow = isOpen ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [isOpen]);

  useEffect(() => {
    if (isOpen) return;
    try { pdfRef.current?.destroy?.(); } catch { /* already destroyed */ }
    pdfRef.current = null;
    try { if (pagesContainerRef.current) pagesContainerRef.current.innerHTML = ""; } catch { /* noop */ }
    try { if (obRef.current) obRef.current.disconnect(); } catch { /* noop */ }
    obRef.current = null;
    try { if (roRef.current) roRef.current.disconnect(); } catch { /* noop */ }
    roRef.current = null;
  }, [isOpen]);

  useEffect(() => {
    const pagesEl = pagesContainerRef.current;
    return () => {
      try { pdfRef.current?.destroy?.(); } catch { /* already destroyed */ }
      pdfRef.current = null;
      try { if (pagesEl) pagesEl.innerHTML = ""; } catch { /* noop */ }
      try { if (obRef.current) obRef.current.disconnect(); } catch { /* noop */ }
      try { if (roRef.current) roRef.current.disconnect(); } catch { /* noop */ }
    };
  }, []);

  const scrollToPage = (pageNum) => {
    const container = pagesContainerRef.current;
    if (!container) return;
    const el = container.querySelector(`[data-page="${pageNum}"]`);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const handleZoomIn = () => setZoom(prev => {
    const base = prev ?? fitScaleRef.current;
    return Math.min(10, base * 1.25);
  });

  const handleZoomOut = () => setZoom(prev => {
    const base = prev ?? fitScaleRef.current;
    return Math.max(0.1, base / 1.25);
  });

  const handleZoomPreset = (value) => {
    setZoom(value);
    setAnchorEl(null);
  };

  return (
    <Modal
      open={isOpen}
      onClose={onClose}
      aria-labelledby="pdf-viewer-modal-title"
      BackdropComponent={Backdrop}
      slotProps={{
        backdrop: {
          timeout: 300,
          sx: { backgroundColor: "rgba(0, 0, 0, 0.9)", backdropFilter: "blur(5px)" },
        },
      }}
      sx={{
        display: "flex", alignItems: "center", justifyContent: "center", margin: 0, padding: 0,
        "& .MuiBackdrop-root": { backgroundColor: "rgba(0, 0, 0, 0.9)" },
      }}
    >
      <Box
        sx={{
          position: "relative", width: "95vw", height: "95dvh", maxWidth: "100%", maxHeight: "100%",
          bgcolor: "var(--elevated)", borderRadius: 2, overflow: "hidden", display: "flex", flexDirection: "column",
        }}
      >
        <Box
          sx={{
            display: "flex", alignItems: "center", justifyContent: "space-between",
            px: 3, py: 2, bgcolor: "var(--surface)",
            borderBottom: "1px solid var(--edge)", shrink: 0,
          }}
        >
          <Typography id="pdf-viewer-modal-title" variant="h6" sx={{ color: "var(--primary)", fontWeight: 600 }} noWrap>
            {title || "PDF Viewer"}
          </Typography>
          <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
            {showDownload && (
              <IconButton onClick={handleDownload} title={downloading ? "Downloading..." : "Download PDF"} aria-label={downloading ? "Downloading" : "Download PDF"} disabled={downloading}
                sx={{ color: "var(--primary)", bgcolor: "var(--soft-strong)", "&:hover": { bgcolor: "var(--edge-strong)" }, opacity: downloading ? 0.5 : 1 }} size="large"
              ><DownloadIcon /></IconButton>
            )}
            <IconButton onClick={onClose} aria-label="Close PDF viewer"
              sx={{ color: "var(--primary)", bgcolor: "var(--soft-strong)", "&:hover": { bgcolor: "var(--edge-strong)" } }} size="large"
            ><CloseIcon /></IconButton>
          </Box>
        </Box>

        <Box sx={{ display: "flex", flex: 1, overflow: "hidden", position: "relative" }}>
          {isDesktop && !overviewOpen && thumbnails.length > 0 && (
            <IconButton
              size="small"
              onClick={() => setOverviewOpen(true)}
              title="Show overview" aria-label="Show page overview"
              sx={{
                position: "absolute", top: 8, left: 8, zIndex: 10,
                color: "var(--primary)", bgcolor: "var(--elevated)",
                "&:hover": { bgcolor: "var(--soft-strong)" },
              }}
            ><MenuIcon fontSize="small" /></IconButton>
          )}
          {isDesktop && overviewOpen && thumbnails.length > 0 && (
            <Box
              sx={{
                width: 180, shrink: 0, overflow: "auto", bgcolor: "var(--surface)",
                borderRight: "1px solid var(--edge)",
                display: "flex", flexDirection: "column", alignItems: "center", gap: 1, py: 2, px: 1, position: "relative",
              }}
            >
              <IconButton
                size="small"
                onClick={() => setOverviewOpen(false)}
                title="Hide overview" aria-label="Hide page overview"
                sx={{
                  position: "sticky", top: 0, zIndex: 1, alignSelf: "flex-start", mb: 0.5,
                  color: "var(--primary)", bgcolor: "var(--elevated)", "&:hover": { bgcolor: "var(--soft-strong)" },
                }}
              ><MenuIcon fontSize="small" /></IconButton>
              {thumbnails.map((src, i) => (
                <Box
                  key={i}
                  role="button"
                  tabIndex={0}
                  aria-label={`Go to page ${i + 1}`}
                  aria-current={visiblePage === i + 1 ? "page" : undefined}
                  onClick={() => scrollToPage(i + 1)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      scrollToPage(i + 1);
                    }
                  }}
                  sx={{
                    width: "100%", cursor: "pointer", borderRadius: 1, overflow: "hidden",
                    border: visiblePage === i + 1 ? "2px solid var(--primary)" : "2px solid transparent",
                    opacity: visiblePage === i + 1 ? 1 : 0.55,
                    transition: "all 0.2s",
                    "&:hover": { opacity: 1, borderColor: visiblePage === i + 1 ? "var(--primary)" : "var(--edge-strong)" },
                  }}
                >
                  <img src={src} alt="" style={{ width: "100%", display: "block" }} />
                  <Typography sx={{ textAlign: "center", fontSize: 11, color: "var(--secondary)", py: 0.3 }}>
                    {i + 1}
                  </Typography>
                </Box>
              ))}
            </Box>
          )}

          <Box
            ref={containerRef}
            sx={{ flex: 1, overflow: "auto", bgcolor: "var(--sidebar)" }}
          >
            {loading ? (
              <Box sx={{ display: "flex", alignItems: "center", justifyContent: "center", height: "100%" }}>
                <Typography sx={{ color: "var(--secondary)" }}>Loading PDF...</Typography>
              </Box>
            ) : numPages === 0 ? (
              <Box sx={{ display: "flex", alignItems: "center", justifyContent: "center", height: "100%" }}>
                <Typography sx={{ color: "var(--secondary)" }}>Failed to load PDF</Typography>
              </Box>
            ) : (
              <Box
                ref={pagesContainerRef}
                sx={{ display: "flex", flexDirection: "column", alignItems: "center", py: 2 }}
              />
            )}
          </Box>
        </Box>

        <Box
          sx={{
            display: "flex", alignItems: "center", justifyContent: "space-between",
            px: 3, py: 1, bgcolor: "var(--surface)",
            borderTop: "1px solid var(--edge)",
          }}
        >
          <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
            <IconButton size="small" onClick={handleZoomOut} title="Zoom Out (Ctrl+-)" aria-label="Zoom out"
              sx={{ color: "var(--primary)", "&:hover": { bgcolor: "var(--soft-strong)" } }}
            ><ZoomOutIcon fontSize="small" /></IconButton>

            <Box
              component="button"
              type="button"
              aria-haspopup="true"
              aria-expanded={Boolean(anchorEl)}
              aria-label="Zoom level menu"
              onClick={(e) => setAnchorEl(e.currentTarget)}
              sx={{
                display: "flex", alignItems: "center", gap: 0.3, cursor: "pointer",
                color: "var(--primary)", fontSize: 13, minWidth: 40, textAlign: "center", px: 1, py: 0.3, borderRadius: 1,
                "&:hover": { bgcolor: "var(--soft-strong)", color: "var(--primary)" },
              }}
            >
              <span>{displayZoom}</span>
              <ArrowDropDownIcon sx={{ fontSize: 16, opacity: 0.7 }} />
            </Box>
            <Menu
              anchorEl={anchorEl}
              open={Boolean(anchorEl)}
              onClose={() => setAnchorEl(null)}
              PaperProps={{
                sx: { bgcolor: "var(--elevated)", border: "1px solid var(--edge)", mt: 0.5 },
              }}
            >
              {ZOOM_PRESETS.map((p) => (
                <MenuItem
                  key={p.label}
                  onClick={() => handleZoomPreset(p.value)}
                  selected={zoom === p.value}
                  sx={{ color: "var(--primary)", fontSize: 13, "&:hover": { bgcolor: "var(--soft-strong)" } }}
                >{p.label}</MenuItem>
              ))}
            </Menu>

            <IconButton size="small" onClick={handleZoomIn} title="Zoom In (Ctrl++)" aria-label="Zoom in"
              sx={{ color: "var(--primary)", "&:hover": { bgcolor: "var(--soft-strong)" } }}
            ><ZoomInIcon fontSize="small" /></IconButton>
            <IconButton size="small" onClick={() => setZoom(null)} title="Fit width (Ctrl+0)" aria-label="Fit width"
              sx={{ color: "var(--primary)", "&:hover": { bgcolor: "var(--soft-strong)" }, ml: 0.5 }}
            ><FitScreenIcon fontSize="small" /></IconButton>
            <IconButton size="small" onClick={() => setRotation(r => (r + 90) % 360)} title="Rotate (R)" aria-label="Rotate right"
              sx={{ color: "var(--primary)", "&:hover": { bgcolor: "var(--soft-strong)" }, ml: 0.5 }}
            ><RotateRightIcon fontSize="small" /></IconButton>
          </Box>

          <Typography sx={{ color: "var(--primary)", fontSize: 14 }}>
            Page {visiblePage} of {numPages > 0 ? numPages : "…"}
          </Typography>
        </Box>
      </Box>
    </Modal>
  );
};

export default PDFViewerModal;
