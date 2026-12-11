import type { Metadata, Viewport } from 'next';
import { JetBrains_Mono, Noto_Sans_KR } from 'next/font/google';
import './globals.css';

// next/font는 글꼴을 빌드 때 내려받아 같은 서버에서 준다. 사용자 브라우저가 Google에 요청하지 않는다.
const noto = Noto_Sans_KR({ variable: '--font-noto', subsets: ['latin'], weight: ['300', '400', '500', '700'], preload: false });
const jetbrains = JetBrains_Mono({ variable: '--font-jetbrains', subsets: ['latin'], weight: ['400', '500'] });

export const metadata: Metadata = {
  title: 'AI 활용 기록장',
  description: 'AI 대화 기록에서 욕설·개인정보를 지우고 PDF로 내려받습니다. 욕설 검사에는 학생 메시지만 보내고, 서버는 저장하지 않습니다.',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#F3F2EE',
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="ko" className={`${noto.variable} ${jetbrains.variable}`}>
      <body>{children}</body>
    </html>
  );
}
