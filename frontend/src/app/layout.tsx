import type { Metadata } from 'next';
import { Be_Vietnam_Pro } from 'next/font/google';
import { Toaster } from 'sonner';
import { AuthProvider } from '@/context/AuthContext';
import './globals.css';

const beVietnam = Be_Vietnam_Pro({
  subsets: ['vietnamese', 'latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-be-vietnam',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'SoICT Portal — Hệ thống Quản lý Đồ án | ĐH Bách khoa Hà Nội',
  description:
    'Hệ thống quản lý & giám sát tiến độ đồ án Project I, II, III, Bài Tập Lớn và ĐATN — Trường Công nghệ Thông tin và Truyền thông (SoICT), Đại học Bách khoa Hà Nội.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi" className={beVietnam.variable}>
      <body className="min-h-screen font-sans antialiased selection:bg-[#fce7ea] selection:text-[#8c1524]">
        <AuthProvider>
          {children}
          <Toaster position="top-right" richColors closeButton />
        </AuthProvider>
      </body>
    </html>
  );
}
