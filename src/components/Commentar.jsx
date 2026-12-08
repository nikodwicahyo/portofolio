import { useState, useEffect, useRef, useCallback, memo } from 'react';
import { MessageCircle, UserCircle2, Loader2, AlertCircle, Send, Pin } from 'lucide-react';
import { getSupabase } from '../supabase';
import { formatDateFull } from '../utils/format.js';
import { submitComment } from '../utils/submitComment.js';
import { MAX_BODY, MAX_NAME } from '../../supabase/functions/submit-comment/rules.mjs';
import { trustedStorageImageUrl } from '../utils/image.js';


// Optional Turnstile widget. Enabled by setting VITE_TURNSTILE_SITE_KEY here and
// TURNSTILE_SECRET on the function; with neither set the form stays as-is (the
// function's global flood guard is then the only DoS control). Public test key
// "1x00000000000000000000AA" always passes.
const TURNSTILE_SITE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY;
let turnstileScript;

function loadTurnstile() {
    if (window.turnstile) return Promise.resolve(window.turnstile);
    if (!turnstileScript) {
        turnstileScript = new Promise((resolve, reject) => {
            const s = document.createElement('script');
            s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
            s.async = true;
            s.defer = true;
            s.onload = () => resolve(window.turnstile);
            s.onerror = () => reject(new Error('Verification script failed to load.'));
            document.head.appendChild(s);
        });
    }
    return turnstileScript;
}

const Turnstile = memo(({ onToken, resetKey }) => {
    const boxRef = useRef(null);

    useEffect(() => {
        if (!TURNSTILE_SITE_KEY) return undefined;
        let widget;
        let alive = true;
        loadTurnstile()
            .then((t) => {
                if (!alive || !t || !boxRef.current) return;
                widget = t.render(boxRef.current, {
                    sitekey: TURNSTILE_SITE_KEY,
                    callback: (token) => onToken(token),
                    'expired-callback': () => onToken(''),
                    'error-callback': () => onToken(''),
                });
            })
            .catch(() => onToken(''));
        return () => {
            alive = false;
            if (widget != null && window.turnstile) {
                try { window.turnstile.remove(widget); } catch { /* already gone */ }
            }
        };
    }, [onToken, resetKey]);

    if (!TURNSTILE_SITE_KEY) return null;
    return <div ref={boxRef} className="flex justify-center" />;
});
Turnstile.displayName = "Turnstile";

const Comment = memo(({ comment, formatDate, isPinned = false }) => {
    const avatar = trustedStorageImageUrl(comment.profile_image);
    return (
    <div 
        className={`px-4 pt-4 pb-2 rounded-xl border transition-all group hover:-translate-y-0.5 ${
            isPinned 
                ? 'bg-soft border-edge-strong' 
                : 'bg-soft border-edge hover:bg-soft-strong'
        }`}
    >
        {isPinned && (
            <div className="flex items-center gap-2 mb-3 text-primary">
                <Pin className="w-4 h-4" />
                <span className="text-xs font-medium uppercase tracking-wide">Pinned Comment</span>
            </div>
        )}
        <div className="flex items-start gap-3">
            {avatar ? (
                <img
                    src={avatar}
                    width={40}
                    height={40}
                    alt={`${comment.user_name}'s profile`}
                    className={`w-10 h-10 rounded-full object-cover border-2 flex-shrink-0  ${
                        isPinned ? 'border-edge-strong' : 'border-edge-strong'
                    }`}
                    loading="lazy"
                />
            ) : (
                <div className={`p-2 rounded-full text-primary transition-colors ${
                    isPinned ? 'bg-soft-strong' : 'bg-soft'
                }`}>
                    <UserCircle2 className="w-5 h-5" />
                </div>
            )}
            <div className="flex-grow min-w-0">
                <div className="flex items-center justify-between gap-4 mb-2">
                    <div className="flex items-center gap-2">
                        <h4 className={`font-medium truncate ${
                            isPinned ? 'text-primary' : 'text-primary'
                        }`}>
                            {comment.user_name}
                        </h4>
                    </div>
                    <span className="text-xs text-muted whitespace-nowrap">
                        {formatDate(comment.created_at)}
                    </span>
                </div>
                <p className="text-primary text-sm break-words leading-relaxed relative bottom-2">
                    {comment.content}
                </p>
            </div>
        </div>
    </div>
    );
});
Comment.displayName = "Comment";

