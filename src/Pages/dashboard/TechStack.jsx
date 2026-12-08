import { useEffect, useId, useState } from "react";
import { getSupabase } from "../../supabase";
import { validateImageFile, validateSvgFile, removeImageByUrl } from "../../services/storage.js";
import { uploadSanitizedSvg, isSvgFile } from "../../services/svgUpload.js";
import { toStorageKey } from "../../utils/storageKey";
import { notifyPortfolioChanged } from "../../utils/realtimeSync";
import {
  Plus,
  Trash2,
  Upload,
  Boxes,
  X,
  ImageIcon,
  Pencil,
} from "lucide-react";
import Swal from 'sweetalert2';

const Card = ({ children, className = "" }) => (
  <div className={`relative ${className}`}>
    <div className="relative bg-surface border border-edge rounded-2xl h-full">
      {children}
    </div>
  </div>
);

const InputField = ({
  label,
  value,
  onChange,
  placeholder,
  type = "text",
  required = false,
}) => {
  const id = useId();
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="text-xs text-secondary uppercase tracking-wider font-medium">
        {label}
      </label>
      <input
        id={id}
        type={type}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        required={required}
        className="min-h-11 w-full bg-soft border border-edge rounded-xl px-4 py-2.5 text-primary placeholder-muted text-sm outline-none focus:border-edge-strong focus:ring-1 focus:ring-edge-strong transition-all"
      />
    </div>
  );
};

const SkeletonCard = () => (
  <div className="relative">
    <div className="relative bg-surface border border-edge rounded-2xl p-4 flex flex-col items-center gap-3">
      <div className="w-20 h-20 bg-soft animate-pulse rounded-2xl" />
      <div className="h-4 bg-soft animate-pulse rounded-lg w-2/3" />
      <div className="h-3 bg-soft animate-pulse rounded-lg w-1/3" />
      <div className="flex gap-2 mt-1 w-full justify-center">
        <div className="w-7 h-7 bg-soft animate-pulse rounded-lg" />
        <div className="w-16 h-7 bg-soft animate-pulse rounded-lg" />
      </div>
    </div>
  </div>
);

const TechStackCard = ({ item, onDelete, onEdit }) => {
  const [imgLoaded, setImgLoaded] = useState(false);

  return (
    <Card>
      <div className="p-5 flex flex-col items-center text-center h-full">
        <div className="w-20 h-20 rounded-2xl mb-4 border border-edge overflow-hidden bg-soft flex items-center justify-center">
          {item.icon ? (
            <>
              {!imgLoaded && (
                <div className="w-full h-full animate-pulse bg-soft absolute" />
              )}
              <img
                src={item.icon}
                width={80}
                height={80}
                alt={item.name}
                onLoad={() => setImgLoaded(true)}
                className={`w-full h-full object-contain p-2 transition-opacity duration-300 ${
                  imgLoaded ? "opacity-100" : "opacity-0"
                }`}
              />
            </>
          ) : (
            <Boxes className="w-8 h-8 text-faint" />
          )}
        </div>
        <h3 className="font-semibold text-primary text-sm mb-1">{item.name}</h3>
        <p className="text-muted text-xs">Order: {item.display_order}</p>
        <div className="flex gap-2 mt-auto pt-3">
          <button
            onClick={() => onEdit(item)}
            className="flex items-center gap-1.5 min-h-11 px-3 py-2.5 rounded-lg border border-edge-strong text-primary hover:bg-soft-strong text-xs transition-colors"
          >
            <Pencil className="w-3 h-3" /> Edit
          </button>
          <button
            onClick={() => onDelete(item.id)}
            className="flex items-center gap-1.5 min-h-11 px-3 py-2.5 rounded-lg border border-red-500/20 text-red-400 hover:bg-red-500/10 text-xs transition-colors"
          >
            <Trash2 className="w-3 h-3" /> Delete
          </button>
        </div>
      </div>
    </Card>
  );
};

