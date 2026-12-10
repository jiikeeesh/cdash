'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

export default function RequestsRedirectPage() {
  const router = useRouter();

  useEffect(() => {
    router.replace('/dashboard/users?tab=requests');
  }, [router]);

  return null;
}
