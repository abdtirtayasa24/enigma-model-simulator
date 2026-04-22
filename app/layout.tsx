import type {Metadata} from 'next';
import './globals.css';

export const metadata: Metadata = {
    title: 'Enigma Model I/M3 Simulator',
    description: 'A high-fidelity, interactive Enigma Machine simulator with accurate stepping logic, interchangeable rotors, plugboard, and real-time cryptography visualizer.',
}

export default function RootLayout({children}: {children: React.ReactNode}) {
    return (
        <html lang='en'>
            <body suppressHydrationWarning>{children}</body>
        </html>
    );
}