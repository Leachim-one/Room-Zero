import React, { useState } from 'react';
import {
  Code,
  Shield,
  Zap,
  Cpu,
  Layers,
  Award,
  ExternalLink,
  ChevronRight,
  ChevronDown,
  CheckCircle2,
  Circle,
  Lightbulb,
  Sparkles,
  ArrowRight,
  Terminal,
  Activity,
  Globe,
  Lock,
  GitBranch,
} from 'lucide-react';
import SafeHtml from './SafeHtml';

const BLUEPRINT_SPECS = [
  {
    id: 'l22:p:1',
    levelId: 'l22',
    track: 'career',
    title: 'Interactive Modern Portfolio & Dynamic CV Page',
    subtitle: 'Frontend Engineering, Accessibility, JSON Resume & Dynamic PDF Document Compilation',
    category: 'Frontend & Showcase',
    icon: Globe,
    accentColor: 'sky',
    pattern: 'Static Semantic Core + Reactive State Machine + Dynamic Document Engine',
    flow: 'Browser UI ➔ Dark/Light Theme ➔ Filterable Case Studies ➔ JSON Resume ➔ Dynamic PDF Compilation',
    stack: ['React 18', 'Tailwind CSS', 'Vite', 'Lucide Icons', 'JSON Resume Schema', 'Lighthouse 95+'],
    phases: [
      {
        num: '01',
        title: 'Semantic Core & JSON Schema',
        desc: 'Establish a single-source-of-truth JSON resume schema covering work experience, core competencies, verified skills, and project case studies.',
      },
      {
        num: '02',
        title: 'Accessible & Responsive Architecture',
        desc: 'Construct a mobile-first interface adhering strictly to WCAG AA contrast rules, full keyboard tab navigation, and zero layout shift (CLS < 0.05).',
      },
      {
        num: '03',
        title: 'Dynamic PDF Compilation',
        desc: 'Implement client-side PDF document generation directly from the JSON resume schema with print styling, avoiding server roundtrips.',
      },
      {
        num: '04',
        title: 'Project Case Studies & Audit Verification',
        desc: 'Embed interactive architecture diagrams, live demonstration links, and run an automated Lighthouse audit ensuring 95+ across all 4 categories.',
      },
    ],
  },
  {
    id: 'l11:p:2',
    levelId: 'l11',
    track: 'specialize',
    title: 'Full-Stack Real-Time Multiplayer Chess Application',
    subtitle: 'Authoritative WebSocket Room Engine, chess.js Move Validation & Stockfish AI Orchestration',
    category: 'Real-Time & Engines',
    icon: Zap,
    accentColor: 'amber',
    pattern: 'Authoritative WebSocket Room Broker + Background Stockfish UCI Subprocess',
    flow: 'Client Browser ➔ WebSocket Gateway ➔ chess.js Rule Validation ➔ Countdown Clocks ➔ Stockfish Engine',
    stack: ['Node.js', 'Socket.io', 'chess.js', 'Stockfish UCI', 'React 18', 'Tailwind CSS', 'Redis Adapter'],
    phases: [
      {
        num: '01',
        title: 'Authoritative Room Engine',
        desc: 'Set up Socket.io server-side game rooms with matchmaking, spectator support, and reliable disconnect/reconnect state preservation.',
      },
      {
        num: '02',
        title: 'Board State & Rules Validation',
        desc: 'Enforce all legal chess mechanics with chess.js (check, checkmate, stalemate, 50-move rule, three-fold repetition). Never trust client move claims.',
      },
      {
        num: '03',
        title: 'Synchronized Chess Clocks',
        desc: 'Build server-tracked millisecond countdown clocks for Bullet, Blitz, and Rapid with turn toggling, increment support, and timeout forfeit handlers.',
      },
      {
        num: '04',
        title: 'Stockfish UCI AI & Game Review',
        desc: 'Interface Node.js with Stockfish engine via standard UCI protocol over stdio for single-player practice, plus PGN/FEN serialization and Elo updates.',
      },
    ],
  },
  {
    id: 'l9:p:3',
    levelId: 'l9',
    track: 'core',
    title: 'Enterprise Hardened Auth & Security Gateway',
    subtitle: 'Zero-Trust Architecture, Argon2id, JWT+RTR in httpOnly Cookies, MFA & Audit Trails',
    category: 'Defensive Architecture & Security',
    icon: Shield,
    accentColor: 'emerald',
    pattern: 'Zero-Trust Perimeter + Token Rotation (RTR) + Cryptographic Audit Trail',
    flow: 'Request ➔ Helmet/CORS ➔ Redis Sliding-Window Throttler ➔ JWT + RTR ➔ Argon2id / 2FA TOTP ➔ Tamper-Evident Audit Log',
    stack: ['Node.js', 'Express', 'Redis', 'Argon2id', 'RFC 6238 TOTP', 'Helmet', 'Zod', 'AES-256-GCM'],
    phases: [
      {
        num: '01',
        title: 'Threat Modeling & Perimeter Hardening',
        desc: 'Conduct STRIDE threat analysis, configure Helmet security headers (strict CSP, HSTS preload), fine-grained CORS origin locking, and TLS 1.3.',
      },
      {
        num: '02',
        title: 'Hardened JWT & Refresh Token Rotation',
        desc: 'Store short-lived JWTs (15 min) in memory and rotating refresh tokens in httpOnly, SameSite=Strict cookies with instant reuse revocation in Redis.',
      },
      {
        num: '03',
        title: 'Multi-Factor TOTP & Rate Limiting',
        desc: 'Implement RFC 6238 time-based authenticator (2FA) pairing with QR codes, plus Redis sliding-window IP/account rate limiters with 5-strike lockouts.',
      },
      {
        num: '04',
        title: 'Tamper-Evident Audit Logging',
        desc: 'Record structured security audit events (auth failures, privilege escalations, IP shifts) with cryptographic chaining and AES-256-GCM PII encryption.',
      },
    ],
  },
  {
    id: 'l24:p:1',
    levelId: 'l24',
    track: 'specialize',
    title: 'High-Throughput Scalable Task & Event Processing Engine',
    subtitle: 'Horizontally Scalable Distributed Pipeline, BullMQ, Worker Concurrency & Real-Time Telemetry',
    category: 'Systems Scaling & Distribution',
    icon: Cpu,
    accentColor: 'indigo',
    pattern: 'Decoupled Event Producers + Distributed BullMQ Queue + Multi-Threaded Consumer Pool',
    flow: 'API Ingestion Gateway ➔ Redis Cluster (BullMQ) ➔ Worker Process Pool ➔ Idempotency Guard ➔ Live Telemetry Stream',
    stack: ['Node.js', 'Redis', 'BullMQ', 'Worker Threads', 'Socket.io Telemetry', 'Prometheus Metrics'],
    phases: [
      {
        num: '01',
        title: 'Queue Architecture & Producer Isolation',
        desc: 'Separate web request handling from heavy background execution by deploying Redis BullMQ queues with backpressure flow controls.',
      },
      {
        num: '02',
        title: 'Concurrency & Idempotency Control',
        desc: 'Scale worker concurrency across CPU cores while guaranteeing exactly-once execution via unique client idempotency keys stored in Redis.',
      },
      {
        num: '03',
        title: 'Fault Isolation & Dead-Letter Queues',
        desc: 'Configure exponential backoff retries with randomized jitter, routing permanently failing payloads into dedicated Dead-Letter Queues (DLQ).',
      },
      {
        num: '04',
        title: 'Live Telemetry & Health Dashboard',
        desc: 'Stream queue metrics (throughput/sec, job latency, worker CPU, memory pressure) to a real-time reactive monitoring dashboard.',
      },
    ],
  },
  {
    id: 'boss:p:0',
    levelId: 'boss',
    track: 'boss',
    title: 'The Sovereign Enterprise Full-Stack System (Final Boss)',
    subtitle: 'The Capstone Enterprise Platform: Uniting Defensive Security, Real-Time Sync & Scalable Infrastructure',
    category: 'Capstone Enterprise System',
    icon: Award,
    accentColor: 'violet',
    pattern: 'Sovereign Distributed Architecture — Unified Defense, Real-Time Mechanics & Distributed Pipelines',
    flow: 'Unified Ecosystem: Hardened Perimeter + Authoritative Real-Time Engine + High-Throughput Queue + Portfolio Showcase',
    stack: ['Full MERN/PERN Stack', 'Redis Cluster', 'WebSockets', 'Docker Compose', 'CI/CD Pipeline', 'Groq AI'],
    phases: [
      {
        num: '01',
        title: 'Domain Architecture & Bounded Contexts',
        desc: 'Architect a clean modular monolith with strictly isolated domain boundaries for Security, Real-Time Events, Job Queues, and User Analytics.',
      },
      {
        num: '02',
        title: 'Subsystem Orchestration',
        desc: 'Integrate the Zero-Trust Auth Gateway with the Real-Time WebSocket Engine and the Distributed Background Worker Pipeline.',
      },
      {
        num: '03',
        title: 'Containerization & Observability',
        desc: 'Package the full topology with Docker Compose, automated CI test suites (unit, integration, E2E), health probes, and structured JSON logs.',
      },
      {
        num: '04',
        title: 'Live Deployment & Architectural Dossier',
        desc: 'Deploy the system with zero-downtime rolling deploys and publish an in-depth architectural case study demonstrating real system benchmarks.',
      },
    ],
  },
];

