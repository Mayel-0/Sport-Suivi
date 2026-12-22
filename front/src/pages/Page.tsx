import type { ReactNode } from 'react';

interface PageProps {
  title: string;
  children?: ReactNode;
}

export function Page({ title, children }: PageProps) {
  return (
    <main className="page">
      <h1>{title}</h1>
      {children ?? <p>À venir.</p>}
    </main>
  );
}
