import { useEffect, useState, useCallback, useMemo } from 'react'
import { getSupabase } from "../../supabase";
import { validateImageFile, validatePdfFile, hasPdfMagic, storagePathFromUrl } from "../../services/storage.js";
import { toStorageKey } from "../../utils/storageKey";
import { notifyPortfolioChanged } from "../../utils/realtimeSync";
import { isPdfUrl, isBase64DataUrl } from "../../utils/fileType";
import { Award, Upload, Trash2, ImageIcon, Plus, FileText, ChevronLeft, ChevronRight } from 'lucide-react'
import Swal from 'sweetalert2'
import PDFThumbnail from "../../components/PDFThumbnail";
import PDFViewerModal from "../../components/PDFViewerModal";
import ImageViewerModal from "../../components/ImageViewerModal";

const ShimmerBlock = ({ className = "" }) => (
  <div className={`relative overflow-hidden bg-soft ${className}`}>
    <div
      className="absolute inset-0"
      style={{
        background: "linear-gradient(90deg, transparent 0%, var(--soft-strong) 50%, transparent 100%)",
        backgroundSize: "200% 100%",
        animation: "shimmer 1.5s infinite",
      }}
    />
  </div>
);

const ITEMS_PER_PAGE = 8

const Card = ({ children, className = '' }) => (
  <div className={`relative ${className}`}>
    <div className="relative bg-surface border border-edge rounded-2xl h-full">
      {children}
    </div>
  </div>
)

const CertCard = ({ cert, onDelete }) => {
  const isPdf = isPdfUrl(cert.img)
  const isBase64 = isBase64DataUrl(cert.img)
  const [imgLoaded, setImgLoaded] = useState(isPdf || isBase64)
  const [openPdf, setOpenPdf] = useState(false)
  const [openImage, setOpenImage] = useState(false)

  const handleOpen = () => {
    if (isPdf) {
      setOpenPdf(true)
    } else {
      setOpenImage(true)
    }
  }

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      handleOpen()
    }
  }

  return (
    <>
      <div
        className="relative group"
        role="button"
        tabIndex={0}
        aria-label="View certificate"
        onKeyDown={handleKeyDown}
      >
        <div className="relative bg-surface border border-edge rounded-2xl overflow-hidden">
          {!imgLoaded && (
            <div className="w-full aspect-[16/11.5] bg-soft animate-pulse" />
          )}

          {isPdf ? (
            <div
              className={`w-full cursor-pointer ${imgLoaded ? 'block' : 'hidden'}`}
              onClick={handleOpen}
            >
              <div className="relative">
                <PDFThumbnail pdfUrl={cert.img} />
                <div className="absolute top-2 right-2 bg-red-700 text-white px-1.5 py-0.5 rounded text-[10px] font-bold z-[3]">
                  PDF
                </div>
              </div>
            </div>
          ) : (
            <img
              src={cert.img}
              width={960}
              height={690}
              alt="Certificate preview"
              onLoad={() => setImgLoaded(true)}
              onError={() => setImgLoaded(true)}
              onClick={handleOpen}
              className={`w-full aspect-[16/11.5] object-cover cursor-pointer group-hover:scale-105 transition-transform duration-500 ${imgLoaded ? 'block' : 'hidden'}`}
            />
          )}

          {imgLoaded && (
            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity duration-300 flex items-end p-3">
              <button
                onClick={(e) => {
                  e.stopPropagation()
                  onDelete(cert.id, cert.img)
                }}
                className="flex min-h-11 items-center gap-1.5 px-3 py-2.5 rounded-lg bg-red-500/20 border border-red-500/30 text-red-300 text-xs w-full justify-center hover:bg-red-500/30 transition-colors"
              >
                <Trash2 className="w-3 h-3" /> Delete
              </button>
            </div>
          )}
        </div>
      </div>

      <PDFViewerModal
        pdfUrl={cert.img}
        isOpen={openPdf}
        onClose={() => setOpenPdf(false)}
      />

      <ImageViewerModal
        imageUrl={cert.img}
        imageAlt="Certificate full view"
        isOpen={openImage}
        onClose={() => setOpenImage(false)}
      />
    </>
  )
}

