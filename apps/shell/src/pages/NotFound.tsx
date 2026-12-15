import { Button } from '@nimbus/ui';
import { useNavigate } from 'react-router';

export function NotFound() {
  const navigate = useNavigate();
  return (
    <div className="page-head">
      <h1>Page not found</h1>
      <p className="muted">That page isn’t part of My Account.</p>
      <Button onClick={() => navigate('/')}>Go to overview</Button>
    </div>
  );
}
