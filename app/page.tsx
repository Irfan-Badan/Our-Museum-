'use client';

import dynamic from 'next/dynamic';

const Museum = dynamic(() => import('@/components/Museum'), {
  ssr: false,
  loading: () => <div className="boot" />,
});

export default function Home() {
  return <Museum />;
}
