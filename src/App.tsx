import type { ReactNode } from 'react';

import Footer from './components/Footer';
import Navbar from './components/Navbar';

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 btn btn-primary"
      >
        Skip to content
      </a>
      <div className="grid grid-cols-[minmax(0,1fr)] grid-rows-[0fr_1fr_0fr] h-screen container mx-auto">
        <Navbar />
        <main id="main-content" className="w-full min-w-0 sm:w-md mx-auto">
          {children}
        </main>
        <Footer />
      </div>
    </>
  );
}