export const ProjectBlueprintGallery = ({
  levelsOverview = [],
  completedItemMap = {},
  togglingId = null,
  handleToggle = () => {},
  onOpenReview = () => {},
  onJumpToLevel = () => {},
  revealedHints = {},
  onRevealHint = () => {},
}) => {
  const [selectedBlueprintId, setSelectedBlueprintId] = useState(BLUEPRINT_SPECS[0].id);
  const [expandedSection, setExpandedSection] = useState('requirements'); // 'requirements' | 'blueprint' | 'hints'

  // Find the selected spec and its database counterpart
  const currentSpec = BLUEPRINT_SPECS.find((s) => s.id === selectedBlueprintId) || BLUEPRINT_SPECS[0];
  const targetLevel = levelsOverview.find((l) => l.levelId === currentSpec.levelId);
  const targetProject = targetLevel?.projects?.find((p) => p.id === currentSpec.id) || {
    id: currentSpec.id,
    name: currentSpec.title,
    tier: currentSpec.id.includes('boss') ? 'Tier Boss' : currentSpec.id.includes('l22') ? 'Tier II' : 'Tier III',
    brief: currentSpec.subtitle,
    portfolio: true,
    reqs: [],
    hints: [],
  };

  const reqs = targetProject.reqs || [];
  const completedReqsCount = reqs.filter((r) => completedItemMap[r.id]?.completed).length;
  const totalReqsCount = reqs.length;
  const progressPct = totalReqsCount > 0 ? Math.round((completedReqsCount / totalReqsCount) * 100) : 0;
  const isAllCompleted = totalReqsCount > 0 && completedReqsCount === totalReqsCount;
  const hintsCount = completedItemMap[targetProject.id]?.hintsUsed || 0;
  const isHintRevealed = Boolean(revealedHints[targetProject.id]);

  return (
    <div className="space-y-8 animate-fadeIn font-mono">
      {/* Blueprint Header */}
      <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs text-sky-500 uppercase tracking-wider font-bold">
              <Cpu className="w-4 h-4" />
              <span>Crucible Systems Lab // Practical Builds & Architectural Blueprints</span>
            </div>
            <h2 className="text-xl font-bold text-slate-900 dark:text-white">
              Production-Grade Software Engineering Projects
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-2xl leading-relaxed">
              Step-by-step blueprints, system architectures, interactive requirement checklists, and AI architectural reviews for your portfolio pieces.
            </p>
          </div>

          <div className="flex items-center gap-2 bg-slate-100 dark:bg-slate-900 p-2 rounded-xl border border-slate-200 dark:border-slate-800">
            <span className="text-[10px] text-slate-400 uppercase font-bold px-2">
              Flagship Builds:
            </span>
            <span className="text-xs font-bold text-slate-900 dark:text-white px-2 py-0.5 rounded bg-white dark:bg-slate-800 shadow-xs">
              5 Core Blueprints
            </span>
          </div>
        </div>
      </div>

      {/* Blueprint Selection Pills */}
      <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
        {BLUEPRINT_SPECS.map((spec) => {
          const isSelected = spec.id === selectedBlueprintId;
          const Icon = spec.icon;
          const lvl = levelsOverview.find((l) => l.levelId === spec.levelId);
          const proj = lvl?.projects?.find((p) => p.id === spec.id);
          const pReqs = proj?.reqs || [];
          const done = pReqs.filter((r) => completedItemMap[r.id]?.completed).length;
          const total = pReqs.length;
          const pct = total > 0 ? Math.round((done / total) * 100) : 0;

          return (
            <button
              key={spec.id}
              type="button"
              onClick={() => setSelectedBlueprintId(spec.id)}
              className={`p-4 rounded-xl border text-left transition-all relative flex flex-col justify-between gap-3 ${
                isSelected
                  ? 'border-sky-500 bg-sky-500/5 dark:bg-sky-950/20 shadow-md ring-1 ring-sky-500'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 hover:border-slate-300 dark:hover:border-slate-700'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <div
                    className={`w-7 h-7 rounded-lg flex items-center justify-center ${
                      isSelected
                        ? 'bg-sky-500 text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                  <span className="text-[9px] uppercase font-bold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500">
                    {spec.category.split(' ')[0]}
                  </span>
                </div>
                <h4 className="text-xs font-bold text-slate-900 dark:text-white line-clamp-2 leading-tight">
                  {spec.title}
                </h4>
              </div>

              <div>
                <div className="flex items-center justify-between text-[10px] text-slate-400 mb-1">
                  <span>Progress</span>
                  <span className="font-bold text-slate-700 dark:text-slate-300">{pct}%</span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full transition-all duration-300 ${
                      pct === 100 ? 'bg-emerald-500' : 'bg-sky-500'
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Main Selected Blueprint Dossier */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] p-6 shadow-sm space-y-6">
        {/* Blueprint Title & Telemetry Header */}
        <div className="space-y-4 border-b border-slate-100 dark:border-slate-800 pb-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="px-2.5 py-0.5 rounded text-[10px] font-bold uppercase bg-sky-100 dark:bg-sky-950/60 text-sky-700 dark:text-sky-400">
                {currentSpec.category}
              </span>
              <span className="text-slate-400">•</span>
              <span className="px-2.5 py-0.5 rounded text-[10px] font-bold uppercase bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400">
                {targetProject.tier}
              </span>
              <span className="text-slate-400">•</span>
              <span className="text-slate-500 text-[11px] flex items-center gap-1 font-semibold">
                <span>Curriculum:</span>
                <span className="text-slate-800 dark:text-slate-200">
                  {targetLevel ? targetLevel.title : currentSpec.levelId.toUpperCase()}
                </span>
              </span>
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => onJumpToLevel(currentSpec.levelId, currentSpec.track)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-sky-400 text-slate-700 dark:text-slate-300 hover:text-sky-500 text-xs font-bold flex items-center gap-1.5 transition-all"
              >
                <span>Jump to Level</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={() => onOpenReview(targetProject, currentSpec.levelId)}
                className="px-4 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold flex items-center gap-2 shadow-sm transition-all"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>AI Architectural Review</span>
              </button>
            </div>
          </div>

          <div>
            <h3 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              {currentSpec.title}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
              {currentSpec.subtitle}
            </p>
          </div>

          {/* Architecture Pipeline Flow Box */}
          <div className="p-4 rounded-xl border border-sky-500/20 bg-gradient-to-r from-sky-500/5 via-transparent to-transparent space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[10px] uppercase font-bold text-sky-500 flex items-center gap-1.5">
                <GitBranch className="w-3.5 h-3.5" />
                <span>System Architecture Pattern: {currentSpec.pattern}</span>
              </span>
              <span className="text-[10px] text-slate-400">Production Verified Topology</span>
            </div>

            <div className="p-2.5 rounded-lg bg-white/80 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 text-[11px] text-slate-700 dark:text-slate-300 font-mono overflow-x-auto">
              <div className="flex items-center gap-2 shrink-0">
                <Activity className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                <span>Flow:</span>
                <span className="text-sky-600 dark:text-sky-400 font-bold">{currentSpec.flow}</span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span className="text-[10px] uppercase font-bold text-slate-400 mr-1">Recommended Stack:</span>
              {currentSpec.stack.map((item) => (
                <span
                  key={item}
                  className="px-2 py-0.5 rounded text-[10px] bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold"
                >
                  {item}
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* Blueprint View Tabs: Requirements vs Architectural Blueprint vs Hints */}
        <div className="space-y-4">
          <div className="flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-2">
            <button
              type="button"
              onClick={() => setExpandedSection('requirements')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-2 ${
                expandedSection === 'requirements'
                  ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950 shadow-sm'
                  : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>
                Requirements Checklist ({completedReqsCount}/{totalReqsCount})
              </span>
            </button>

            <button
              type="button"
              onClick={() => setExpandedSection('blueprint')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-2 ${
                expandedSection === 'blueprint'
                  ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950 shadow-sm'
                  : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Terminal className="w-3.5 h-3.5" />
              <span>Step-by-Step Build Order (4 Phases)</span>
            </button>

            <button
              type="button"
              onClick={() => setExpandedSection('hints')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-2 ${
                expandedSection === 'hints'
                  ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950 shadow-sm'
                  : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Lightbulb className="w-3.5 h-3.5" />
              <span>Architectural Cautions & Hints</span>
            </button>
          </div>

          {/* Section 1: Interactive Requirements Checklist */}
          {expandedSection === 'requirements' && (
            <div className="space-y-3 animate-fadeIn">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>Check off requirements as you build and verify your system:</span>
                <span className="font-bold">{progressPct}% Complete</span>
              </div>

              {reqs.length === 0 ? (
                <p className="text-xs text-slate-400 italic">No requirements registered for this project.</p>
              ) : (
                <div className="space-y-2">
                  {reqs.map((req, rIdx) => {
                    const isChecked = Boolean(completedItemMap[req.id]?.completed);
                    const isBusy = togglingId === req.id;

                    return (
                      <div
                        key={req.id || rIdx}
                        onClick={() => handleToggle(req.id, 'requirement', currentSpec.levelId)}
                        className={`p-3.5 rounded-xl border transition-all cursor-pointer flex items-start gap-3.5 select-none ${
                          isChecked
                            ? 'border-emerald-500/40 bg-emerald-500/5 dark:bg-emerald-950/10'
                            : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-white dark:bg-slate-900/40'
                        }`}
                      >
                        <button
                          type="button"
                          disabled={isBusy}
                          className="mt-0.5 shrink-0 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                        >
                          {isChecked ? (
                            <CheckCircle2 className="w-5 h-5 text-emerald-500" />
                          ) : (
                            <Circle className="w-5 h-5 text-slate-400" />
                          )}
                        </button>

                        <div className="flex-1">
                          <SafeHtml
                            content={req.text}
                            className={`text-xs leading-relaxed ${
                              isChecked
                                ? 'line-through text-slate-400 dark:text-slate-500'
                                : 'text-slate-800 dark:text-slate-200'
                            }`}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Section 2: Step-by-Step Build Order (4 Phases) */}
          {expandedSection === 'blueprint' && (
            <div className="space-y-3 animate-fadeIn">
              <span className="text-[10px] text-slate-400 uppercase font-bold block mb-2">
                Recommended Implementation Sequence:
              </span>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {currentSpec.phases.map((phase) => (
                  <div
                    key={phase.num}
                    className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 space-y-1.5"
                  >
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-sky-500/10 text-sky-500">
                        Phase {phase.num}
                      </span>
                      <h4 className="text-xs font-bold text-slate-900 dark:text-white">
                        {phase.title}
                      </h4>
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                      {phase.desc}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Section 3: Architectural Hints & Cautions */}
          {expandedSection === 'hints' && (
            <div className="space-y-4 animate-fadeIn">
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-500">
                  Senior engineer notes, common failure patterns, and architectural trade-offs:
                </span>
                {!isHintRevealed && (
                  <button
                    type="button"
                    onClick={() => onRevealHint(targetProject.id, currentSpec.levelId)}
                    className="px-3 py-1 rounded-lg bg-sky-500/10 hover:bg-sky-500/20 text-sky-600 dark:text-sky-400 text-xs font-bold"
                  >
                    Reveal Cautions & Hints
                  </button>
                )}
              </div>

              {isHintRevealed ? (
                <div className="space-y-3">
                  <div className="p-4 rounded-xl border border-amber-500/30 bg-amber-500/5 space-y-2">
                    <span className="text-[10px] uppercase font-bold text-amber-600 dark:text-amber-400 flex items-center gap-1.5">
                      <Lightbulb className="w-3.5 h-3.5" />
                      <span>Project Architectural Notes (Hints Used: {hintsCount}):</span>
                    </span>
                    <ul className="list-disc list-inside space-y-1.5 text-slate-700 dark:text-slate-300 text-xs">
                      {(targetProject.hints || []).map((hint, hIdx) => (
                        <li key={hIdx}>
                          <SafeHtml content={hint} />
                        </li>
                      ))}
                    </ul>
                  </div>

                  {targetProject.stretch && (
                    <div className="p-3.5 rounded-xl border border-violet-500/30 bg-violet-500/5 space-y-1 text-xs">
                      <span className="text-[10px] uppercase font-bold text-violet-500 block">
                        Senior Stretch Goal:
                      </span>
                      <SafeHtml content={targetProject.stretch} className="text-slate-700 dark:text-slate-300 text-[11px]" />
                    </div>
                  )}
                </div>
              ) : (
                <div className="p-6 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 text-center text-xs text-slate-400">
                  Click "Reveal Cautions & Hints" to inspect senior design guidelines and avoid common architecture traps.
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default ProjectBlueprintGallery;
