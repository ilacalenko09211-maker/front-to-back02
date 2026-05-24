import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { getProducts, deleteProduct } from '../api/products';

export default function ProductList() {
  const { user } = useAuth();
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const isSellerOrAdmin = user?.role === 'seller' || user?.role === 'admin';
  const isAdmin = user?.role === 'admin';

  const load = () => {
    setLoading(true);
    getProducts()
      .then((res) => setProducts(res.data))
      .catch((err) => setError(err.response?.data?.error || 'Ошибка загрузки'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  const handleDelete = (id, title) => {
    if (!window.confirm(`Удалить товар «${title}»?`)) return;
    deleteProduct(id)
      .then(() => load())
      .catch((err) => setError(err.response?.data?.error || 'Ошибка удаления'));
  };

  if (loading) return <p>Загрузка товаров...</p>;
  if (error) return <p className="error">{error}</p>;

  return (
    <>
      <h1>Список товаров</h1>
      {products.length === 0 ? (
        <p>Товаров пока нет.{isSellerOrAdmin && <> <Link to="/products/new">Добавить товар</Link></>}</p>
      ) : (
        <ul style={{ listStyle: 'none', padding: 0 }}>
          {products.map((p) => (
            <li key={p.id} className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
              <div>
                <Link to={`/products/${p.id}`} style={{ fontWeight: 600 }}>
                  {p.title}
                </Link>
                <span style={{ color: '#a9b1d6', marginLeft: '0.5rem' }}>{p.category}</span>
                <div style={{ fontSize: '0.9rem', color: '#9ece6a', marginTop: '0.25rem' }}>
                  {p.price} ₽
                </div>
              </div>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                {isSellerOrAdmin && (
                  <Link to={`/products/${p.id}/edit`} className="btn btn-ghost">
                    Изменить
                  </Link>
                )}
                {isAdmin && (
                  <button
                    type="button"
                    className="btn btn-danger"
                    onClick={() => handleDelete(p.id, p.title)}
                  >
                    Удалить
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
