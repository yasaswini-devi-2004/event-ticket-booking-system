// Defines application routes, auth pages, and client-side role-specific views.
import { useState } from 'react';
import './App.css';
import {
  BrowserRouter,
  Link,
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from 'react-router-dom';
import LoginForm from './components/LoginForm.jsx';
import RegistrationForm from './components/RegistrationForm.jsx';
import { AuthProvider } from './context/AuthProvider.jsx';
import { useAuth } from './context/useAuth.js';

function ProtectedRoute({ children, requiredRole }) {
  const { user, isLoading, sessionError } = useAuth();

  // These checks protect navigation and UI; API authorization is enforced by the backend.
  if (isLoading) {
    return <p role="status">Checking your session…</p>;
  }
  if (sessionError) {
    return <p role="alert">{sessionError}</p>;
  }
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  if (!['USER', 'ADMIN'].includes(user.role)) {
    return <Navigate to="/login" replace />;
  }
  if (requiredRole && user.role !== requiredRole) {
    return (
      <Navigate
        to={user.role === 'ADMIN' ? '/admin' : '/dashboard'}
        replace
      />
    );
  }

  return children;
}

function UserDashboard() {
  return (
    <main>
      <Navigation />
      <h1>User Dashboard</h1>
    </main>
  );
}

function AdminDashboard() {
  return (
    <main>
      <Navigation />
      <h1>Admin Dashboard</h1>
    </main>
  );
}

function Navigation() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [logoutError, setLogoutError] = useState('');

  const handleLogout = async () => {
    setLogoutError('');
    try {
      await logout();
      navigate('/login', { replace: true });
    } catch {
      setLogoutError('Unable to log out. Please try again.');
    }
  };

  return (
    <>
      <nav aria-label="Primary navigation">
        <Link to={user.role === 'ADMIN' ? '/admin' : '/dashboard'}>
          Dashboard
        </Link>
        {user.role === 'ADMIN' && (
          <Link to="/admin">Manage events</Link>
        )}
        <button onClick={handleLogout} type="button">
          Log out
        </button>
      </nav>
      {logoutError && <p role="alert">{logoutError}</p>}
    </>
  );
}

function Dashboard() {
  const { user } = useAuth();

  if (user.role === 'ADMIN') {
    return <Navigate to="/admin" replace />;
  }
  if (user.role !== 'USER') {
    return <Navigate to="/login" replace />;
  }

  return <UserDashboard />;
}

function RegistrationPage() {
  const { register } = useAuth();
  const navigate = useNavigate();

  const handleRegister = async (credentials) => {
    await register(credentials);
    navigate('/login', {
      replace: true,
      state: { message: 'Registration successful. Please log in.' },
    });
  };

  return (
    <main className="auth-page">
      <div className="auth-shell">
        <aside className="auth-story">
          <a aria-label="BookMyEvent home" className="auth-brand" href="/">
            <img
              alt="BookMyEvent — Discover, Book, Attend"
              className="auth-logo"
              src="/bookmyevent-logo.png"
            />
          </a>
          <div className="auth-story-copy">
            <span className="auth-eyebrow">MAKE ROOM FOR THE MOMENT</span>
            <h2>Your next great night starts here.</h2>
            <p>
              Discover unforgettable events, find your people, and keep every
              good story going.
            </p>
          </div>
          <div aria-hidden="true" className="auth-orbit auth-orbit--one" />
          <div aria-hidden="true" className="auth-orbit auth-orbit--two" />
          <span className="auth-story-note">Find your kind of live.</span>
        </aside>
        <section aria-labelledby="registration-title" className="auth-card">
          <div className="auth-card-heading">
            <span className="auth-eyebrow">JOIN THE EXPERIENCE</span>
            <h1 id="registration-title">Create your BookMyEvent account</h1>
            <p>It only takes a minute to get started.</p>
          </div>
          <RegistrationForm onRegister={handleRegister} />
        </section>
      </div>
    </main>
  );
}

function LoginPage() {
  const { login } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const handleLogin = async (credentials) => {
    const user = await login(credentials);
    navigate(user.role === 'ADMIN' ? '/admin' : '/dashboard', {
      replace: true,
    });
  };

  return (
    <main className="auth-page">
      <div className="auth-shell auth-shell--login">
        <aside className="auth-story">
          <a aria-label="BookMyEvent home" className="auth-brand" href="/">
            <img
              alt="BookMyEvent — Discover, Book, Attend"
              className="auth-logo"
              src="/bookmyevent-logo.png"
            />
          </a>
          <div className="auth-story-copy">
            <span className="auth-eyebrow">LIVE A LITTLE LOUDER</span>
            <h2>Be there for the moments that matter.</h2>
            <p>
              Your next favorite concert, show, or shared memory is just around
              the corner.
            </p>
          </div>
          <div aria-hidden="true" className="auth-orbit auth-orbit--one" />
          <div aria-hidden="true" className="auth-orbit auth-orbit--two" />
          <span className="auth-story-note">Good times, made easy.</span>
        </aside>
        <section aria-labelledby="login-title" className="auth-card">
          <div className="auth-card-heading">
            <span className="auth-eyebrow">WELCOME BACK</span>
            <h1 id="login-title">Log in to BookMyEvent</h1>
            <p>Pick up right where the good times begin.</p>
          </div>
          {location.state?.message && (
            <p className="auth-message auth-message--success" role="status">
              {location.state.message}
            </p>
          )}
          <LoginForm onLogin={handleLogin} />
        </section>
      </div>
    </main>
  );
}

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/dashboard" replace />} />
      <Route path="/register" element={<RegistrationPage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route
        path="/dashboard"
        element={
          <ProtectedRoute>
            <Dashboard />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin"
        element={
          <ProtectedRoute requiredRole="ADMIN">
            <AdminDashboard />
          </ProtectedRoute>
        }
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </BrowserRouter>
  );
}
