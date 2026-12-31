import { useParams, Navigate } from 'react-router-dom';
import { APP_ROUTES } from '../../constants/index.js';

export function BookingConfirmationPage() {
  const { id } = useParams();
  return <Navigate to={`${APP_ROUTES.PAYMENT_STATUS}?bookingId=${encodeURIComponent(id || '')}`} replace />;
}
