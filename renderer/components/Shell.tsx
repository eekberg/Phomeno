import type { PropsWithChildren, ReactNode } from 'react';

interface ShellProps extends PropsWithChildren {
  navigation: ReactNode;
}

export function Shell({ children, navigation }: ShellProps) {
  return (
    <div className="app-shell">
      <header className="app-header">{navigation}</header>
      <main className="app-main">{children}</main>
    </div>
  );
}