import React from 'react';
import {
  Building2,
  Hospital,
  UserCircle,
  ArrowRight,
  ShieldCheck,
  FileWarning,
  CheckCircle2,
  ClipboardList,
} from 'lucide-react';
import { DemoUser } from '../types';
import { DEMO_USERS, ORGANISATIONS } from '../data/seedData';
import { MedLinkLogo } from '../components/Badges';

interface LoginPageProps {
  onSelectUser: (user: DemoUser) => void;
}

export const LoginPage: React.FC<LoginPageProps> = ({ onSelectUser }) => {
  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      {/* Left Brand Panel */}
      <div className="lg:w-[46%] bg-navy-900 text-white px-6 py-10 sm:px-12 lg:py-16 flex flex-col justify-between relative overflow-hidden">
        {/* Subtle decorative gradient */}
        <div
          className="pointer-events-none absolute -top-24 -right-24 h-80 w-80 rounded-full bg-teal-500/10 blur-3xl"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute -bottom-28 -left-20 h-72 w-72 rounded-full bg-sky-400/10 blur-3xl"
          aria-hidden="true"
        />

        <div className="relative z-10">
          <MedLinkLogo dark />

          <h1 className="mt-10 text-3xl sm:text-4xl font-bold tracking-tight text-white leading-tight">
            Making every healthcare handoff count.
          </h1>

          <p className="mt-4 text-sm sm:text-base text-navy-200 leading-relaxed max-w-lg">
            When patients move between clinics and hospitals, conflicting medications,
            missing lab results, and unclear task ownership put continuity at risk.
            MedLink helps care teams transfer, verify, and follow through on every handoff.
          </p>

          <div className="mt-10 grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-xl">
            <div className="rounded-xl bg-navy-800/70 border border-navy-700/80 p-4">
              <FileWarning className="h-5 w-5 text-teal-400" />
              <h3 className="mt-2.5 text-sm font-semibold text-white">
                Discrepancy Detection
              </h3>
              <p className="mt-1 text-xs text-navy-200 leading-relaxed">
                Flags conflicting doses, allergy mismatches, and missing details linked
                to exact source records.
              </p>
            </div>
            <div className="rounded-xl bg-navy-800/70 border border-navy-700/80 p-4">
              <ClipboardList className="h-5 w-5 text-teal-400" />
              <h3 className="mt-2.5 text-sm font-semibold text-white">
                Shared Accountability
              </h3>
              <p className="mt-1 text-xs text-navy-200 leading-relaxed">
                Tracks pending tests, acknowledgements, and follow-up tasks without
                inventing owners or dates.
              </p>
            </div>
            <div className="rounded-xl bg-navy-800/70 border border-navy-700/80 p-4">
              <ShieldCheck className="h-5 w-5 text-teal-400" />
              <h3 className="mt-2.5 text-sm font-semibold text-white">
                Human-in-the-Loop Safety
              </h3>
              <p className="mt-1 text-xs text-navy-200 leading-relaxed">
                Never silently resolves a medical conflict or makes diagnostic or
                treatment recommendations.
              </p>
            </div>
            <div className="rounded-xl bg-navy-800/70 border border-navy-700/80 p-4">
              <CheckCircle2 className="h-5 w-5 text-teal-400" />
              <h3 className="mt-2.5 text-sm font-semibold text-white">
                Patient Transparency
              </h3>
              <p className="mt-1 text-xs text-navy-200 leading-relaxed">
                Shows patients handoff progress and sharing permissions without exposing
                internal staff notes.
              </p>
            </div>
          </div>
        </div>

        <div className="relative z-10 mt-10 pt-6 border-t border-navy-800 text-xs text-navy-300">
          Hackathon MVP using entirely fictional patient records (seeded with Maya Rao
          and two demo organisations). Data persists locally in your browser.
        </div>
      </div>

      {/* Right Organisation Selection Panel */}
      <div className="flex-1 flex flex-col justify-center px-6 py-10 sm:px-12 lg:px-16">
        <div className="w-full max-w-lg mx-auto">
          <div className="inline-flex items-center gap-2 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-medium text-amber-900">
            <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
            Interactive Demo Environment · No Real Patient Data
          </div>

          <h2 className="mt-4 text-2xl font-bold tracking-tight text-navy-900">
            Select a demo organisation or role
          </h2>
          <p className="mt-1.5 text-sm text-slate-600">
            Choose a perspective to explore the full handoff journey between referring
            clinic, receiving hospital, and patient.
          </p>

          <div className="mt-6 space-y-3">
            {DEMO_USERS.map((user) => {
              const org = ORGANISATIONS.find((o) => o.id === user.organisationId);
              const Icon =
                user.role === 'referring_clinic'
                  ? Building2
                  : user.role === 'receiving_hospital'
                  ? Hospital
                  : UserCircle;
              const accentClass =
                user.role === 'referring_clinic'
                  ? 'bg-navy-50 text-navy-800 border-navy-200'
                  : user.role === 'receiving_hospital'
                  ? 'bg-teal-50 text-teal-800 border-teal-200'
                  : 'bg-sky-50 text-sky-800 border-sky-200';

              return (
                <button
                  key={user.id}
                  onClick={() => onSelectUser(user)}
                  className="w-full text-left card p-4 sm:p-5 transition hover:border-teal-500 hover:shadow-panel group focus:outline-none focus:ring-2 focus:ring-teal-500"
                >
                  <div className="flex items-start gap-4">
                    <div
                      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border ${accentClass}`}
                    >
                      <Icon className="h-5 w-5" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-bold text-navy-900">
                          {org ? org.name : 'Patient View — Maya Rao'}
                        </span>
                        <ArrowRight className="h-4 w-4 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-teal-600 shrink-0" />
                      </div>
                      <div className="mt-0.5 text-xs font-medium text-teal-700">
                        {user.name} · {user.title}
                      </div>
                      <p className="mt-1.5 text-xs text-slate-500 leading-relaxed">
                        {user.description}
                      </p>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="mt-6 rounded-xl border border-slate-200 bg-white p-4 text-xs text-slate-600">
            <div className="font-semibold text-slate-800 mb-1">
              Safety & Scope Notice
            </div>
            MedLink is a care coordination and information-management prototype. It is
            not a diagnostic or treatment system, does not make medication dosage
            recommendations, and is not certified for production clinical compliance.
          </div>
        </div>
      </div>
    </div>
  );
};