const CommentForm = memo(({ onSubmit, isSubmitting }) => {
    const [newComment, setNewComment] = useState('');
    const [userName, setUserName] = useState('');
    const [captchaToken, setCaptchaToken] = useState('');
    const [captchaReset, setCaptchaReset] = useState(0);
    const textareaRef = useRef(null);
    const needsCaptcha = Boolean(TURNSTILE_SITE_KEY);
    const handleToken = useCallback((token) => setCaptchaToken(token || ''), []);

    const handleTextareaChange = useCallback((e) => {
        setNewComment(e.target.value);
        if (textareaRef.current) {
            textareaRef.current.style.height = 'auto';
            textareaRef.current.style.height = `${textareaRef.current.scrollHeight}px`;
        }
    }, []);

    const handleSubmit = useCallback((e) => {
        e.preventDefault();
        if (!newComment.trim() || !userName.trim()) return;
        if (needsCaptcha && !captchaToken) return;
        
        onSubmit({ newComment, userName, captchaToken });
        setNewComment('');
        setUserName('');
        // The token is single-use: force a fresh widget for the next attempt.
        setCaptchaToken('');
        setCaptchaReset((n) => n + 1);
        if (textareaRef.current) textareaRef.current.style.height = 'auto';
    }, [newComment, userName, onSubmit, captchaToken, needsCaptcha]);

    return (
        <form onSubmit={handleSubmit} className="space-y-6">
            <div className="space-y-2" data-aos="fade-up" data-aos-duration="1000">
                <label htmlFor="comment-name" className="block text-sm font-medium text-primary">
                    Name <span className="text-red-400" aria-hidden="true">*</span>
                </label>
                <input
                    id="comment-name"
                    type="text"
                    value={userName}
                    onChange={(e) => setUserName(e.target.value)}
                    placeholder="e.g. Maria Santos"
                     maxLength={MAX_NAME}
                    className="w-full p-3 rounded-xl bg-soft border border-edge text-primary placeholder-muted focus:outline-none focus:border-edge-strong focus:ring-2 focus:ring-edge-strong transition-all"
                    required
                />
            </div>

            <div className="space-y-2" data-aos="fade-up" data-aos-duration="1200">
                <label htmlFor="comment-message" className="block text-sm font-medium text-primary">
                    Message <span className="text-red-400" aria-hidden="true">*</span>
                </label>
                <textarea
                    id="comment-message"
                    ref={textareaRef}
                    value={newComment}
                     maxLength={MAX_BODY}

                    onChange={handleTextareaChange}
                    placeholder="Type your comment here..."
                    className="w-full p-4 rounded-xl bg-soft border border-edge text-primary placeholder-muted focus:outline-none focus:border-edge-strong focus:ring-2 focus:ring-edge-strong transition-all resize-none min-h-[120px]"
                    required
                />
            </div>

            <Turnstile onToken={handleToken} resetKey={captchaReset} />
            {needsCaptcha && !captchaToken && (
                <p className="text-xs text-secondary text-center">Complete the verification above to post.</p>
            )}

            <button
                type="submit"
                disabled={isSubmitting || (needsCaptcha && !captchaToken)}
                data-aos="fade-up" data-aos-duration="1000"
                className="relative w-full h-12 bg-invert text-invert-text rounded-xl font-medium overflow-hidden group transition-all duration-300 hover:bg-invert-hover active:scale-[0.98] disabled:opacity-50 disabled:hover:scale-100 disabled:cursor-not-allowed"
            >
                <div className="relative flex items-center justify-center gap-2">
                    {isSubmitting ? (
                        <>
                            <Loader2 className="w-4 h-4 animate-spin" />
                            <span>Posting...</span>
                        </>
                    ) : (
                        <>
                            <Send className="w-4 h-4" />
                            <span>Post Comment</span>
                        </>
                    )}
                </div>
            </button>
        </form>
    );
});
CommentForm.displayName = "CommentForm";