const Modal = ({ title, onClose, children }) => {
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6" role="dialog" aria-modal="true" aria-label={title}>
      <div
        className="absolute inset-0 bg-black/60 backdrop-blur-sm"
        onClick={onClose}
      />
      <div
        className="relative z-10 w-full max-w-lg flex flex-col"
        style={{ maxHeight: "calc(100dvh - 24px)" }}
      >
        <div className="relative bg-elevated border border-edge rounded-2xl flex flex-col overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-edge shrink-0">
            <h2 className="text-base font-semibold text-primary">{title}</h2>
            <button
              autoFocus
              type="button"
              onClick={onClose}
              aria-label="Close dialog"
              className="flex h-11 w-11 items-center justify-center rounded-lg text-muted hover:text-primary transition-colors"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>
          <div className="overflow-y-auto flex-1">{children}</div>
        </div>
      </div>
    </div>
  );
};

const TechStackForm = ({
  initial,
  onSubmit,
  onCancel,
  submitLabel = "Save",
  uploading,
}) => {
  const [form, setForm] = useState({
    Name: initial?.name || "",
    DisplayOrder: initial?.display_order ?? "",
  });
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(initial?.icon || null);

  useEffect(() => () => { if (preview && preview.startsWith("blob:")) URL.revokeObjectURL(preview); }, [preview]);

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const handleFileChange = (e) => {
    const f = e.target.files[0];
    if (!f) return;
    if (preview && preview.startsWith("blob:")) URL.revokeObjectURL(preview);
    setFile(f);
    setPreview(URL.createObjectURL(f));
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit(form, file);
      }}
      className="p-5 sm:p-6 space-y-4"
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="sm:col-span-2">
          <InputField
            label="Name"
            value={form.Name}
            onChange={set("Name")}
            placeholder="e.g. ReactJS"
            required
          />
        </div>
        <InputField
          label="Display Order"
          value={form.DisplayOrder}
          onChange={set("DisplayOrder")}
          placeholder="e.g. 1"
          type="number"
        />
        <div className="sm:col-span-2 space-y-1.5">
          <label className="text-xs text-secondary uppercase tracking-wider font-medium">
            Icon
          </label>
          <label className="flex items-center gap-4 w-full bg-soft border border-dashed border-edge-strong rounded-xl px-4 py-4 cursor-pointer hover:border-edge-strong hover:bg-soft transition-all">
            {preview ? (
              <img
                src={preview}
                className="h-16 w-16 object-contain rounded-lg border border-edge bg-soft p-1"
                alt="preview"
              />
            ) : (
              <div className="w-16 h-16 rounded-lg bg-soft flex items-center justify-center border border-edge">
                <ImageIcon className="w-5 h-5 text-faint" />
              </div>
            )}
            <div>
              <p className="text-sm text-primary">
                {preview ? "Change icon" : "Click to upload icon"}
              </p>
              <p className="text-xs text-faint mt-0.5">
                SVG, PNG, WEBP recommended
              </p>
            </div>
            <input
              type="file"
              accept="image/*"
              onChange={handleFileChange}
              className="hidden"
            />
          </label>
        </div>
      </div>

      <div className="flex justify-end gap-2 pt-1">
        <button
          type="button"
          onClick={onCancel}
          className="min-h-11 px-4 py-2.5 rounded-xl border border-edge text-secondary hover:text-primary text-sm transition-colors"
        >
          Cancel
        </button>
        <button type="submit" disabled={uploading} className="relative group/s">
          <div className="relative flex min-h-11 items-center gap-2 px-5 py-2.5 bg-invert text-invert-text rounded-xl hover:bg-invert-hover transition-colors">
            {uploading ? (
              <div className="w-4 h-4 border-2 border-black/20 border-t-black rounded-full animate-spin" />
            ) : (
              <Upload className="w-4 h-4" />
            )}
            <span className="text-sm font-medium">
              {uploading ? "Saving..." : submitLabel}
            </span>
          </div>
        </button>
      </div>
    </form>
  );
};

// Dedicated admin key: "tech_stacks" belongs to the public tab cache.
const CACHE_KEY = "dashboard_tech_stacks_v2";
const CACHE_TTL = 300000;
const MAX_CACHE_BYTES = 100 * 1024;
const ICON_BUCKET = "project-images";

const readCachedItems = () => {
  try {
    const raw = localStorage.getItem(CACHE_KEY) || localStorage.getItem("dashboard_tech_stacks") || localStorage.getItem("tech_stacks");
    if (!raw) return null;
    const p = JSON.parse(raw);
    const data = Array.isArray(p) ? p : p.data;
    if (!Array.isArray(data) || data.length === 0) return null;
    const ts = Array.isArray(p)
      ? Number(localStorage.getItem("dashboard_tech_stacks_ts")) || 0
      : p.timestamp || 0;
    return { data, fresh: Date.now() - ts < CACHE_TTL };
  } catch {
    return null;
  }
};

