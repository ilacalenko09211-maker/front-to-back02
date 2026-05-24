import { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { getProduct } from '../api/products';

export default function ProductDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const isSellerOrAdmin = user?.role === 'seller' || user?.role === 'admin';
  const [product, setProduct] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    getProduct(id)
      .then((res) => setProduct(res.data))
      .catch((err) => setError(err.response?.data?.error || 'Ошибка загрузки'))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) return <p>Загрузка...</p>;
  if (error) return <p className="error">{error}</p>;
  if (!product) return null;

  return (
    <>
      <p><Link to="/">← К списку товаров</Link></p>
      <div className="card">
        <h1 style={{ marginTop: 0 }}>{product.title}</h1>
        <p><strong>Категория:</strong> {product.category}</p>
        <p><strong>Цена:</strong> {product.price} ₽</p>
        <p><strong>Описание:</strong></p>
        <p style={{ whiteSpace: 'pre-wrap' }}>{product.description || '—'}</p>
        {isSellerOrAdmin && (
          <Link to={`/products/${id}/edit`} className="btn">
            Редактировать
          </Link>
        )}
      </div>
    </>
  );
}