const Komentar = () => {
    const [comments, setComments] = useState([]);
    const [pinnedComments, setPinnedComments] = useState([]);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [error, setError] = useState('');
    const [loadError, setLoadError] = useState('');

    const fetchAllComments = useCallback(async () => {
        const sb = getSupabase(); if (!sb) { setLoadError('Failed to load comments'); return; }
        try {
            const { data, error } = await sb
                .from('portfolio_comments')
                .select('id,user_name,content,profile_image,created_at,is_pinned')
                .order('created_at', { ascending: false })
                .limit(500); // generous bound: text rows are tiny; keeps wall complete

            if (error) {
                console.error('Error fetching comments:', error);
                setLoadError('Failed to load comments');
                return;
            }

            setLoadError('');
            // ponytail: one query, client-split; pinned render first
            setPinnedComments((data || []).filter((c) => c.is_pinned));
            setComments((data || []).filter((c) => !c.is_pinned));
        } catch (error) {
            console.error('Error fetching comments:', error);
            setLoadError('Failed to load comments');
        }
    }, []);

    const retryLoad = useCallback(() => {
        setLoadError('');
        fetchAllComments();
    }, [fetchAllComments]);

    // Fetch all comments and set up real-time subscription
    useEffect(() => {
        fetchAllComments();

        // Set up real-time subscription
        const sb = getSupabase();
        if (!sb) return undefined;
        const subscription = sb
            .channel('portfolio_comments')
            .on('postgres_changes', 
                { 
                    event: '*', 
                    schema: 'public', 
                    table: 'portfolio_comments'
                }, 
                () => {
                    fetchAllComments(); // Refresh comments when changes occur
                }
            )
            .subscribe();

        return () => {
            subscription.unsubscribe();
        };
    }, [fetchAllComments]);

    const handleCommentSubmit = useCallback(async ({ newComment, userName, captchaToken }) => {
        if (isSubmitting) return;
        setError('');
        setIsSubmitting(true);
        
        try {
            await submitComment({ userName, content: newComment, turnstileToken: captchaToken });
        } catch (error) {
            setError(error?.message || 'Failed to post comment. Please try again.');
            console.error('Error adding comment: ', error);
        } finally {
            setIsSubmitting(false);
        }
    }, [isSubmitting]);

    const formatDate = useCallback((timestamp) => {
        if (!timestamp) return '';
        const date = new Date(timestamp);
        const now = new Date();
        const diffMinutes = Math.floor((now - date) / (1000 * 60));
        const diffHours = Math.floor(diffMinutes / 60);
        const diffDays = Math.floor(diffHours / 24);

        if (diffMinutes < 1) return 'Just now';
        if (diffMinutes < 60) return `${diffMinutes}m ago`;
        if (diffHours < 24) return `${diffHours}h ago`;
        if (diffDays < 7) return `${diffDays}d ago`;

        return formatDateFull(timestamp);
    }, []);

    // Calculate total comments (pinned + regular)
    const totalComments = comments.length + pinnedComments.length;

    return (
        <div
            className="w-full bg-surface border border-edge rounded-2xl pb-4"
            data-aos="fade-up"
            data-aos-duration="1000"
        >
            <div className="p-6 border-b border-edge" data-aos="fade-down" data-aos-duration="800">
                <div className="flex items-center gap-3">
                    <div className="p-2 rounded-xl bg-soft-strong">
                        <MessageCircle className="w-6 h-6 text-primary" />
                    </div>
                    <h3 className="text-xl font-semibold text-primary">
                        Comments <span className="text-secondary">({totalComments})</span>
                    </h3>
                </div>
            </div>
            <div className="p-6 space-y-6">
                {error && (
                    <div
                        role="alert"
                        className="flex items-center gap-2 p-4 text-red-400 bg-red-500/10 border border-red-500/20 rounded-xl"
                        data-aos="fade-in"
                    >
                        <AlertCircle className="w-5 h-5 flex-shrink-0" />
                        <p className="text-sm">{error}</p>
                    </div>
                )}
                <div>
                    <CommentForm
                        onSubmit={handleCommentSubmit}
                        isSubmitting={isSubmitting}
                        error={error}
                    />
                </div>
                <div
                    role="region"
                    tabIndex={0}
                    aria-label="Previous comments"
                    className="space-y-4 h-[580px] overflow-y-auto overflow-x-hidden pt-1 pr-1"
                    data-aos="fade-up"
                    data-aos-delay="200"
                >
                    {loadError ? (
                        <div className="text-center py-8" data-aos="fade-in">
                            <p className="text-secondary text-sm mb-3">Failed to load comments</p>
                            <button onClick={retryLoad} className="px-4 py-1.5 rounded-xl bg-soft border border-edge text-primary text-xs hover:bg-soft-strong transition-colors">
                                Retry
                            </button>
                        </div>
                    ) : (
                    <>
                    {pinnedComments.map((comment, idx) => (
                        <div key={comment.id} data-aos="fade-down" data-aos-duration="800">
                            <Comment
                                comment={comment}
                                formatDate={formatDate}
                                index={idx}
                                isPinned={true}
                            />
                        </div>
                    ))}
                    {comments.length === 0 && pinnedComments.length === 0 ? (
                        <div className="text-center py-8" data-aos="fade-in">
                            <UserCircle2 className="w-12 h-12 text-muted mx-auto mb-3 opacity-50" />
                            <p className="text-secondary">
                                No comments yet. Start the conversation!
                            </p>
                        </div>
                    ) : (
                        comments.map((comment, index) => (
                            <Comment
                                key={comment.id}
                                comment={comment}
                                formatDate={formatDate}
                                index={index + pinnedComments.length}
                                isPinned={false}
                            />
                        ))
                    )}
                    </>
                    )}
                </div>
            </div>
        </div>
    );
};

export default Komentar;