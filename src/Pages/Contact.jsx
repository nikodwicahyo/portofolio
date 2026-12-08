import { Share2, User, Mail, MessageSquare, Send } from "lucide-react";
import SocialLinks from "../components/SocialLinks";
import Komentar from "../components/Commentar";
import Swal from "sweetalert2";
import axios from "axios";
import { useForm } from "react-hook-form";
import { trackEvent } from "../utils/analytics";

const CONTACT_EMAIL = "nikodwchy@gmail.com";
const CONTACT_COOLDOWN_MS = 60 * 1000;

const ContactPage = () => {
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm();

  const onSubmit = async (data) => {
    // Honeypot: bots fill it, humans never see it.
    if (data.company) return;
    // Client rate-limit: 1 message / 60s per browser.
    try {
      const last = Number(localStorage.getItem('contact_last_at') || 0);
      if (Date.now() - last < CONTACT_COOLDOWN_MS) {
        Swal.fire({
          title: 'Slow down',
          text: 'Please wait a minute before sending another message, or email me directly below.',
          icon: 'info',
          confirmButtonColor: 'var(--invert)', background: 'var(--elevated)', color: 'var(--primary)',
        });
        return;
      }
    } catch { /* best-effort */ }
    const accessKey = import.meta.env.VITE_FORMLY_ACCESS_KEY;
    if (!accessKey) {
      Swal.fire({
        icon: 'error', title: 'Configuration Error',
        text: 'Contact form is not configured. Please try again later.',
        confirmButtonColor: 'var(--invert)', background: 'var(--elevated)', color: 'var(--primary)',
      });
      return;
    }

    Swal.fire({
      title: 'Sending Message...',
      html: 'Please wait while we send your message',
      allowOutsideClick: false,
      background: 'var(--elevated)',
      color: 'var(--primary)',
      didOpen: () => {
        Swal.showLoading();
      }
    });

    try {
      // ponytail: AbortController 15s guard in addition to axios timeout
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 15000);
      try {
        await axios.post('https://formly.email/submit', {
          access_key: accessKey,
          subject: 'New Message From Your Portofolio Web',
          name: data.name,
          email: data.email,
          message: data.message,
        }, { timeout: 15000, signal: controller.signal });
      } finally {
        clearTimeout(timer);
      }

      Swal.fire({
        title: 'Success!',
        text: 'Your message has been sent successfully!',
        icon: 'success',
        confirmButtonColor: 'var(--invert)',
        background: 'var(--elevated)',
        color: 'var(--primary)',
        timer: 2000,
        timerProgressBar: true
      });

      reset();
      try { localStorage.setItem('contact_last_at', String(Date.now())); } catch { /* best-effort */ }
      trackEvent('contact_submit');

    } catch (error) {
      const message =
        error.response?.data?.message ||
        'An error occurred. Please try again later.';

      Swal.fire({
        title: 'Failed!',
        // Fallback: never lose a lead when the provider is down.
        text: `${message}\n\nOr email me directly at ${CONTACT_EMAIL}`,
        icon: 'error',
        confirmButtonColor: 'var(--invert)',
        background: 'var(--elevated)',
        color: 'var(--primary)'
      });
    }
  };

  return (
    <div className="px-[5%] sm:px-[5%] lg:px-[10%] scroll-mt-16">
      <div className="text-center lg:mt-[5%] mt-10 mb-2 sm:px-0 px-[5%]">
        <h2
          data-aos="fade-down"
          data-aos-duration="1000"
          className="inline-block text-3xl md:text-5xl font-bold text-center mx-auto text-primary"
        >
          Contact Me
        </h2>
        <p
          data-aos="fade-up"
          data-aos-duration="1100"
          className="text-secondary max-w-2xl mx-auto text-xs sm:text-sm md:text-base mt-2"
        >
          Have a question? Send me a message, and I’ll get back to you soon.
        </p>
      </div>

      <div
        className="h-auto py-10 flex items-center justify-center 2xl:pr-[3.1%] lg:pr-[3.8%]  md:px-0"
      >
        <div className="container px-[1%] grid grid-cols-1 sm:grid-cols-1 md:grid-cols-1 lg:grid-cols-[45%_55%] 2xl:grid-cols-[35%_65%] gap-12" >
          <div
            className="bg-surface rounded-3xl border border-edge p-5 py-10 sm:p-10 transition-all duration-500 hover:border-edge-strong"
          >
            <div className="flex justify-between items-start mb-8">
              <div>
                <h2 className="text-3xl font-bold mb-3 text-primary">
                  Hire Me
                </h2>
                <p className="text-sm text-secondary">
                  Let&apos;s build something extraordinary with intelligent AI solutions, I&apos;m ready to deliver. Send me an email below, and let&apos;s discuss.
                </p>
              </div>
              <Share2 className="w-10 h-10 text-muted" aria-hidden="true" />
            </div>

            <form 
              onSubmit={handleSubmit(onSubmit)}
              className="space-y-6"
            >
              {/* Honeypot — visually hidden, bots only. */}
              <input
                type="text"
                tabIndex={-1}
                autoComplete="off"
                aria-hidden="true"
                {...register('company')}
                className="absolute w-px h-px opacity-0 pointer-events-none"
              />
              <div
                data-aos="fade-up"
                data-aos-delay="100"
                className="relative group"
              >
                <label htmlFor="contact-name" className="mb-2 block text-sm font-medium text-primary">Name</label>
                <User className="absolute left-4 top-12 w-5 h-5 text-muted group-focus-within:text-primary transition-colors" aria-hidden="true" />
                <input
                  type="text"
                  id="contact-name"
                  aria-invalid={errors.name ? "true" : undefined}
                  aria-describedby={errors.name ? "contact-name-error" : undefined}
                  autoComplete="name"
                  placeholder="e.g. John Smith"
                  maxLength={100}
                  {...register('name', { required: 'Name is required' })}
                  disabled={isSubmitting}
                  className="w-full p-4 pl-12 bg-soft rounded-xl border border-edge placeholder-muted text-primary focus:outline-none focus:ring-2 focus:ring-edge-strong focus:border-edge-strong transition-all duration-300 hover:border-edge-strong disabled:opacity-50"
                />
                {errors.name && (
                  <p id="contact-name-error" role="alert" className="text-red-400 text-xs mt-1">{errors.name.message}</p>
                )}
              </div>
              <div
                data-aos="fade-up"
                data-aos-delay="200"
                className="relative group"
              >
                <label htmlFor="contact-email" className="mb-2 block text-sm font-medium text-primary">Email</label>
                <Mail className="absolute left-4 top-12 w-5 h-5 text-muted group-focus-within:text-primary transition-colors" aria-hidden="true" />
                <input
                  type="email"
                  id="contact-email"
                  aria-invalid={errors.email ? "true" : undefined}
                  aria-describedby={errors.email ? "contact-email-error" : undefined}
                  autoComplete="email"
                  placeholder="name@example.com"
                  {...register('email', {
                    required: 'Email is required',
                    pattern: {
                      value: /^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i,
                      message: 'Invalid email address',
                    },
                  })}
                  disabled={isSubmitting}
                  className="w-full p-4 pl-12 bg-soft rounded-xl border border-edge placeholder-muted text-primary focus:outline-none focus:ring-2 focus:ring-edge-strong focus:border-edge-strong transition-all duration-300 hover:border-edge-strong disabled:opacity-50"
                />
                {errors.email && (
                  <p id="contact-email-error" role="alert" className="text-red-400 text-xs mt-1">{errors.email.message}</p>
                )}
              </div>
              <div
                data-aos="fade-up"
                data-aos-delay="300"
                className="relative group"
              >
                <label htmlFor="contact-message" className="mb-2 block text-sm font-medium text-primary">Message</label>
                <MessageSquare className="absolute left-4 top-12 w-5 h-5 text-muted group-focus-within:text-primary transition-colors" aria-hidden="true" />
                <textarea
                  id="contact-message"
                  aria-invalid={errors.message ? "true" : undefined}
                  aria-describedby={errors.message ? "contact-message-error" : undefined}
                  placeholder="Type your message here..."
                  maxLength={2000}
                  {...register('message', {
                    required: 'Message is required',
                    minLength: {
                      value: 10,
                      message: 'Message must be at least 10 characters',
                    },
                  })}
                  disabled={isSubmitting}
                  className="w-full resize-none p-4 pl-12 bg-soft rounded-xl border border-edge placeholder-muted text-primary focus:outline-none focus:ring-2 focus:ring-edge-strong focus:border-edge-strong transition-all duration-300 hover:border-edge-strong h-[9.9rem] disabled:opacity-50"
                />
                {errors.message && (
                  <p id="contact-message-error" role="alert" className="text-red-400 text-xs mt-1">{errors.message.message}</p>
                )}
              </div>
              <button
                data-aos="fade-up"
                data-aos-delay="400"
                type="submit"
                disabled={isSubmitting}
                className="w-full bg-invert text-invert-text py-4 rounded-xl font-semibold transition-all duration-300 hover:bg-invert-hover active:scale-[0.98] flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100"
              >
                <Send className="w-5 h-5" aria-hidden="true" />
                {isSubmitting ? 'Sending...' : 'Send Message'}
              </button>
            </form>

            <div className="flex items-center gap-4 mt-10" aria-hidden="true">
              <span className="h-px flex-1 bg-edge" />
              <span className="text-xs uppercase tracking-wider text-muted">or</span>
              <span className="h-px flex-1 bg-edge" />
            </div>

            <div className="mt-6 flex justify-center space-x-6">
              <SocialLinks />
            </div>
          </div>

          <div className="bg-surface rounded-3xl p-3 py-3 md:p-10 md:py-8 border border-edge transition-all duration-500 hover:border-edge-strong">
            <Komentar />
          </div>
        </div>
      </div>
    </div>
  );
};

export default ContactPage;