import { Outlet, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const ROLES = { user: 'Пользователь', seller: 'Продавец', admin: 'Администратор' };

export default function Layout() {
  const { user, logout } = useAuth();
  const isSellerOrAdmin = user?.role === 'seller' || user?.role === 'admin';
  const isAdmin = user?.role === 'admin';

  return (
    <>
      <nav>
        <div style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}>
          <Link to="/">Товары</Link>
          {isSellerOrAdmin && <Link to="/products/new">Добавить товар</Link>}
          {isAdmin && <Link to="/users">Пользователи</Link>}
        </div>
        <div className="user">
          {user?.email} <span style={{ color: '#7aa2f7', marginLeft: '0.25rem' }}>({ROLES[user?.role] || user?.role})</span>
          <button
            type="button"
            className="btn btn-ghost"
            style={{ marginLeft: '0.75rem' }}
            onClick={logout}
          >
            Выйти
          </button>
        </div>
      </nav>
      <main className="container">
        <Outlet />
      </main>
    </>
  );
}
