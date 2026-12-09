import { SoundExpressApp } from '@/components/SoundExpressApp';
import { formatDateKey } from '@/lib/daily-seed';

export default function HomePage() {
  const initialDateKey = formatDateKey();
  return <SoundExpressApp initialDateKey={initialDateKey} />;
}
