"use client";

import { useId, useRef, useState } from "react";
import { flushSync, useFormStatus } from "react-dom";
import { decide } from "@/lib/accounts/review";
import styles from "./admin.module.css";

function Confirm({
  approve,
  cancel,
}: {
  approve: boolean;
  cancel: () => void;
}) {
  const { pending } = useFormStatus();
  return (
    <>
      <button
        type="button"
        className="text-link"
        disabled={pending}
        onClick={cancel}
      >
        Cancel
      </button>
      <button className="button" disabled={pending}>
        {pending ? "Saving…" : approve ? "Confirm approval" : "Confirm decline"}
      </button>
    </>
  );
}

export function ReviewButtons({
  owner,
  stall,
  market,
  phone,
}: {
  owner: string;
  stall: string;
  market: string;
  phone: string;
}) {
  const [approve, setApprove] = useState(false);
  const modal = useRef<HTMLDialogElement>(null);
  const title = useId();
  function open(value: boolean) {
    // Set the dialog's accessible name before the browser moves focus.
    flushSync(() => setApprove(value));
    modal.current?.showModal();
  }
  return (
    <div className={styles.controls}>
      <button className="button" onClick={() => open(true)}>
        Approve
      </button>
      <button className={styles.decline} onClick={() => open(false)}>
        Decline
      </button>
      <dialog className={styles.modal} ref={modal} aria-labelledby={title}>
        <h2 id={title}>
          {approve ? "Approve" : "Decline"} {stall}?
        </h2>
        <p>
          {market} · +91 {phone}
        </p>
        <p>
          The applicant will see your decision in their account. You cannot undo
          it here.
        </p>
        <form
          action={async (form) => {
            try {
              await decide(form);
            } finally {
              modal.current?.close();
            }
          }}
          className={styles.controls}
        >
          <input type="hidden" name="owner" value={owner} />
          <input
            type="hidden"
            name="decision"
            value={approve ? "approved" : "rejected"}
          />
          <Confirm approve={approve} cancel={() => modal.current?.close()} />
        </form>
      </dialog>
    </div>
  );
}
