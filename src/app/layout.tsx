import type { Metadata } from 'next';
import './globals.css';
export const metadata: Metadata = { title: '造梦间', description: '节点画布创作工作台（原创原型迁移）' };
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="zh-CN"><body>{children}</body></html>;
}
