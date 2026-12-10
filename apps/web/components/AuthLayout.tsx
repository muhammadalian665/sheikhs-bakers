import Image from "next/image";
import { PHOTOS } from "@/lib/format";

/** Photo beside the form for login and register. */
export function AuthLayout({
  eyebrow,
  title,
  intro,
  children,
}: {
  eyebrow: string;
  title: string;
  intro?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="auth-layout">
      <div className="auth-photo">
        <Image src={PHOTOS.pastries} alt="Fresh croissants on the bakery counter" fill sizes="(max-width: 900px) 100vw, 50vw" />
      </div>
      <div className="auth-panel">
        <span className="kicker">{eyebrow}</span>
        <h1 className="product-title">{title}</h1>
        {intro && <p className="muted">{intro}</p>}
        {children}
      </div>
    </div>
  );
}
