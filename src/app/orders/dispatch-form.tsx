"use client";
import { useActionState, type ReactNode } from "react";
import { changeDispatch } from "./dispatch-action";
import s from "./dispatch.module.css";

export function DispatchForm({
  id,
  children,
}: {
  id: string;
  children: ReactNode;
}) {
  const [error, action, busy] = useActionState(changeDispatch, "");
  return (
    <form action={action} className={s.form}>
      <input type="hidden" name="oid" value={id} />
      <fieldset disabled={busy}>{children}</fieldset>
      {busy ? (
        <p role="status">Updating delivery…</p>
      ) : error ? (
        <p role="alert">{error}</p>
      ) : null}
    </form>
  );
}
