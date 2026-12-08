import { useEffect, useState, memo, useMemo } from "react"
import { Code, Award, Globe, ArrowUpRight } from "lucide-react"
import CVViewerButton from "../components/CVViewerButton"
import LazyImage from "../components/LazyImage"
import useInView from "../hooks/useInView"
import { PROJECTS_CACHE_KEY, goToPortfolioTab } from "../services/portfolio"
import { experienceYearsLabel, totalExperienceMonths } from "../utils/experience"

// Memoized Components
const Header = memo(() => (
  <div className="text-center lg:mb-8 mb-2 px-[5%]">
    <div className="inline-block relative group">
      <h2 
        className="text-4xl md:text-5xl font-bold text-primary" 
        data-aos="zoom-in-up"
        data-aos-duration="600"
      >
        About Me
      </h2>
    </div>
    <p 
      className="mt-2 text-secondary max-w-2xl mx-auto text-xs sm:text-sm md:text-base"
      data-aos="zoom-in-up"
      data-aos-duration="800"
    >
      Transforming ideas into digital experiences
    </p>
  </div>
));
Header.displayName = "Header";

const ProfileImage = memo(() => (
  <div className="flex justify-end items-center sm:p-12 sm:py-0 sm:pb-0 p-0 py-2 pb-2">
    <div 
      className="relative group" 
      data-aos="fade-up"
      data-aos-duration="1000"
    >
      <div className="relative">
        <div className="w-72 h-72 sm:w-80 sm:h-80 rounded-full overflow-hidden border border-edge-strong shadow-2xl transform transition-all duration-700 group-hover:scale-105">
          <div className="absolute inset-0 border-4 border-edge rounded-full z-20 transition-all duration-700 group-hover:border-edge-strong group-hover:scale-105" />
          <LazyImage
            src="/Photo.jpeg"
            alt="Portrait of Niko Dwicahyo Widiyanto, Full-Stack Web Developer and AI Engineer"
            width={640}
            height={640}
            className="w-full h-full object-cover transition-all duration-700 group-hover:scale-110"
          />
        </div>
      </div>
    </div>
  </div>
));
ProfileImage.displayName = "ProfileImage";

const StatCard = memo(({ icon: Icon, value, label, description, animation }) => (
  <div data-aos={animation} data-aos-duration={1300} className="relative group">
    <div className="relative z-10 bg-surface rounded-2xl p-6 border border-edge transition-all duration-300 hover:border-edge-strong hover:bg-elevated h-full flex flex-col justify-between">
      <div className="flex items-center justify-between mb-4">
        <div className="w-16 h-16 rounded-full flex items-center justify-center bg-soft border border-edge">
          <Icon className="w-8 h-8 text-primary" aria-hidden="true" />
        </div>
        <span 
          className="text-4xl font-bold text-primary"
          data-aos="fade-up-left"
          data-aos-duration="1500"
          data-aos-anchor-placement="top-bottom"
        >
          {value === 0 || value === "0" ? "…" : value}
        </span>
      </div>

      <div>
        <p 
          className="text-sm uppercase tracking-wider text-primary mb-2"
          data-aos="fade-up"
          data-aos-duration="800"
          data-aos-anchor-placement="top-bottom"
        >
          {label}
        </p>
        <div className="flex items-center justify-between">
          <p 
            className="text-xs text-muted"
            data-aos="fade-up"
            data-aos-duration="1000"
            data-aos-anchor-placement="top-bottom"
          >
            {description}
          </p>
          <ArrowUpRight className="w-4 h-4 text-muted group-hover:text-primary transition-colors" aria-hidden="true" />
        </div>
      </div>
    </div>
  </div>
));
StatCard.displayName = "StatCard";

const CACHE_TTL = 86400000;
// Months, not years: summed per stint so job gaps never inflate the count.
const EXPERIENCE_MONTHS_KEY = "about_experience_months";
const safeLen = (key) => {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return 0;
    const p = JSON.parse(raw);
    const arr = Array.isArray(p) ? p : p.data;
    if (!Array.isArray(arr)) return 0;
    if (!Array.isArray(p) && p.timestamp && Date.now() - p.timestamp > CACHE_TTL) return -1; // stale
    return arr.length;
  } catch { return 0; }
};

