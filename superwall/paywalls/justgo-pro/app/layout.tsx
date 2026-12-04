import type { PropsWithChildren } from 'react';
import './theme.css';

export default function Layout({ children }: PropsWithChildren) {
  return <div className="shell">{children}</div>;
}
