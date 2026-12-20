import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { ThemeProvider } from './contexts/ThemeContext';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { FamilyProvider, useFamily } from './contexts/FamilyContext';
import { AppShell } from './components/layout/AppShell';
import { AuthPage } from './pages/AuthPage';
import { OnboardingPage } from './pages/OnboardingPage';
import { DashboardPage } from './pages/DashboardPage';
import { ShoppingPage } from './pages/ShoppingPage';
import { TasksPage } from './pages/TasksPage';
import { PinboardPage } from './pages/PinboardPage';
import { FinancesPage } from './pages/FinancesPage';
import { AllowancePage } from './pages/AllowancePage';
import { FamilySettingsPage } from './pages/FamilySettingsPage';
import { NotificationsSettingsPage } from './pages/NotificationsSettingsPage';

function FullScreenSpinner({ message = 'Lade Family Planner…' }: { message?: string }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-canvas text-ink">
      <img src="/icon.svg" alt="" className="h-12 w-12 animate-pulse rounded-2xl shadow-sm" />
      <p className="text-sm font-medium text-muted">{message}</p>
    </div>
  );
}

function AppRoutes() {
  const { user, loading: authLoading } = useAuth();
  const { family, loading: familyLoading } = useFamily();
  const location = useLocation();

  if (authLoading) {
    return <FullScreenSpinner />;
  }

  if (!user) {
    return (
      <Routes>
        <Route path="/login" element={<AuthPage />} />
        <Route path="*" element={<Navigate to={`/login${location.search}`} replace />} />
      </Routes>
    );
  }

  if (familyLoading) {
    return <FullScreenSpinner message="Lade Familiendaten…" />;
  }

  if (!family) {
    return (
      <Routes>
        <Route path="/neu" element={<OnboardingPage />} />
        <Route path="*" element={<Navigate to={`/neu${location.search}`} replace />} />
      </Routes>
    );
  }

  const searchParams = new URLSearchParams(location.search);
  const allowAdditionalFamily =
    searchParams.get('mode') === 'add' || Boolean(searchParams.get('invite'));

  return (
    <Routes>
      <Route
        path="/neu"
        element={allowAdditionalFamily ? <OnboardingPage /> : <Navigate to="/" replace />}
      />
      <Route element={<AppShell />}>
        <Route path="/" element={<DashboardPage />} />
        <Route path="/einkauf" element={<ShoppingPage />} />
        <Route path="/aufgaben" element={<TasksPage />} />
        <Route path="/pinnwand" element={<PinboardPage />} />
        <Route path="/finanzen" element={<FinancesPage />} />
        <Route path="/taschengeld" element={<AllowancePage />} />
        <Route path="/familie" element={<FamilySettingsPage />} />
        <Route path="/benachrichtigungen" element={<NotificationsSettingsPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <FamilyProvider>
          <BrowserRouter>
            <AppRoutes />
          </BrowserRouter>
        </FamilyProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}

export default App;
