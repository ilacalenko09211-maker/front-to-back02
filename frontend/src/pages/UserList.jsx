import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { getUsers } from '../api/users';

const ROLES = { user: 'Пользователь', seller: 'Продавец', admin: 'Администратор' };

export default function UserList() {
  const { user: currentUser } = useAuth();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    getUsers()
      .then((res) => setUsers(res.data))
      .catch((err) => setError(err.response?.data?.error || 'Доступ запрещён'))
      .finally(() => setLoading(false));
  }, []);

  if (currentUser?.role !== 'admin') {
    return <p className="error">Доступ только для администратора.</p>;
  }
  if (loading) return <p>Загрузка пользователей...</p>;
  if (error) return <p className="error">{error}</p>;

  return (
    <>
      <h1>Пользователи</h1>
      <p><Link to="/">← К товарам</Link></p>
      <ul style={{ listStyle: 'none', padding: 0 }}>
        {users.map((u) => (
          <li key={u.id} className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
            <div>
              <Link to={`/users/${u.id}`} style={{ fontWeight: 600 }}>
                {u.email}
              </Link>
              <span style={{ color: '#a9b1d6', marginLeft: '0.5rem' }}>
                {u.first_name} {u.last_name}
              </span>
              <div style={{ fontSize: '0.9rem', marginTop: '0.25rem' }}>
                {ROLES[u.role] || u.role}
                {u.blocked && <span className="error" style={{ marginLeft: '0.5rem' }}>заблокирован</span>}
              </div>
            </div>
            <Link to={`/users/${u.id}`} className="btn btn-ghost">
              Открыть
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
