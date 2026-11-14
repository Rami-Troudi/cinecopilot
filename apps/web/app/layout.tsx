import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import '@fontsource/playfair-display/600.css';
import '@fontsource/playfair-display/700.css';
import 'maplibre-gl/dist/maplibre-gl.css';
import './globals.css';
import type {Metadata} from 'next';
import {DemoProvider} from '../components/demo-provider';
import {WorkspaceShell} from '../components/workspace-shell';
export const metadata:Metadata={title:'Agora',description:'Votre espace de création audiovisuelle. Financements, festivals et repérage en Tunisie. Démonstration.'};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="fr" data-scroll-behavior="smooth"><body><DemoProvider><WorkspaceShell>{children}</WorkspaceShell></DemoProvider></body></html>;}
