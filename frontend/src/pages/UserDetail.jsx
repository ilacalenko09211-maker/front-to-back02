import { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { getUser, updateUser, blockUser } from '../api/users';

const ROLES = { user: 'Пользователь', seller: 'Продавец', admin: 'Администратор' };

export default function UserDetail() {
  const { id } = useParams();
  const { user: currentUser } = useAuth();
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [edit, setEdit] = useState(false);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('user');
  const [saveLoading, setSaveLoading] = useState(false);
  const [blockLoading, setBlockLoading] = useState(false);

  const load = () => {
    setLoading(true);
    getUser(id)
      .then((res) => {
        const u = res.data;
        setUser(u);
        setFirstName(u.first_name || '');
        setLastName(u.last_name || '');
        setEmail(u.email || '');
        setRole(u.role || 'user');
      })
      .catch((err) => setError(err.response?.data?.error || 'Ошибка загрузки'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, [id]);

  const handleSave = (e) => {
    e.preventDefault();
    setSaveLoading(true);
    updateUser(id, { first_name: firstName, last_name: lastName, email, role })
      .then((res) => {
        setUser(res.data);
        setEdit(false);
      })
      .catch((err) => setError(err.response?.data?.error || 'Ошибка сохранения'))
      .finally(() => setSaveLoading(false));
  };

  const handleBlock = () => {
    if (!window.confirm('Заблокировать пользователя? Он не сможет войти в систему.')) return;
    setBlockLoading(true);
    blockUser(id)
      .then(() => load())
      .catch((err) => setError(err.response?.data?.error || 'Ошибка'))
      .finally(() => setBlockLoading(false));
  };

  if (currentUser?.role !== 'admin') {
    return <p className="error">Доступ только для администратора.</p>;
  }
  if (loading) return <p>Загрузка...</p>;
  if (error && !user) return <p className="error">{error}</p>;
  if (!user) return null;

  return (
    <>
      <p><Link to="/users">← К списку пользователей</Link></p>
      <div className="card">
        <h1 style={{ marginTop: 0 }}>{user.email}</h1>
        {user.blocked && <p className="error">Пользователь заблокирован</p>}
        {!edit ? (
          <>
            <p><strong>Имя:</strong> {user.first_name}</p>
            <p><strong>Фамилия:</strong> {user.last_name}</p>
            <p><strong>Роль:</strong> {ROLES[user.role] || user.role}</p>
            <button type="button" className="btn" onClick={() => setEdit(true)}>
              Редактировать
            </button>
          </>
        ) : (
          <form onSubmit={handleSave}>
            <div className="form-group">
              <label>Email</label>
              <input value={email} onChange={(e) => setEmail(e.target.value)} required />
            </div>
            <div className="form-group">
              <label>Имя</label>
              <input value={firstName} onChange={(e) => setFirstName(e.target.value)} />
            </div>
            <div className="form-group">
              <label>Фамилия</label>
              <input value={lastName} onChange={(e) => setLastName(e.target.value)} />
            </div>
            <div className="form-group">
              <label>Роль</label>
              <select value={role} onChange={(e) => setRole(e.target.value)} style={{ padding: '0.5rem', background: '#1a1b26', color: '#c0caf5', border: '1px solid #3b4261', borderRadius: 6 }}>
                <option value="user">Пользователь</option>
                <option value="seller">Продавец</option>
                <option value="admin">Администратор</option>
              </select>
            </div>
            <button type="submit" className="btn" disabled={saveLoading}>
              {saveLoading ? 'Сохранение...' : 'Сохранить'}
            </button>
            <button type="button" className="btn btn-ghost" style={{ marginLeft: '0.5rem' }} onClick={() => setEdit(false)}>
              Отмена
            </button>
          </form>
        )}
        {!user.blocked && user.id !== currentUser?.id && (
          <div style={{ marginTop: '1rem' }}>
            <button type="button" className="btn btn-danger" onClick={handleBlock} disabled={blockLoading}>
              {blockLoading ? '...' : 'Заблокировать'}
            </button>
          </div>
        )}
      </div>
    </>
  );
}
