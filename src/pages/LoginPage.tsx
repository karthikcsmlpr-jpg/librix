import React from 'react';
import { BookOpen, QrCode, ShieldCheck, BarChart3, ArrowRight } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';

export const LoginPage: React.FC = () => {
  const { signInWithGoogle, authError, loading } = useAuth();

  return (
    <div className="min-h-screen bg-[#F7F6F2] text-[#0F1F3D] flex flex-col lg:flex-row">
      {/* Left Column: Academic Editorial Login */}
      <div className="flex-1 flex flex-col justify-between p-6 sm:p-12 lg:p-16 max-w-2xl">
        <div className="flex items-center justify-between">
          <span className="font-display text-2xl font-bold tracking-tight text-[#0F1F3D]">
            LIBRIX
          </span>
          <span className="text-xs text-[#5B677D]">College Library Operations</span>
        </div>

        <div className="my-12 lg:my-0">
          <p className="text-xs font-medium text-[#C2592B] tracking-wide mb-3">
            Central Academic Circulation & Catalogue
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#0F1F3D] leading-[1.15]">
            Precision circulation for modern university libraries.
          </h1>
          <p className="mt-4 text-base text-[#5B677D] leading-relaxed max-w-lg">
            Manage multi-copy inventories, issue and verify physical books with cryptographic QR
            labels, track student reservations, and automate overdue fine ledgers from one unified
            system.
          </p>

          <div className="mt-8">
            <button
              type="button"
              onClick={signInWithGoogle}
              disabled={loading}
              className="inline-flex items-center justify-center gap-3 px-6 py-3.5 bg-[#C2592B] hover:bg-[#A64820] disabled:opacity-60 text-white text-sm font-medium rounded-lg transition-colors whitespace-nowrap"
            >
              <span>Sign in with Institutional Google Account</span>
              <ArrowRight className="w-4 h-4" />
            </button>

            {authError && (
              <div className="mt-4 p-3.5 rounded-lg bg-[#B91C1C]/8 border border-[#B91C1C]/20 text-xs text-[#B91C1C]">
                {authError}
              </div>
            )}

            <p className="mt-4 text-xs text-[#5B677D]">
              Role-based access is enforced server-side. Administrators unlock full catalog, QR
              desk, and reporting workflows; students access self-service borrowing and
              reservations.
            </p>
          </div>

          <div className="mt-10 pt-8 border-t border-[#0F1F3D]/10 grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div className="flex items-start gap-3">
              <QrCode className="w-4 h-4 text-[#C2592B] mt-0.5 shrink-0" />
              <div>
                <p className="text-sm font-semibold text-[#0F1F3D]">Unique Copy QR Tokens</p>
                <p className="text-xs text-[#5B677D] mt-0.5">
                  Every physical copy carries an accession number and unpredictable QR token.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <ShieldCheck className="w-4 h-4 text-[#C2592B] mt-0.5 shrink-0" />
              <div>
                <p className="text-sm font-semibold text-[#0F1F3D]">Transaction-Safe Loans</p>
                <p className="text-xs text-[#5B677D] mt-0.5">
                  PostgreSQL row-level locking prevents duplicate concurrent book issues.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <BookOpen className="w-4 h-4 text-[#C2592B] mt-0.5 shrink-0" />
              <div>
                <p className="text-sm font-semibold text-[#0F1F3D]">Automated Queue Priority</p>
                <p className="text-xs text-[#5B677D] mt-0.5">
                  Returned copies automatically hold for the next student in the reservation queue.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <BarChart3 className="w-4 h-4 text-[#C2592B] mt-0.5 shrink-0" />
              <div>
                <p className="text-sm font-semibold text-[#0F1F3D]">Live Reports & CSV</p>
                <p className="text-xs text-[#5B677D] mt-0.5">
                  Export borrowing trends, overdue logs, and fine ledgers in one click.
                </p>
              </div>
            </div>
          </div>
        </div>

        <p className="text-xs text-[#5B677D]">
          LIBRIX Academic Library Suite · PostgreSQL &amp; Firebase Auth
        </p>
      </div>

      {/* Right Column: Editorial Library Architecture Image */}
      <div className="lg:w-[48%] relative min-h-[280px] lg:min-h-screen bg-[#0F1F3D] overflow-hidden">
        <img
          src="/src/assets/images/library_reading_room_1796311327327.jpg"
          alt="University library reading room"
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover opacity-90"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0F1F3D]/80 via-[#0F1F3D]/20 to-transparent flex items-end p-8 sm:p-12">
          <div className="text-white max-w-md">
            <p className="font-mono-tabular text-xs text-white/75">
              Circulation · Inventory · Analytics
            </p>
            <p className="font-display text-xl font-semibold mt-1.5 leading-snug">
              Built for engineering colleges, department collections, and campus circulation desks.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
