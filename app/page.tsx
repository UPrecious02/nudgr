import { redirect } from 'next/navigation';

// The public landing page arrives in build step two. Until then the address opens the app.
export default function Home() {
  redirect('/login');
}
