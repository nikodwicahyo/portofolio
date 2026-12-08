import { useEffect, useState, useMemo } from "react";
import { getSupabase } from "../../supabase";
import { notifyPortfolioChanged } from "../../utils/realtimeSync";
import { highlightParts, formatDateFull } from "../../utils/format.js";
import { trustedStorageImageUrl } from "../../utils/image";
import {
  MessageSquare,
  Pin,
  Trash2,
  PinOff,
  Calendar,
  Search,
  X,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import Swal from 'sweetalert2';

const PAGE_SIZE = 10;

const Card = ({ children, className = "" }) => (
  <div className={`relative ${className}`}>
    <div className="relative bg-surface border border-edge rounded-2xl h-full">
      {children}
    </div>
  </div>
);

export default function Comments() {
  const [comments, setComments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pendingId, setPendingId] = useState(null);

  const fetchComments = async () => {
    const sb = getSupabase(); if (!sb) { setLoading(false); return; }
    setLoading(true);
    try {
      const { data, error } = await sb
        .from("portfolio_comments")
        .select("id,user_name,content,profile_image,created_at,is_pinned")
        .order("is_pinned", { ascending: false })
        .order("created_at", { ascending: false });
      if (error) throw error;
      setComments(data || []);
    } catch (err) {
      console.error("Failed to fetch comments:", err);
      // ponytail: keep existing list on failure, never wipe
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchComments();
  }, []);

  // Reset page when filter/search changes
  useEffect(() => {
    setPage(1);
  }, [filter, search]);

  const pin = async (id, value) => {
    const sb = getSupabase(); if (!sb) return;
    setPendingId(id);
    try {
      const { error } = await sb
        .from("portfolio_comments")
        .update({ is_pinned: value })
        .eq("id", id);
      if (error) {
        Swal.fire({ icon: 'error', title: 'Update Failed', text: error.message || 'Failed to update pin.', confirmButtonColor: 'var(--invert)', background: 'var(--elevated)', color: 'var(--primary)' });
        return;
      }
      fetchComments();
      notifyPortfolioChanged();
    } finally {
      setPendingId(null);
    }
  };

  const remove = async (id) => {
    const result = await Swal.fire({
      title: 'Delete Comment?',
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
    const sb = getSupabase(); if (!sb) return;
    const { error } = await sb.from("portfolio_comments").delete().eq("id", id);
    if (error) {
      Swal.fire({ icon: 'error', title: 'Delete Failed', text: error.message || 'Failed to delete comment.', confirmButtonColor: 'var(--invert)', background: 'var(--elevated)', color: 'var(--primary)' });
      return;
    }
    fetchComments();
    notifyPortfolioChanged();
  };

  const pinnedCount = comments.filter((c) => c.is_pinned).length;

  // Filter + search
  const filtered = useMemo(() => {
    let result =
      filter === "pinned" ? comments.filter((c) => c.is_pinned) : comments;
    const q = search.trim().toLowerCase();
    if (q) {
      result = result.filter(
        (c) =>
          (c.user_name || "").toLowerCase().includes(q) ||
          (c.content || "").toLowerCase().includes(q),
      );
    }
    return result;
  }, [comments, filter, search]);

  // Pagination
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paginated = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-start sm:items-center justify-between gap-4 flex-wrap">
        <div className="flex items-center gap-3">
          <div className="relative w-9 h-9 bg-soft rounded-xl border border-edge flex items-center justify-center">
            <MessageSquare className="w-4 h-4 text-primary" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-primary">
              Comments
            </h1>
            <p className="text-muted text-xs">
              {comments.length} total · {pinnedCount} pinned
            </p>
          </div>
        </div>

        {/* Filter tabs */}
        <div className="flex gap-1 p-1 rounded-xl bg-soft border border-edge">
          {[
            { value: "all", label: "All", count: comments.length },
            { value: "pinned", label: "Pinned", count: pinnedCount },
          ].map((tab) => (
            <button
              key={tab.value}
              onClick={() => setFilter(tab.value)}
              className={`flex items-center gap-1.5 min-h-11 px-3 sm:px-4 py-2.5 rounded-lg text-xs sm:text-sm transition-all duration-200 ${
                filter === tab.value
                  ? "bg-soft-strong border border-edge-strong text-primary font-medium"
                  : "text-muted hover:text-primary"
              }`}
            >
              {tab.label}
              <span
                className={`px-1.5 py-0.5 rounded-full text-xs ${
                  filter === tab.value
                    ? "bg-soft-strong text-primary"
                    : "bg-soft-strong text-muted"
                }`}
              >
                {tab.count}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Stats row */}
      <div className="grid grid-cols-3 gap-3">
        {[
          { label: "Total", value: comments.length, color: "text-primary" },
          { label: "Pinned", value: pinnedCount, color: "text-primary" },
          {
            label: "Unpinned",
            value: comments.length - pinnedCount,
            color: "text-primary",
          },
        ].map((stat) => (
          <Card key={stat.label}>
            <div className="p-3 sm:p-4">
              <p className="text-muted text-xs mb-1">{stat.label}</p>
              <p className={`text-xl sm:text-2xl font-bold ${stat.color}`}>
                {stat.value}
              </p>
            </div>
          </Card>
        ))}
      </div>

      {/* Search bar */}
      <div className="relative">
        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted pointer-events-none" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          aria-label="Search comments"
          placeholder="Search by name or message..."
          className="min-h-11 w-full bg-soft border border-edge rounded-xl pl-10 pr-14 py-2.5 text-primary placeholder-muted text-sm outline-none focus:border-edge-strong focus:ring-1 focus:ring-edge-strong transition-all"
        />
        {search && (
          <button
            onClick={() => setSearch("")}
            aria-label="Clear search"
            className="absolute right-1 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center text-muted hover:text-primary transition-colors"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        )}
      </div>

      {/* Result count when searching */}
      {search && (
        <p className="text-xs text-muted -mt-3">
          {filtered.length} result{filtered.length !== 1 ? "s" : ""} for &quot;
          {search}&quot;
        </p>
      )}

      {/* Comments List */}
      {loading ? (
        <div className="flex items-center justify-center py-20">
          <div className="w-7 h-7 border-2 border-edge border-t-primary rounded-full animate-spin" />
        </div>
      ) : paginated.length === 0 ? (
        <Card>
          <div className="p-14 text-center">
            <MessageSquare className="w-10 h-10 text-faint mx-auto mb-3" />
            <p className="text-muted text-sm">
              {search
                ? "No comments match your search."
                : filter === "pinned"
                  ? "No pinned comments."
                  : "No comments yet."}
            </p>
          </div>
        </Card>
      ) : (
        <div className="space-y-2.5">
          {paginated.map((comment) => (
            <div key={comment.id} className="relative group">
              <div
                className={`relative bg-surface border rounded-2xl px-4 py-4 sm:px-5 transition-all duration-200 ${
                  comment.is_pinned
                    ? "border-edge-strong"
                    : "border-edge hover:border-edge-strong"
                }`}
              >
                <div className="flex items-start gap-3 sm:gap-4">
                  {/* Avatar */}
                  <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-soft-strong border border-edge flex items-center justify-center shrink-0">
                    <img
                      src={trustedStorageImageUrl(comment.profile_image) || "/default-avatar.jpg"}
                      width={36}
                      height={36}
                      loading="lazy"
                      alt={`${comment.user_name || "Anonymous"} avatar`}
                      className="w-8 h-8 sm:w-9 sm:h-9 rounded-full object-cover"
                    />
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap mb-1">
                      <span className="text-sm font-semibold text-primary">
                        {/* Highlight search match in name */}
                        {highlightMatch(
                          comment.user_name || "Anonymous",
                          search,
                        )}
                      </span>
                      {comment.is_pinned && (
                        <span className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-soft-strong border border-edge-strong text-primary text-xs">
                          <Pin className="w-2.5 h-2.5" /> Pinned
                        </span>
                      )}
                      <span className="flex items-center gap-1 text-faint text-xs ml-auto shrink-0">
                        <Calendar className="w-3 h-3" />
                        {formatDateFull(comment.created_at)}
                      </span>
                    </div>
                    <p className="text-primary text-sm leading-relaxed">
                      {/* Highlight search match in content */}
                      {highlightMatch(comment.content || "", search)}
                    </p>
                  </div>

                  {/* Action buttons */}
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      onClick={() => pin(comment.id, !comment.is_pinned)}
                      disabled={pendingId === comment.id}
                      title={comment.is_pinned ? "Unpin" : "Pin"}
                      aria-label={comment.is_pinned ? "Unpin comment" : "Pin comment"}
                      className={`flex h-11 w-11 items-center justify-center p-2 rounded-lg border transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed ${
                        comment.is_pinned
                          ? "border-edge-strong bg-soft-strong text-primary hover:bg-soft-strong"
                          : "border-edge text-muted hover:text-primary hover:border-edge-strong"
                      }`}
                    >
                      {comment.is_pinned ? (
                        <PinOff className="w-3.5 h-3.5" />
                      ) : (
                        <Pin className="w-3.5 h-3.5" />
                      )}
                    </button>
                    <button
                      onClick={() => remove(comment.id)}
                      aria-label="Delete comment"
                      className="flex h-11 w-11 items-center justify-center p-2 rounded-lg border border-edge text-muted hover:text-red-400 hover:border-red-500/20 hover:bg-red-500/5 transition-all duration-200"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between gap-3 pt-2">
          <p className="text-xs text-muted">
            Showing {(page - 1) * PAGE_SIZE + 1}–
            {Math.min(page * PAGE_SIZE, filtered.length)} of {filtered.length}
          </p>
          <div className="flex items-center gap-1">
            <button
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page === 1}
              aria-label="Previous page"
              className="flex h-11 w-11 items-center justify-center rounded-lg border border-edge text-secondary hover:text-primary hover:border-edge-strong disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
            >
              <ChevronLeft className="w-4 h-4" aria-hidden="true" />
            </button>

            {/* Page numbers */}
            {Array.from({ length: totalPages }, (_, i) => i + 1)
              .filter(
                (p) => p === 1 || p === totalPages || Math.abs(p - page) <= 1,
              )
              .reduce((acc, p, i, arr) => {
                if (i > 0 && arr[i - 1] !== p - 1) acc.push("...");
                acc.push(p);
                return acc;
              }, [])
              .map((p, i) =>
                p === "..." ? (
                  <span
                    key={`dots-${i}`}
                    className="px-2 text-faint text-xs"
                  >
                    …
                  </span>
                ) : (
                  <button
                    key={p}
                    onClick={() => setPage(p)}
                    aria-label={`Go to page ${p}`}
                    aria-current={page === p ? "page" : undefined}
                    className={`min-w-11 h-11 px-2 rounded-lg text-xs border transition-all duration-200 ${
                      page === p
                        ? "bg-invert text-invert-text border-invert font-medium"
                        : "border-edge text-secondary hover:text-primary hover:border-edge-strong"
                    }`}
                  >
                    {p}
                  </button>
                ),
              )}

            <button
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page === totalPages}
              aria-label="Next page"
              className="flex h-11 w-11 items-center justify-center rounded-lg border border-edge text-secondary hover:text-primary hover:border-edge-strong disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
            >
              <ChevronRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// Highlight matching text via stateless split (no stateful /g .test())
function highlightMatch(text, query) {
  if (!query?.trim()) return text;
  const q = query.trim().toLowerCase();
  return highlightParts(text, query).map((part, i) =>
    part.toLowerCase() === q ? (
      <mark key={i} className="bg-soft-strong text-primary rounded px-0.5">
        {part}
      </mark>
    ) : (
      part
    ),
  );
}
