// Provides the shared admin sidebar, navbar, and nested route outlet.
import { useEffect, useState } from 'react';
import { Outlet } from 'react-router-dom';
import AdminNavbar from '../../components/admin/AdminNavbar.jsx';
import AdminSidebar from '../../components/admin/AdminSidebar.jsx';
import { useAuth } from '../../context/useAuth.js';
import './AdminDashboard.css';

const MOBILE_BREAKPOINT = 760;

export default function AdminLayout() {
  const { user } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(
    () => window.innerWidth > MOBILE_BREAKPOINT,
  );

  useEffect(() => {
    let wasDesktop = window.innerWidth > MOBILE_BREAKPOINT;

    const handleResize = () => {
      const isDesktop = window.innerWidth > MOBILE_BREAKPOINT;
      if (isDesktop !== wasDesktop) {
        setSidebarOpen(isDesktop);
        wasDesktop = isDesktop;
      }
    };

    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  return (
    <div className={`admin-layout${sidebarOpen ? '' : ' is-collapsed'}`}>
      <AdminSidebar
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />
      <div className="admin-main">
        <AdminNavbar
          isSidebarOpen={sidebarOpen}
          onMenuToggle={() => setSidebarOpen((isOpen) => !isOpen)}
          user={user}
        />
        <Outlet />
      </div>
    </div>
  );
}
