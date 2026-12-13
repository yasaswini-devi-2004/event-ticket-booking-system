// Provides a separate responsive shell for authenticated USER routes.
import { useEffect, useState } from 'react';
import { Outlet } from 'react-router-dom';
import UserNavbar from '../../components/user/UserNavbar.jsx';
import UserSidebar from '../../components/user/UserSidebar.jsx';
import { useAuth } from '../../context/useAuth.js';
import './UserDashboard.css';

const MOBILE_BREAKPOINT = 760;

export default function UserLayout() {
  const { user } = useAuth();
  const userName =
    typeof user?.name === 'string' && user.name.trim()
      ? user.name.trim()
      : user?.email || 'User';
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

  const closeSidebarOnMobile = () => {
    if (window.innerWidth <= MOBILE_BREAKPOINT) {
      setSidebarOpen(false);
    }
  };

  return (
    <div className={`user-layout${sidebarOpen ? '' : ' is-collapsed'}`}>
      <UserSidebar
        isOpen={sidebarOpen}
        onClose={closeSidebarOnMobile}
        userName={userName}
      />
      <div className="user-main">
        <UserNavbar
          isSidebarOpen={sidebarOpen}
          onMenuToggle={() => setSidebarOpen((isOpen) => !isOpen)}
          userName={userName}
        />
        <main className="user-content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
