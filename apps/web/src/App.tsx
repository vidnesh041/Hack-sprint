import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider, useAuth } from './context/AuthContext';
import { Header } from './components/Header';
import { PatientView } from './views/patient/PatientView';
import { DoctorDashboard } from './views/doctor/DoctorDashboard';
import { ReceptionBoard } from './views/reception/ReceptionBoard';
import { AuditView } from './views/audit/AuditView';
import { LoginPage } from './views/auth/LoginPage';
import { UserRole } from '@queuesense/shared-types';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

const ProtectedRoute: React.FC<{ children: React.ReactNode; roles?: UserRole[] }> = ({
  children,
  roles,
}) => {
  const { user, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="w-8 h-8 border-4 border-brand-500/20 border-t-brand-400 rounded-full animate-spin" />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (roles && !roles.includes(user.role)) {
    return <Navigate to="/reception" replace />;
  }

  return <>{children}</>;
};

const RootRedirect: React.FC = () => {
  const { user, isLoading } = useAuth();
  if (isLoading) return null;
  if (!user) return <Navigate to="/patient/demo_beatrice_p2" replace />;
  if (user.role === UserRole.DOCTOR) return <Navigate to="/doctor" replace />;
  return <Navigate to="/reception" replace />;
};

export const App: React.FC = () => {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <BrowserRouter>
          <div className="min-h-screen flex flex-col bg-slate-950 text-slate-100 selection:bg-brand-500/30 selection:text-brand-300">
            <Header />
            <main className="flex-1">
              <Routes>
                <Route path="/" element={<RootRedirect />} />
                <Route path="/login" element={<LoginPage />} />
                <Route path="/patient/:token" element={<PatientView />} />

                <Route
                  path="/doctor"
                  element={
                    <ProtectedRoute roles={[UserRole.DOCTOR, UserRole.ADMIN]}>
                      <DoctorDashboard />
                    </ProtectedRoute>
                  }
                />

                <Route
                  path="/reception"
                  element={
                    <ProtectedRoute roles={[UserRole.RECEPTION, UserRole.ADMIN]}>
                      <ReceptionBoard />
                    </ProtectedRoute>
                  }
                />

                <Route
                  path="/audit"
                  element={
                    <ProtectedRoute roles={[UserRole.ADMIN, UserRole.RECEPTION]}>
                      <AuditView />
                    </ProtectedRoute>
                  }
                />

                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </main>
          </div>
        </BrowserRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
};
