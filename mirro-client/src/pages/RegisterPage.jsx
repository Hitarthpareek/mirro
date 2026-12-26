import { Link } from 'react-router-dom';
import { AuthLayout } from '../components/shared/AuthLayout';
import { RegisterForm } from '../components/register/RegisterForm';

export function RegisterPage() {
  return (
    <AuthLayout
      title="Create your account"
      subtitle="Start collaborating on Mirro"
      footer={
        <>
          Already have an account?{' '}
          <Link to="/login" className="font-medium text-accent hover:underline">
            Sign in
          </Link>
        </>
      }
    >
      <RegisterForm />
    </AuthLayout>
  );
}
