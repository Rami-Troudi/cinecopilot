import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import 'maplibre-gl/dist/maplibre-gl.css';
import './globals.css';
import type { Metadata } from 'next';

export const metadata:Metadata={title:'CineCopilot',description:'Intelligence locale pour la production audiovisuelle'};
export default function RootLayout({children}:{children:React.ReactNode}){ return <html lang="fr"><body>{children}</body></html> }
