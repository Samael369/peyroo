import { useNavigate } from 'react-router-dom';
import { AuthFormCard } from '../components/AuthModal';

export function AuthPage() {
  const navigate = useNavigate();

  return (
    <main className="max-w-md mx-auto px-4 pt-28 pb-20">
      <div className="liquid-glass-card-frame rounded-[32px] p-6 sm:p-8 shadow-2xl">
        <AuthFormCard onSuccess={() => navigate('/dashboard')} />
      </div>
    </main>
  );
}
