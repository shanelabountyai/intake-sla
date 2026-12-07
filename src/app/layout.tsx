// public: the root shell; renders no data
import './desk.css';

export const metadata = { title: 'Campaign Intake & SLA Desk' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
