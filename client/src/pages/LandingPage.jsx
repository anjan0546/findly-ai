import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Laptop,
  Lock,
  QrCode,
  ScanSearch,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { Button } from '../components/common/Button';
import { Badge } from '../components/common/Badge';
import { Card } from '../components/common/Card';
import { AnimatedScore } from '../components/common/AnimatedScore';
import { useAuth } from '../context/AuthContext';

export function LandingPage() {
  const { isAuthenticated } = useAuth();
  const [activeStage, setActiveStage] = useState('matching');

  return (
    <div className="bg-[#F7FAFF]">
      {/* Hero Section */}
      <section className="relative overflow-hidden bg-gradient-to-b from-white via-[#F7FAFF] to-[#EAF3FF]/60 pb-20 pt-12 lg:pt-20">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 right-0 h-96 w-96 rounded-full bg-[#60A5FA]/15 blur-3xl"
        />

        <div className="relative mx-auto max-w-6xl px-4 sm:px-6">
          <div className="grid items-center gap-12 lg:grid-cols-12">
            <div className="lg:col-span-6">
              <Badge variant="blue" className="px-3 py-1">
                <Sparkles className="h-3.5 w-3.5" />
                Intelligence meets simplicity
              </Badge>

              <h1 className="mt-5 text-4xl font-extrabold tracking-tight text-[#102A56] sm:text-5xl sm:leading-[1.1]">
                Lost something?
                <br />
                <span className="bg-gradient-to-r from-[#2563EB] to-[#60A5FA] bg-clip-text text-transparent">
                  Let AI bring it back.
                </span>
              </h1>

              <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-600 sm:text-lg">
                Intelligent visual matching and secure ownership verification for a smarter campus
                recovery experience.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3.5">
                <Link to={isAuthenticated ? '/report' : '/register'}>
                  <Button size="lg">
                    Report an Item
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </Link>
                <a href="#workflow">
                  <Button variant="secondary" size="lg">
                    Explore AI Matching
                  </Button>
                </a>
              </div>

              <div className="mt-8 flex flex-wrap items-center gap-6 border-t border-blue-100 pt-6 text-xs font-medium text-slate-500">
                <span className="flex items-center gap-1.5">
                  <ShieldCheck className="h-4 w-4 text-[#2563EB]" />
                  Organization-isolated records
                </span>
                <span className="flex items-center gap-1.5">
                  <Lock className="h-4 w-4 text-[#2563EB]" />
                  Private finder evidence
                </span>
                <span className="flex items-center gap-1.5">
                  <QrCode className="h-4 w-4 text-[#2563EB]" />
                  Single-use QR handover
                </span>
              </div>
            </div>

            {/* Product-Style AI Visual Scanning Preview */}
            <div className="lg:col-span-6">
              <div className="rounded-3xl border border-blue-100 bg-white/95 p-5 shadow-card-hover backdrop-blur-sm sm:p-6">
                <div className="flex items-center justify-between border-b border-blue-50 pb-3.5">
                  <div className="flex items-center gap-2">
                    <ScanSearch className="h-4 w-4 text-[#2563EB]" />
                    <span className="text-xs font-semibold text-[#102A56]">
                      AI Visual Matching Engine
                    </span>
                  </div>
                  <Badge variant="blue">Live Workflow Preview</Badge>
                </div>

                {/* Lost + Found Side-by-Side with Scanning Line */}
                <div className="mt-4 grid grid-cols-2 gap-3">
                  <div className="relative overflow-hidden rounded-2xl border border-blue-100 bg-[#F7FAFF] p-3.5">
                    <div className="flex items-center justify-between">
                      <Badge variant="error">Lost</Badge>
                      <span className="text-[11px] text-slate-400">Library</span>
                    </div>
                    <div className="relative mt-3 flex h-24 items-center justify-center overflow-hidden rounded-xl bg-white">
                      <Laptop className="h-10 w-10 text-[#102A56]/70" strokeWidth={1.5} />
                      <div
                        aria-hidden="true"
                        className="animate-scan-line absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r from-transparent via-[#2563EB] to-transparent"
                      />
                    </div>
                    <p className="mt-2.5 truncate text-xs font-semibold text-[#102A56]">
                      HP Pavilion 14 (12th Gen)
                    </p>
                    <p className="text-[11px] text-slate-500">Silver • Black sleeve</p>
                  </div>

                  <div className="relative overflow-hidden rounded-2xl border border-blue-100 bg-[#F7FAFF] p-3.5">
                    <div className="flex items-center justify-between">
                      <Badge variant="success">Found</Badge>
                      <span className="text-[11px] text-slate-400">Innovation Lab</span>
                    </div>
                    <div className="relative mt-3 flex h-24 items-center justify-center overflow-hidden rounded-xl bg-white">
                      <Laptop className="h-10 w-10 text-[#2563EB]" strokeWidth={1.5} />
                      <div
                        aria-hidden="true"
                        className="animate-scan-line absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r from-transparent via-[#60A5FA] to-transparent"
                      />
                    </div>
                    <p className="mt-2.5 truncate text-xs font-semibold text-[#102A56]">
                      Silver HP Laptop
                    </p>
                    <p className="text-[11px] text-slate-500">Intel 12th Gen badge</p>
                  </div>
                </div>

                {/* Interactive Stage Selector */}
                <div className="mt-4 grid grid-cols-3 gap-2">
                  {[
                    { id: 'matching', label: 'AI Analysis' },
                    { id: 'verify', label: 'Verification' },
                    { id: 'qr', label: 'QR Handover' },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActiveStage(tab.id)}
                      className={`rounded-xl px-3 py-2 text-xs font-semibold transition-all duration-150 ${
                        activeStage === tab.id
                          ? 'bg-[#2563EB] text-white shadow-sm'
                          : 'bg-[#EFF6FF] text-[#102A56] hover:bg-blue-100'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <div className="mt-3 rounded-2xl border border-blue-100 bg-[#EFF6FF]/60 p-4">
                  {activeStage === 'matching' && (
                    <div className="flex items-center justify-between gap-4">
                      <div>
                        <p className="text-xs font-semibold text-[#102A56]">
                          Visually Consistent Match
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-600">
                          Heuristic similarity across brand, color &amp; campus zone (not ownership
                          proof).
                        </p>
                      </div>
                      <span className="shrink-0 text-xl font-extrabold text-[#2563EB]">
                        <AnimatedScore value={88} />
                      </span>
                    </div>
                  )}
                  {activeStage === 'verify' && (
                    <div className="flex items-center justify-between gap-4">
                      <div>
                        <p className="text-xs font-semibold text-[#102A56]">
                          Private Evidence Challenge
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-600">
                          Claimant answers hidden finder questions; human reviewer approves.
                        </p>
                      </div>
                      <Badge variant="blue">Human-Gated</Badge>
                    </div>
                  )}
                  {activeStage === 'qr' && (
                    <div className="flex items-center justify-between gap-4">
                      <div>
                        <p className="text-xs font-semibold text-[#102A56]">
                          5-Minute Single-Use QR Pass
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-600">
                          Finder scans receiver QR &amp; both confirm physical handover.
                        </p>
                      </div>
                      <Badge variant="success">Mutual Confirm</Badge>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* How FINDLY AI Works */}
      <section id="workflow" className="border-t border-blue-100 bg-white py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="max-w-2xl">
            <Badge variant="blue">Campus Recovery Workflow</Badge>
            <h2 className="mt-3 text-3xl font-bold tracking-tight text-[#102A56]">
              How FINDLY AI works
            </h2>
            <p className="mt-2 text-sm text-slate-600">
              End-to-end intelligent recovery designed specifically for campus trust and privacy.
            </p>
          </div>

          <div className="mt-10 grid gap-6 md:grid-cols-2 lg:grid-cols-4">
            <Card hoverable>
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#2563EB]">
                <ScanSearch className="h-5 w-5" />
              </div>
              <h3 className="mt-4 text-base font-semibold text-[#102A56]">
                1. AI Intake Analysis
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-slate-600">
                Upload a photo and description. Gemini extracts visible brand, color, and tags
                while keeping finder evidence private.
              </p>
            </Card>

            <Card hoverable>
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#2563EB]">
                <Sparkles className="h-5 w-5" />
              </div>
              <h3 className="mt-4 text-base font-semibold text-[#102A56]">
                2. Intelligent Visual Matching
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-slate-600">
                Combines attribute, zone, and visual consistency checks to surface genuine matches
                and filter contradictions.
              </p>
            </Card>

            <Card hoverable>
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                <Lock className="h-5 w-5" />
              </div>
              <h3 className="mt-4 text-base font-semibold text-[#102A56]">
                3. Ownership Verification
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-slate-600">
                Claimants answer private finder-supplied questions, followed by human review before
                any approval.
              </p>
            </Card>

            <Card hoverable>
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#102A56] text-white">
                <QrCode className="h-5 w-5" />
              </div>
              <h3 className="mt-4 text-base font-semibold text-[#102A56]">
                4. QR-Based Handover
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-slate-600">
                Approved receivers present a 5-minute single-use QR pass (or backup OTP) with mutual
                handover confirmation.
              </p>
            </Card>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-blue-100 bg-[#F7FAFF] py-8">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 text-xs text-slate-500 sm:px-6">
          <div className="flex items-center gap-2 font-semibold text-[#102A56]">
            <Building2 className="h-4 w-4 text-[#2563EB]" />
            FINDLY AI — Intelligent Campus Lost &amp; Found
          </div>
          <span className="flex items-center gap-1.5">
            <CheckCircle2 className="h-3.5 w-3.5 text-[#2563EB]" />
            Intelligence meets simplicity
          </span>
        </div>
      </footer>
    </div>
  );
}
