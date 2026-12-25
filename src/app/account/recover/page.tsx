import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { recoveryEnabled } from "@/lib/accounts/recovery-config";
import { AccountShell } from "../account-shell";
import { RecoveryForm } from "./recovery-form";

export const metadata = {
  title: "Reset password",
  robots: { index: false, follow: false },
  alternates: { canonical: "/account/recover" },
};

export default async function RecoverPage() {
  await connection();
  if (!recoveryEnabled()) redirect("/account");
  return (
    <AccountShell
      local={false}
      title="Reset your password."
      description="Use a one-time code sent to your account email. Keep the code private."
    >
      <RecoveryForm />
      <Link href="/account" className="text-link">
        Back to sign in
      </Link>
    </AccountShell>
  );
}