export default function Certificates() {
  const [certs, setCerts] = useState([])
  const [file, setFile] = useState(null)
  const [preview, setPreview] = useState(null)
  const [uploading, setUploading] = useState(false)
  const [dragOver, setDragOver] = useState(false)
  const [loading, setLoading] = useState(true)
  const [currentPage, setCurrentPage] = useState(1)

  const totalPages = useMemo(() => Math.ceil(certs.length / ITEMS_PER_PAGE), [certs.length])
  const paginatedCerts = useMemo(() => {
    const start = (currentPage - 1) * ITEMS_PER_PAGE
    return certs.slice(start, start + ITEMS_PER_PAGE)
  }, [certs, currentPage])

  const fetchCerts = useCallback(async (force = false) => {
    const raw = localStorage.getItem("dashboard_certificates")
    if (!force && raw) {
      try {
        const parsed = JSON.parse(raw)
        if (parsed.data?.length > 0 && Date.now() - (parsed.ts || 0) < 86400000) {
          setCerts(parsed.data)
          return
        }
      } catch { /* invalid cache */ }
    }
    const sb = getSupabase(); if (!sb) return;
    setLoading(true)
    try {
      const { data, error } = await sb.from('certificates').select('id,img,created_at').order('created_at', { ascending: false })
      if (error) throw error;
      const rows = data || []
      setCerts(rows)
      try {
        localStorage.setItem("dashboard_certificates", JSON.stringify({ data: rows, ts: Date.now() }))
      } catch { /* storage full */ }
    } catch (err) {
      console.error('Failed to fetch certificates:', err)
      // ponytail: keep existing list on failure, never wipe
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    const cached = localStorage.getItem("dashboard_certificates")
    if (cached) {
      try {
        const parsed = JSON.parse(cached)
        setCerts(parsed.data || parsed)
        setLoading(false)
      } catch { /* invalid cache */ }
    }
    fetchCerts()
  }, [fetchCerts])

  useEffect(() => {
    if (currentPage > totalPages && totalPages > 0) {
      setCurrentPage(totalPages)
    }
  }, [totalPages, currentPage])

  const handleFile = (f) => {
    if (!f) return
    setFile(f)
    if (f.type === 'application/pdf') {
      setPreview(null)
    } else {
      setPreview(URL.createObjectURL(f))
    }
  }

  // ponytail: revoke stale object URL on change/unmount only
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview) }, [preview])

  const isSelectedPdf = file?.type === 'application/pdf' || file?.name?.toLowerCase().endsWith('.pdf')

  const uploadCertificate = async () => {
    if (!file) {
      Swal.fire({ icon: 'info', title: 'No File', text: 'Select a file first.', confirmButtonColor: 'var(--invert)', background: 'var(--elevated)', color: 'var(--primary)' })
      return
    }
    const sb = getSupabase();
    if (!sb) {
      Swal.fire({ icon: 'error', title: 'Failed', text: 'Supabase not configured.', confirmButtonColor: 'var(--invert)', background: 'var(--elevated)', color: 'var(--primary)' })
      return
    }
    const isPdf = file.type === 'application/pdf' || file.name?.toLowerCase().endsWith('.pdf')
    if (!isPdf) {
      const validationError = validateImageFile(file)
      if (validationError) {
        Swal.fire({ icon: 'error', title: 'Invalid File', text: validationError, confirmButtonColor: 'var(--invert)', background: 'var(--elevated)', color: 'var(--primary)' })
        return
      }
    } else {
      const pdfError = validatePdfFile(file)
      if (pdfError) {
        Swal.fire({ icon: 'error', title: 'Invalid File', text: pdfError, confirmButtonColor: 'var(--invert)', background: 'var(--elevated)', color: 'var(--primary)' })
        return
      }
      if (!(await hasPdfMagic(file))) {
        Swal.fire({ icon: 'error', title: 'Invalid File', text: 'Invalid PDF file.', confirmButtonColor: 'var(--invert)', background: 'var(--elevated)', color: 'var(--primary)' })
        return
      }
    }
    setUploading(true)
    try {
      const fileName = toStorageKey('cert', file.name, isPdf ? 'pdf' : 'png')
      const { error: uploadError } = await sb.storage.from('certificate-images').upload(fileName, file)
      if (uploadError) {
        Swal.fire({ icon: 'error', title: 'Upload Failed', text: uploadError.message || 'Storage upload failed.', confirmButtonColor: 'var(--invert)', background: 'var(--elevated)', color: 'var(--primary)' })
        return
      }

      const { data } = sb.storage.from('certificate-images').getPublicUrl(fileName)
      const imgUrl = data.publicUrl

      const { error: insertError } = await sb.from('certificates').insert({ img: imgUrl })
      if (insertError) {
        Swal.fire({ icon: 'error', title: 'Upload Failed', text: insertError.message || 'Failed to save certificate.', confirmButtonColor: 'var(--invert)', background: 'var(--elevated)', color: 'var(--primary)' })
        return
      }

      setFile(null)
      setPreview(null)
      setCurrentPage(1)
      fetchCerts(true)
      notifyPortfolioChanged()
    } catch (err) {
      console.error('Upload failed:', err)
      Swal.fire({
        icon: 'error',
        title: 'Upload Failed',
        text: err?.message || 'Failed to upload certificate.',
        confirmButtonColor: 'var(--invert)',
        background: 'var(--elevated)',
        color: 'var(--primary)',
      })
    } finally {
      setUploading(false)
    }
  }

  const deleteCert = async (id, imgUrl) => {
    const result = await Swal.fire({
      title: 'Delete Certificate?',
      text: 'This action cannot be undone.',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#ef4444',
      cancelButtonColor: 'var(--soft-strong)',
      confirmButtonText: 'Delete',
      background: 'var(--elevated)',
      color: 'var(--primary)',
    });
    if (!result.isConfirmed) return
    const sb = getSupabase(); if (!sb) return;

    if (imgUrl && !isBase64DataUrl(imgUrl)) {
      try {
        const storagePath = storagePathFromUrl(imgUrl)
        if (storagePath) {
          await sb.storage.from('certificate-images').remove([storagePath])
        }
      } catch {
        console.warn('Failed to delete from storage')
      }
    }

    const { error: deleteError } = await sb.from('certificates').delete().eq('id', id)
    if (deleteError) {
      Swal.fire({ icon: 'error', title: 'Delete Failed', text: deleteError.message || 'Failed to delete certificate.', confirmButtonColor: 'var(--invert)', background: 'var(--elevated)', color: 'var(--primary)' })
      return
    }
    fetchCerts(true)
    notifyPortfolioChanged()
  }

  const goToPage = (page) => {
    setCurrentPage(Math.max(1, Math.min(page, totalPages)))
  }

  const getPageNumbers = () => {
    const pages = []
    const maxVisible = 5
    if (totalPages <= maxVisible) {
      for (let i = 1; i <= totalPages; i++) pages.push(i)
    } else {
      let start = Math.max(1, currentPage - 2)
      let end = Math.min(totalPages, start + maxVisible - 1)
      if (end - start < maxVisible - 1) start = Math.max(1, end - maxVisible + 1)
      for (let i = start; i <= end; i++) pages.push(i)
    }
    return pages
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center gap-3">
        <div className="relative w-9 h-9 bg-soft rounded-xl border border-edge flex items-center justify-center">
          <Award className="w-4 h-4 text-primary" />
        </div>
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-primary">Certificates</h1>
          <p className="text-muted text-xs">
            {loading ? 'Loading...' : `${certs.length} certificates total`}
          </p>
        </div>
      </div>

      {/* Upload Card */}
      <Card>
        <div className="p-5 sm:p-6 space-y-4">
          <h2 className="text-sm font-semibold text-primary flex items-center gap-2">
            <Plus className="w-4 h-4 text-secondary" /> Upload Certificate
          </h2>

          <label
            onDragOver={e => { e.preventDefault(); setDragOver(true) }}
            onDragLeave={() => setDragOver(false)}
            onDrop={e => { e.preventDefault(); setDragOver(false); handleFile(e.dataTransfer.files[0]) }}
            className={`flex flex-col items-center justify-center w-full min-h-[160px] rounded-xl border-2 border-dashed cursor-pointer transition-all duration-300 ${
              dragOver ? 'border-edge-strong bg-soft-strong' : 'border-edge bg-soft hover:border-edge-strong hover:bg-soft-strong'
            }`}
          >
            {preview ? (
              <img src={preview} alt="preview" className="max-h-40 object-contain rounded-lg p-2" />
            ) : isSelectedPdf && file ? (
              <div className="flex flex-col items-center gap-3 p-4">
                <div className="w-16 h-16 rounded-full bg-red-500/10 border border-red-500/20 flex items-center justify-center">
                  <FileText className="w-7 h-7 text-red-400" />
                </div>
                <p className="text-xs text-secondary truncate max-w-[200px]">{file.name}</p>
              </div>
            ) : (
              <div className="text-center space-y-2 p-6">
                <div className="w-11 h-11 rounded-full bg-soft-strong border border-edge-strong flex items-center justify-center mx-auto">
                  <ImageIcon className="w-5 h-5 text-primary" />
                </div>
                <p className="text-sm text-primary">Drag & drop or click to upload</p>
                <p className="text-xs text-faint">PNG, JPG, WEBP, PDF supported</p>
              </div>
            )}
            <input type="file" accept="image/*,.pdf" onChange={e => handleFile(e.target.files[0])} className="hidden" />
          </label>

          {file && (
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <p className="text-xs text-secondary truncate flex-1">{file.name}</p>
              <div className="flex gap-2 shrink-0">
                <button onClick={() => { setFile(null); setPreview(null) }}
                  className="px-3 py-1.5 rounded-xl border border-edge text-muted hover:text-primary text-xs transition-colors">
                  Clear
                </button>
                <button onClick={uploadCertificate} disabled={uploading} className="relative group/u">
                  <div className="relative flex items-center gap-2 px-4 py-1.5 bg-invert text-invert-text rounded-xl hover:bg-invert-hover transition-colors">
                    {uploading ? <div className="w-3.5 h-3.5 border-2 border-black/20 border-t-black rounded-full animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                    <span className="text-xs font-medium">{uploading ? 'Uploading...' : 'Upload'}</span>
                  </div>
                </button>
              </div>
            </div>
          )}
        </div>
      </Card>

      {/* Grid */}
      {loading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-4">
          {Array.from({ length: ITEMS_PER_PAGE }).map((_, i) => (
            <div key={i} className="relative group">
              <div className="relative bg-surface border border-edge rounded-2xl overflow-hidden">
                <ShimmerBlock className="w-full aspect-[16/11.5] rounded-none" />
              </div>
            </div>
          ))}
        </div>
      ) : certs.length === 0 ? (
        <Card>
          <div className="p-16 text-center">
            <Award className="w-10 h-10 text-faint mx-auto mb-3" />
            <p className="text-muted text-sm">No certificates yet.</p>
          </div>
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-4">
            {paginatedCerts.map(cert => (
              <CertCard key={cert.id} cert={cert} onDelete={deleteCert} />
            ))}
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-2 pt-4">
              <button
                onClick={() => goToPage(currentPage - 1)}
                disabled={currentPage === 1}
                aria-label="Previous page"
                className="flex h-11 w-11 items-center justify-center rounded-lg bg-soft border border-edge text-secondary hover:text-primary hover:bg-soft-strong disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
              >
                <ChevronLeft className="w-4 h-4" aria-hidden="true" />
              </button>

              {getPageNumbers().map(page => (
                <button
                  key={page}
                  onClick={() => goToPage(page)}
                  aria-label={`Go to page ${page}`}
                  aria-current={currentPage === page ? 'page' : undefined}
                  className={`min-w-11 h-11 px-2 rounded-lg text-sm font-medium transition-colors ${
                    currentPage === page
                      ? 'bg-invert text-invert-text'
                      : 'bg-soft border border-edge text-secondary hover:text-primary hover:bg-soft-strong'
                  }`}
                >
                  {page}
                </button>
              ))}

              <button
                onClick={() => goToPage(currentPage + 1)}
                disabled={currentPage === totalPages}
                aria-label="Next page"
                className="flex h-11 w-11 items-center justify-center rounded-lg bg-soft border border-edge text-secondary hover:text-primary hover:bg-soft-strong disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
              >
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          )}
        </>
      )}
    </div>
  )
}
