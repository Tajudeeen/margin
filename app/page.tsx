import { redirect } from 'next/navigation';
// One canonical PWA shell for both static hosting and the optional Next.js API.
export default function Page() { redirect('/index.html'); }
