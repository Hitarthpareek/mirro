import { Card } from '@heroui/react';

export function AuthLayout({ title, subtitle, footer, children }) {
  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-10">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center space-y-1">
          <p className="text-sm font-semibold tracking-wide text-accent uppercase">Mirro</p>
          <h1 className="text-2xl font-semibold">{title}</h1>
          {subtitle && <p className="text-sm text-muted">{subtitle}</p>}
        </div>

        <Card className="p-6">
          <Card.Content>{children}</Card.Content>
        </Card>

        {footer && <div className="text-center text-sm text-muted">{footer}</div>}
      </div>
    </main>
  );
}