const AboutPage = () => {
  // Counts and the realtime socket are below the fold: wait until the section
  // is actually approached, so a first load never opens Supabase.
  const [inViewRef, inView] = useInView();
  const [counts, setCounts] = useState(() => {
    try {
      const p = Number(localStorage.getItem("about_projects_count")) ||
                (safeLen(PROJECTS_CACHE_KEY) > 0 ? safeLen(PROJECTS_CACHE_KEY) : 0) || 0;
      const c = Number(localStorage.getItem("about_certificates_count")) ||
                (safeLen("certificates") > 0 ? safeLen("certificates") : 0) || 0;
      const e = experienceYearsLabel(Number(localStorage.getItem(EXPERIENCE_MONTHS_KEY)));
      return { projects: p, certificates: c, yearsExperience: e };
    } catch {
      return { projects: 0, certificates: 0, yearsExperience: 0 };
    }
  });
  const [countVersion, setCountVersion] = useState(0);

  useEffect(() => {
    if (!inView) return undefined;
    let unsub;
    let cancelled = false;
    // Dynamic so the Supabase client stays out of the landing chunk.
    import("../utils/realtimeSync")
      .then(({ onPortfolioDataUpdated }) => {
        if (!cancelled) unsub = onPortfolioDataUpdated(() => setCountVersion((v) => v + 1));
      })
      .catch(() => {});
    return () => { cancelled = true; unsub?.(); };
  }, [inView]);

  useEffect(() => {
    if (!inView) return undefined;
    let cancelled = false;
    const fetchCounts = async () => {
      try {
        const { getSupabase } = await import("../supabase");
        const sb = getSupabase();
        if (!sb) return;
        // ponytail: counts from fresh tab caches; experiences are a handful of rows so always refetched
        const cachedP = safeLen(PROJECTS_CACHE_KEY);
        const cachedC = safeLen("certificates");
        const queries = [];
        const keys = [];
        if (cachedP <= 0) { queries.push(sb.from("projects").select("id", { count: "exact", head: true })); keys.push("p"); }
        if (cachedC <= 0) { queries.push(sb.from("certificates").select("id", { count: "exact", head: true })); keys.push("c"); }
        queries.push(sb.from("experiences").select("start_date,end_date")); keys.push("e");
        const results = await Promise.all(queries);
        const byKey = Object.fromEntries(keys.map((k, i) => [k, results[i]]));
        const pResult = byKey.p, cResult = byKey.c, eResult = byKey.e;
        if (cancelled) return;
        const projectCount = pResult
          ? (pResult.error
            ? Number(localStorage.getItem("about_projects_count")) || 0
            : pResult.count)
          : cachedP;
        const certCount = cResult
          ? (cResult.error
            ? Number(localStorage.getItem("about_certificates_count")) || 0
            : cResult.count)
          : cachedC;
        let monthsExp = Number(localStorage.getItem(EXPERIENCE_MONTHS_KEY)) || 0;
        if (!eResult.error && Array.isArray(eResult.data)) {
          monthsExp = totalExperienceMonths(eResult.data);
          localStorage.setItem(EXPERIENCE_MONTHS_KEY, String(monthsExp));
        }
        localStorage.setItem("about_projects_count", String(projectCount));
        localStorage.setItem("about_certificates_count", String(certCount));
        setCounts({ projects: projectCount, certificates: certCount, yearsExperience: experienceYearsLabel(monthsExp) });
      } catch {
        if (!cancelled) {
          const p = Number(localStorage.getItem("about_projects_count")) || 0;
          const c = Number(localStorage.getItem("about_certificates_count")) || 0;
          const e = experienceYearsLabel(Number(localStorage.getItem(EXPERIENCE_MONTHS_KEY)));
          setCounts({ projects: p, certificates: c, yearsExperience: e });
        }
      }
    };
    fetchCounts();
    return () => { cancelled = true; };
  }, [countVersion, inView]);

  // Memoized stats data
  // tab: TABS index in services/portfolio.js (0 Experiences, 1 Projects, 2 Certificates)
  const statsData = useMemo(() => [
    {
      icon: Code,
      value: counts.projects,
      label: "Total Projects",
      description: "Innovative web solutions crafted",
      animation: "fade-right",
      tab: 1,
    },
    {
      icon: Award,
      value: counts.certificates,
      label: "Certificates",
      description: "Professional skills validated",
      animation: "fade-up",
      tab: 2,
    },
    {
      icon: Globe,
      value: counts.yearsExperience,
      label: "Years of Experience",
      description: "Continuous learning journey",
      animation: "fade-left",
      tab: 0,
    },
  ], [counts.projects, counts.certificates, counts.yearsExperience]);

  return (
    <div
      ref={inViewRef}
      className="h-auto pb-[10%] text-primary overflow-hidden px-[5%] sm:px-[5%] lg:px-[10%] scroll-mt-16" 
      id="About"
     itemScope
  itemType="https://schema.org/Person"

    >
      <Header />

      <div className="w-full mx-auto pt-8 sm:pt-12 relative">
        <div className="flex flex-col-reverse lg:grid lg:grid-cols-2 gap-10 lg:gap-16 items-center">
          <div className="space-y-6 text-center lg:text-left">
            <h2 
              className="text-2xl sm:text-3xl lg:text-4xl font-bold text-primary"
              data-aos="fade-right"
              data-aos-duration="1000"
            >
              Hello, I&apos;m
              <span 
                className="block mt-2 text-primary"
                data-aos="fade-right"
                data-aos-duration="1300"
                itemProp="name"
              >
                Niko Dwicahyo Widiyanto
              </span>
            </h2>
            
            <p 
              className="text-sm sm:text-base text-secondary leading-relaxed text-justify pb-4 sm:pb-0"
              data-aos="fade-right"
              data-aos-duration="1500"
            >
              Graduate in Computer Science from Gunadarma University with hands-on experience in Artificial Intelligence, Full-Stack Software Development, 
              and IT Infrastructure through internships at the Financial Services Authority of Indonesia (OJK) and the Ministry of Foreign Affairs of the Republic of Indonesia. 
              Proficient in Python, Go-lang, PHP, JavaScript, and SQL, with experience developing AI-powered solutions and machine learning models, full-stack applications, 
              database and server systems across Windows and Linux environments. Skilled in translating complex technical and organizational requirements into scalable and data-driven solutions.
            </p>
            <p
              className="text-xs sm:text-sm text-secondary"
              data-aos="fade-right"
              data-aos-duration="1500"
            >
              <span className="text-primary font-medium">Based in Depok, Indonesia · Open to remote &amp; on-site · Junior Full-Stack / AI Engineer roles.</span>
            </p>

               {/* Quote Section */}
      <div 
        className="relative bg-surface border border-edge rounded-2xl p-4 my-6"
        data-aos="fade-up"
        data-aos-duration="1700"
      >
        <div className="relative flex items-start gap-3">
          <div className="text-muted mt-0.5">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M14.017 21v-7.391c0-5.704 3.731-9.57 8.983-10.609l.995 2.151c-2.432.917-3.995 3.638-3.995 5.849h4v10h-9.983zm-14.017 0v-7.391c0-5.704 3.748-9.57 9-10.609l.996 2.151c-2.433.917-3.996 3.638-3.996 5.849h4v10h-10z"/>
            </svg>
          </div>
          <blockquote className="text-primary text-center lg:text-left italic font-medium text-sm">
            &quot;Leveraging AI as a professional tool, not a replacement.&quot;
          </blockquote>
        </div>
      </div>

            <div className="flex flex-col lg:flex-row items-center lg:items-start gap-4 lg:gap-4 lg:px-0 w-full">
              <CVViewerButton />
              <a
                href="#Portofolio"
                onClick={() => goToPortfolioTab(1)}
                data-aos="fade-up"
                data-aos-duration="1000"
                className="flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border border-edge-strong px-6 py-2.5 font-medium text-primary transition-all duration-300 hover:bg-soft-strong sm:py-3 lg:w-auto lg:justify-start"
              >
                <Code className="w-4 h-4 sm:w-5 sm:h-5" aria-hidden="true" /> View Projects
              </a>
            </div>
          </div>

          <ProfileImage />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mt-16">
          {statsData.map((stat) => (
            <a key={stat.label} href="#Portofolio" onClick={() => goToPortfolioTab(stat.tab)} className="cursor-pointer block">
              <StatCard {...stat} />
            </a>
          ))}
        </div>
      </div>
    </div>
  );
};

export default AboutPage;
