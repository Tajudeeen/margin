import type {ReactNode} from 'react';
import '../public/style.css';
export const metadata={title:'Margin — Know before you spend',description:'Financial decision intelligence for small businesses',metadataBase:new URL('https://exploremargin.vercel.app'),icons:{icon:'/icon.svg'}};
export default function RootLayout({children}:{children:ReactNode}){return <html lang="en"><body>{children}</body></html>}
