import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext.tsx';
import { ToastProvider } from './components/ui/Toast.tsx';
import { AppShell } from './components/layout/AppShell.tsx';
import { LoginPage } from './pages/LoginPage.tsx';
import { AdminDashboard } from './pages/admin/AdminDashboard.tsx';
import { BooksCatalogPage } from './pages/admin/BooksCatalogPage.tsx';
import { BookDetailPage } from './pages/admin/BookDetailPage.tsx';
import { PhysicalCopiesPage } from './pages/admin/PhysicalCopiesPage.tsx';
import { QrScannerPage } from './pages/admin/QrScannerPage.tsx';
import { CirculationPage } from './pages/admin/CirculationPage.tsx';
import { StudentsPage } from './pages/admin/StudentsPage.tsx';
import { ReservationsPage } from './pages/admin/ReservationsPage.tsx';
import { FinesPage } from './pages/admin/FinesPage.tsx';
import { ReportsPage } from './pages/admin/ReportsPage.tsx';
import { SettingsPage } from './pages/admin/SettingsPage.tsx';
import { StudentCataloguePage } from './pages/student/StudentCataloguePage.tsx';
import { StudentBorrowingsPage } from './pages/student/StudentBorrowingsPage.tsx';
import { StudentReservationsPage } from './pages/student/StudentReservationsPage.tsx';
import { StudentFinesPage } from './pages/student/StudentFinesPage.tsx';
import { StudentProfilePage } from './pages/student/StudentProfilePage.tsx';

const RequireAdmin: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { profile } = useAuth();
  if (profile?.role !== 'admin') {
    return <Navigate to="/student/catalogue" replace />;
  }
  return <>{children}</>;
};

const RootRouter: React.FC = () => {
  const { firebaseUser, profile, loading, viewMode } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F7F6F2] flex items-center justify-center">
        <div className="text-center space-y-2">
          <p className="font-display text-xl font-bold text-[#0F1F3D]">LIBRIX</p>
          <p className="text-xs text-[#5B677D]">Verifying library session...</p>
        </div>
      </div>
    );
  }

  if (!firebaseUser || !profile) {
    return <LoginPage />;
  }

  const defaultHome =
    profile.role === 'admin' && viewMode === 'admin'
      ? '/admin/dashboard'
      : '/student/catalogue';

  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route path="/" element={<Navigate to={defaultHome} replace />} />

        {/* Admin Routes (Strictly guarded by role === 'admin') */}
        <Route
          path="/admin/dashboard"
          element={
            <RequireAdmin>
              <AdminDashboard />
            </RequireAdmin>
          }
        />
        <Route
          path="/admin/books"
          element={
            <RequireAdmin>
              <BooksCatalogPage />
            </RequireAdmin>
          }
        />
        <Route
          path="/admin/books/:id"
          element={
            <RequireAdmin>
              <BookDetailPage />
            </RequireAdmin>
          }
        />
        <Route
          path="/admin/copies"
          element={
            <RequireAdmin>
              <PhysicalCopiesPage />
            </RequireAdmin>
          }
        />
        <Route
          path="/admin/scanner"
          element={
            <RequireAdmin>
              <QrScannerPage />
            </RequireAdmin>
          }
        />
        <Route
          path="/admin/circulation"
          element={
            <RequireAdmin>
              <CirculationPage />
            </RequireAdmin>
          }
        />
        <Route
          path="/admin/students"
          element={
            <RequireAdmin>
              <StudentsPage />
            </RequireAdmin>
          }
        />
        <Route
          path="/admin/reservations"
          element={
            <RequireAdmin>
              <ReservationsPage />
            </RequireAdmin>
          }
        />
        <Route
          path="/admin/fines"
          element={
            <RequireAdmin>
              <FinesPage />
            </RequireAdmin>
          }
        />
        <Route
          path="/admin/reports"
          element={
            <RequireAdmin>
              <ReportsPage />
            </RequireAdmin>
          }
        />
        <Route
          path="/admin/settings"
          element={
            <RequireAdmin>
              <SettingsPage />
            </RequireAdmin>
          }
        />

        {/* Student Portal Routes */}
        <Route path="/student/catalogue" element={<StudentCataloguePage />} />
        <Route path="/student/books/:id" element={<BookDetailPage />} />
        <Route path="/student/borrowings" element={<StudentBorrowingsPage />} />
        <Route path="/student/reservations" element={<StudentReservationsPage />} />
        <Route path="/student/fines" element={<StudentFinesPage />} />
        <Route path="/student/profile" element={<StudentProfilePage />} />

        <Route path="*" element={<Navigate to={defaultHome} replace />} />
      </Route>
    </Routes>
  );
};

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <ToastProvider>
          <RootRouter />
        </ToastProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
