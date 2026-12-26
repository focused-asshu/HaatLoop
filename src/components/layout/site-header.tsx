import { Logo } from "@/components/brand/logo";
import { navigation } from "@/config/site";
import { MobileNavigation } from "./mobile-navigation";
import Link from "next/link";

export function SiteHeader({ currentPath = "/" }: { currentPath?: string }) {
  return (
    <header className="site-header">
      <div className="header-inner container">
        <Link prefetch={false} href="/" aria-label="HaatLoop home">
          <Logo />
        </Link>
        <nav className="desktop-nav" aria-label="Main navigation">
          {navigation.map((item) => (
            <Link
              prefetch={false}
              key={item.href}
              href={item.href}
              aria-current={currentPath === item.href ? "page" : undefined}
            >
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="header-actions">
          <Link
            prefetch={false}
            className="header-cart"
            href="/cart"
            aria-label="Shopping cart"
            aria-current={currentPath === "/cart" ? "page" : undefined}
          >
            <svg
              aria-hidden="true"
              width="23"
              height="23"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M2 9h20l-2.4 10.2a2 2 0 0 1-2 1.5H6.4a2 2 0 0 1-2-1.5L2 9Zm7.5-6L5 9m9.5-6L19 9M8 13l.6 4M12 13v4m4-4-.6 4" />
            </svg>
          </Link>
          <Link
            prefetch={false}
            className="button header-cta"
            href="/account"
            aria-current={currentPath === "/account" ? "page" : undefined}
          >
            My account <span aria-hidden="true">→</span>
          </Link>
          <MobileNavigation currentPath={currentPath} />
        </div>
      </div>
    </header>
  );
}