const saveCache = (rows) => {
  if (rows.length === 0) return;
  const payload = JSON.stringify({ data: rows, timestamp: Date.now() });
  if (payload.length > MAX_CACHE_BYTES) return;
  for (let i = 0; i < 2; i++) {
    try {
      localStorage.setItem(CACHE_KEY, payload);
      return;
    } catch {
      if (i === 0) localStorage.removeItem(CACHE_KEY);
    }
  }
};

export default function TechStack() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [showCreate, setShowCreate] = useState(false);
  const [editItem, setEditItem] = useState(null);
  const [uploading, setUploading] = useState(false);

  const fetchItems = async (force = false) => {
    const cached = readCachedItems();
    if (!force && cached?.fresh) {
      setItems(cached.data);
      setLoading(false);
      return;
    }
    if (!force && cached) setItems(cached.data);
    setLoading(!cached);
    const sb = getSupabase();
    if (!sb) {
      setLoading(false);
      if (!cached) setError("Supabase not configured.");
      return;
    }
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 15000);
    try {
      const { data, error } = await sb
        .from("tech_stacks")
        .select("id,name,icon,display_order")
        .order("display_order", { ascending: true });
      clearTimeout(timer);
      if (error) throw error;
      const rows = data || [];
      setItems(rows);
      setLoading(false);
      setError(null);
      saveCache(rows);
    } catch (err) {
      clearTimeout(timer);
      console.error("[TechStack] fetch failed:", err?.message || err);
      setLoading(false);
      if (!cached) setError(err?.message || "Failed to load tech stacks");
    }
  };

  useEffect(() => {
    const cached = readCachedItems();
    if (cached) {
      setItems(cached.data);
      setLoading(false);
    }
    fetchItems();
  }, []);

  const uploadIcon = async (f) => {
    // SVG is sanitized locally, then stored (never the raw upload).
    if (isSvgFile(f)) return uploadSanitizedSvg(f);
    const sb = getSupabase();
    if (!sb) throw new Error("Supabase not configured.");
    const fileName = toStorageKey('tech', f.name, 'png');
    const { error: upErr } = await sb.storage.from(ICON_BUCKET).upload(fileName, f);
    if (upErr) throw upErr;
    const { data } = sb.storage.from(ICON_BUCKET).getPublicUrl(fileName);
    return data.publicUrl;
  };

  const clampOrder = (v) => {
    const n = parseInt(v, 10);
    return Number.isFinite(n) ? Math.max(0, n) : 0;
  };

  const makeRoomForOrder = async (order, excludeId = null) => {
    const sb = getSupabase();
    if (!sb) return;
    const { data: conflicts } = await sb
      .from("tech_stacks")
      .select("id, display_order")
      .gte("display_order", order)
      .order("display_order", { ascending: false });
    if (!conflicts || conflicts.length === 0) return;
    const toUpdate = excludeId
      ? conflicts.filter(item => item.id !== excludeId)
      : conflicts;
    for (const item of toUpdate) {
      try {
        const { error } = await sb
          .from("tech_stacks")
          .update({ display_order: item.display_order + 1 })
          .eq("id", item.id);
        if (error) throw error;
      } catch (err) {
        console.error("[TechStack] makeRoomForOrder failed:", err?.message || err);
      }
    }
  };

  const handleCreate = async (form, file) => {
    if (uploading) return;
    const sb = getSupabase();
    if (!sb) { Swal.fire({ icon: 'error', title: 'Failed', text: 'Supabase not configured.', confirmButtonColor: 'var(--invert)', background: 'var(--elevated)', color: 'var(--primary)' }); return; }
    const name = (form.Name || '').trim();
    if (!name) { Swal.fire({ icon: 'error', title: 'Failed', text: 'Name is required.', confirmButtonColor: 'var(--invert)', background: 'var(--elevated)', color: 'var(--primary)' }); return; }
    if (file) {
      const vErr = isSvgFile(file) ? validateSvgFile(file) : validateImageFile(file);
      if (vErr) { Swal.fire({ icon: 'error', title: 'Failed', text: vErr, confirmButtonColor: 'var(--invert)', background: 'var(--elevated)', color: 'var(--primary)' }); return; }
    }
    setUploading(true);
    let iconUrl = "";
    try {
      if (file) {
        try {
          iconUrl = await uploadIcon(file);
        } catch (upErr) {
          Swal.fire({ icon: 'error', title: 'Failed', text: upErr.message, confirmButtonColor: 'var(--invert)', background: 'var(--elevated)', color: 'var(--primary)' });
          return;
        }
      }
      const order = clampOrder(form.DisplayOrder);
      await makeRoomForOrder(order);
      const { error } = await sb.from("tech_stacks").insert({
        name,
        icon: iconUrl,
        display_order: order,
      });
      if (error) throw error;
      setShowCreate(false);
      fetchItems(true);
      notifyPortfolioChanged();
    } catch (err) {
      if (iconUrl) await removeImageByUrl(iconUrl, ICON_BUCKET);
      Swal.fire({ icon: 'error', title: 'Failed', text: err.message, confirmButtonColor: 'var(--invert)', background: 'var(--elevated)', color: 'var(--primary)' });
    } finally {
      setUploading(false);
    }
  };

  const handleEdit = async (form, file) => {
    if (uploading) return;
    const sb = getSupabase();
    if (!sb) { Swal.fire({ icon: 'error', title: 'Failed', text: 'Supabase not configured.', confirmButtonColor: 'var(--invert)', background: 'var(--elevated)', color: 'var(--primary)' }); return; }
    const name = (form.Name || '').trim();
    if (!name) { Swal.fire({ icon: 'error', title: 'Failed', text: 'Name is required.', confirmButtonColor: 'var(--invert)', background: 'var(--elevated)', color: 'var(--primary)' }); return; }
    if (file) {
      const vErr = isSvgFile(file) ? validateSvgFile(file) : validateImageFile(file);
      if (vErr) { Swal.fire({ icon: 'error', title: 'Failed', text: vErr, confirmButtonColor: 'var(--invert)', background: 'var(--elevated)', color: 'var(--primary)' }); return; }
    }
    setUploading(true);
    const oldIcon = editItem.icon || "";
    let iconUrl = oldIcon;
    try {
      if (file) {
        try {
          iconUrl = await uploadIcon(file);
        } catch (upErr) {
          Swal.fire({ icon: 'error', title: 'Failed', text: upErr.message, confirmButtonColor: 'var(--invert)', background: 'var(--elevated)', color: 'var(--primary)' });
          return;
        }
      }
      const order = clampOrder(form.DisplayOrder);
      const oldOrder = editItem.display_order;

      if (order !== oldOrder) {
        if (order < oldOrder) {
          const { data: toShift } = await sb
            .from("tech_stacks")
            .select("id, display_order")
            .gte("display_order", order)
            .lt("display_order", oldOrder)
            .order("display_order", { ascending: false });
          if (toShift) {
            for (const item of toShift) {
              try {
                const { error: shiftErr } = await sb
                  .from("tech_stacks")
                  .update({ display_order: item.display_order + 1 })
                  .eq("id", item.id);
                if (shiftErr) throw shiftErr;
              } catch (err) {
                console.error("[TechStack] shift failed:", err?.message || err);
              }
            }
          }
        } else {
          const { data: toShift } = await sb
            .from("tech_stacks")
            .select("id, display_order")
            .gt("display_order", oldOrder)
            .lte("display_order", order)
            .order("display_order", { ascending: true });
          if (toShift) {
            for (const item of toShift) {
              try {
                const { error: shiftErr } = await sb
                  .from("tech_stacks")
                  .update({ display_order: item.display_order - 1 })
                  .eq("id", item.id);
                if (shiftErr) throw shiftErr;
              } catch (err) {
                console.error("[TechStack] shift failed:", err?.message || err);
              }
            }
          }
        }
      }

      const { error } = await sb
        .from("tech_stacks")
        .update({
          name,
          icon: iconUrl,
          display_order: order,
        })
        .eq("id", editItem.id);
      if (error) throw error;
      setEditItem(null);
      if (file && oldIcon && oldIcon !== iconUrl) await removeImageByUrl(oldIcon, ICON_BUCKET);
      fetchItems(true);
      notifyPortfolioChanged();
    } catch (err) {
      if (file && iconUrl && iconUrl !== oldIcon) await removeImageByUrl(iconUrl, ICON_BUCKET);
      Swal.fire({ icon: 'error', title: 'Failed', text: err.message, confirmButtonColor: 'var(--invert)', background: 'var(--elevated)', color: 'var(--primary)' });
    } finally {
      setUploading(false);
    }
  };

  const deleteItem = async (id) => {
    const result = await Swal.fire({
      title: 'Delete Tech Stack?',
      text: 'This action cannot be undone.',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#ef4444',
      cancelButtonColor: 'var(--soft-strong)',
      confirmButtonText: 'Delete',
      background: 'var(--elevated)',
      color: 'var(--primary)',
    });
    if (!result.isConfirmed) return;
    const sb = getSupabase();
    if (!sb) { Swal.fire({ icon: 'error', title: 'Failed', text: 'Supabase not configured.', confirmButtonColor: 'var(--invert)', background: 'var(--elevated)', color: 'var(--primary)' }); return; }
    try {
      const target = items.find((i) => i.id === id);
      const { error } = await sb.from("tech_stacks").delete().eq("id", id);
      if (error) throw error;
      if (target?.icon) await removeImageByUrl(target.icon, ICON_BUCKET);
      fetchItems(true);
      notifyPortfolioChanged();
    } catch (err) {
      Swal.fire({ icon: 'error', title: 'Failed', text: err.message, confirmButtonColor: 'var(--invert)', background: 'var(--elevated)', color: 'var(--primary)' });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4 mb-6 flex-wrap">
        <div className="flex items-center gap-3">
          <div className="relative w-9 h-9 bg-soft rounded-xl border border-edge flex items-center justify-center">
            <Boxes className="w-4 h-4 text-primary" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-primary">
              Tech Stacks
            </h1>
            <p className="text-muted text-xs">
              {loading ? "Loading..." : `${items.length} tech stacks total`}
            </p>
          </div>
        </div>

        <button
          onClick={() => setShowCreate(true)}
          className="relative group shrink-0"
        >
          <div className="relative flex items-center gap-2 px-4 py-2.5 bg-invert text-invert-text rounded-xl hover:bg-invert-hover transition-colors">
            <Plus className="w-4 h-4" />
            <span className="text-sm font-medium">New Tech Stack</span>
          </div>
        </button>
      </div>

      {showCreate && (
        <Modal title="Add New Tech Stack" onClose={() => setShowCreate(false)}>
          <TechStackForm
            onSubmit={handleCreate}
            onCancel={() => setShowCreate(false)}
            submitLabel="Save Tech Stack"
            uploading={uploading}
          />
        </Modal>
      )}

      {editItem && (
        <Modal
          title="Edit Tech Stack"
          onClose={() => setEditItem(null)}
        >
          <TechStackForm
            initial={editItem}
            onSubmit={handleEdit}
            onCancel={() => setEditItem(null)}
            submitLabel="Update Tech Stack"
            uploading={uploading}
          />
        </Modal>
      )}

      {error ? (
        <Card>
          <div className="p-16 text-center">
            <p className="text-muted text-sm mb-2">Failed to load tech stacks.</p>
            <p className="text-faint text-xs mb-4">{error}</p>
            <button
              onClick={() => fetchItems(true)}
              className="min-h-11 px-4 py-2.5 rounded-xl border border-edge-strong text-primary hover:bg-soft text-sm transition-colors"
            >
              Retry
            </button>
          </div>
        </Card>
      ) : loading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
          {Array.from({ length: 10 }).map((_, i) => (
            <SkeletonCard key={i} />
          ))}
        </div>
      ) : items.length === 0 ? (
        <Card>
          <div className="p-16 text-center">
            <Boxes className="w-10 h-10 text-faint mx-auto mb-3" />
            <p className="text-muted text-sm">
              No tech stacks yet. Create your first one!
            </p>
          </div>
        </Card>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
          {items.map((item) => (
            <TechStackCard
              key={item.id}
              item={item}
              onDelete={deleteItem}
              onEdit={setEditItem}
            />
          ))}
        </div>
      )}
    </div>
  );
}
