import { useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { Navbar } from './components/layout/Navbar';
import { ProtectedRoute } from './components/layout/ProtectedRoute';
import { CommandPalette } from './components/common/CommandPalette';
import { LandingPage } from './pages/LandingPage';
import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';
import { DashboardPage } from './pages/DashboardPage';
import { ReportItemPage } from './pages/ReportItemPage';
import { ItemDetailsPage } from './pages/ItemDetailsPage';
import { MatchesPage } from './pages/MatchesPage';
import { ClaimVerificationPage } from './pages/ClaimVerificationPage';
import { ClaimReviewPage } from './pages/ClaimReviewPage';
import { ReceiverRecoveryPage } from './pages/ReceiverRecoveryPage';
import { FinderScannerPage } from './pages/FinderScannerPage';
import { RecoverySuccessPage } from './pages/RecoverySuccessPage';

export default function App() {
  const [searchOpen, setSearchOpen] = useState(false);

  useEffect(() => {
    const handleKeyDown = (e) => {
      const tag = document.activeElement?.tagName?.toLowerCase();
      const isTyping =
        tag === 'input' ||
        tag === 'textarea' ||
        tag === 'select' ||
        document.activeElement?.isContentEditable;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      } else if (e.key === '/' && !isTyping) {
        e.preventDefault();
        setSearchOpen(true);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  return (
    <AuthProvider>
      <ToastProvider>
        <BrowserRouter>
          <div className="min-h-screen bg-[#F7FAFF] text-[#102A56]">
            <Navbar onOpenSearch={() => setSearchOpen(true)} />
            <CommandPalette open={searchOpen} onClose={() => setSearchOpen(false)} />
            <main>
              <Routes>
                <Route path="/" element={<LandingPage />} />
                <Route path="/login" element={<LoginPage />} />
                <Route path="/register" element={<RegisterPage />} />
                <Route
                  path="/dashboard"
                  element={
                    <ProtectedRoute>
                      <DashboardPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/report"
                  element={
                    <ProtectedRoute>
                      <ReportItemPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/items/:id"
                  element={
                    <ProtectedRoute>
                      <ItemDetailsPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/matches"
                  element={
                    <ProtectedRoute>
                      <MatchesPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/claims"
                  element={
                    <ProtectedRoute>
                      <ClaimReviewPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/claims/:id"
                  element={
                    <ProtectedRoute>
                      <ClaimVerificationPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/claims/:id/review"
                  element={
                    <ProtectedRoute>
                      <ClaimReviewPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/recovery/claim/:claimId/receive"
                  element={
                    <ProtectedRoute>
                      <ReceiverRecoveryPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/recovery/claim/:claimId/scan"
                  element={
                    <ProtectedRoute>
                      <FinderScannerPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/recovery/:recoveryId/success"
                  element={
                    <ProtectedRoute>
                      <RecoverySuccessPage />
                    </ProtectedRoute>
                  }
                />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </main>
          </div>
        </BrowserRouter>
      </ToastProvider>
    </AuthProvider>
  );
}
