"use client";

import { useId, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useFormStatus } from "react-dom";
import { Produce } from "@/components/brand/produce";
import Image from "next/image";
import { saveItem, removeItem } from "@/lib/accounts/inventory";
import {
  categories,
  maxUploadBytes,
  type InventoryItem,
} from "@/lib/accounts/inventory-model";
import styles from "./inventory.module.css";

const rupees = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const filters = ["All", "In stock", "Out of stock", "Paused"] as const;
type Filter = (typeof filters)[number];
function stock(item: InventoryItem) {
  return !item.active
    ? "Paused"
    : item.quantity === 0
      ? "Out of stock"
      : "In stock";
}
type Editor =
  { mode: "add" } | { mode: "edit" | "remove"; item: InventoryItem };

function Actions({
  removing,
  cancel,
}: {
  removing: boolean;
  cancel: () => void;
}) {
  const { pending } = useFormStatus();
  return (
    <div className={styles.actions}>
      <button
        type="button"
        className="text-link"
        disabled={pending}
        onClick={cancel}
      >
        Cancel
      </button>
      <button
        className={removing ? styles.remove : "button"}
        type="submit"
        disabled={pending}
      >
        {pending ? "Saving…" : removing ? "Confirm removal" : "Save item"}
      </button>
    </div>
  );
}

export function Inventory({
  items,
  result,
}: {
  items: InventoryItem[];
  result?: string;
}) {
  const [filter, setFilter] = useState<Filter>("All");
  const [editor, setEditor] = useState<Editor | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();
  const selected = editor && editor.mode !== "add" ? editor.item : null;
  const removing = editor?.mode === "remove";
  const published = items.filter(
    (item) => item.published && stock(item) === "In stock",
  ).length;
  const visible = items.filter(
    (item) => filter === "All" || stock(item) === filter,
  );
  function open(value: Editor) {
    flushSync(() => setEditor(value));
    dialog.current?.showModal();
  }
  return (
    <>
      <div className={styles.header}>
        <div>
          <h1>Inventory</h1>
          <p>
            {items.length ? (
              <>
                <strong>
                  {published} of {items.length}
                </strong>{" "}
                {items.length === 1 ? "item" : "items"} ready to show when your
                stall is open.
              </>
            ) : (
              "Set prices, track quantities and choose what to publish."
            )}
          </p>
        </div>
        <button className="button" onClick={() => open({ mode: "add" })}>
          <span aria-hidden="true">+</span> Add item
        </button>
        <div className={styles.harvest} aria-hidden="true">
          <Produce kind="greens" />
          <Produce kind="tomato" />
          <Produce kind="lemon" />
        </div>
      </div>
      {(result === "saved" || result === "removed") && (
        <p role="status" className={styles.notice}>
          {result === "saved" ? "Item saved." : "Item removed."}
        </p>
      )}
      {(result === "failed" || result === "invalid" || result === "photo") && (
        <p role="alert" className={styles.notice}>
          {result === "photo"
            ? "Photo couldn’t be saved. Use a still JPEG, PNG or WebP up to 900 KB and 24 megapixels. Choose either replace or remove."
            : result === "invalid"
              ? "Check the item name, unit, quantity and price, then try again."
              : "We couldn’t save that change. Refresh to check the latest stock before trying again."}
        </p>
      )}
      <div role="group" aria-label="Stock status" className={styles.filters}>
        {filters.map((key) => (
          <button
            key={key}
            aria-pressed={filter === key}
            onClick={() => setFilter(key)}
          >
            {key}{" "}
            <span>
              {key === "All"
                ? items.length
                : items.filter((item) => stock(item) === key).length}
            </span>
          </button>
        ))}
      </div>
      <section aria-label="Inventory items" className={styles.list}>
        {!visible.length && (
          <div className={styles.empty}>
            <div className={styles.art}>
              <Produce kind="tomato" />
              <Produce kind="greens" />
              <Produce kind="lemon" />
            </div>
            <h2>
              {!items.length ? "What’s on your stall?" : "No matching items"}
            </h2>
            {!items.length ? (
              <p>Choose Add item to record your first quantity and price.</p>
            ) : (
              <button className="text-link" onClick={() => setFilter("All")}>
                Show all items
              </button>
            )}
          </div>
        )}
        {visible.map((item) => (
          <article className={styles.entry} key={item.id}>
            <div className={styles.product}>
              {item.photo ? (
                <Image
                  className={styles.thumbnail}
                  src={item.photo}
                  alt=""
                  width={76}
                  height={76}
                  unoptimized
                />
              ) : (
                <div className={styles.placeholder}>
                  <Produce
                    kind={
                      item.category === "fruit"
                        ? "lemon"
                        : item.category === "herbs"
                          ? "greens"
                          : item.category === "vegetables"
                            ? "tomato"
                            : "potato"
                    }
                  />
                </div>
              )}
              <div>
                <span className={styles.tag} data-stock={stock(item)}>
                  {stock(item)}
                </span>
                <h2>{item.name}</h2>
                <small>
                  {categories[item.category]} ·{" "}
                  {item.published ? "Publication enabled" : "Private"}
                </small>
              </div>
            </div>
            <div>
              <p className="eyebrow">Quantity</p>
              {item.quantity}{" "}
              {item.unit === "kg" || item.quantity === 1
                ? item.unit
                : item.unit === "piece"
                  ? "pieces"
                  : "bunches"}
            </div>
            <div>
              <p className="eyebrow">Price per {item.unit}</p>
              {rupees.format(item.pricePaise / 100)}
            </div>
            <div className={styles.actions}>
              <button
                className="button"
                onClick={() => open({ mode: "edit", item })}
              >
                Edit
              </button>
              <button
                className={styles.remove}
                onClick={() => open({ mode: "remove", item })}
              >
                Remove
              </button>
            </div>
          </article>
        ))}
      </section>
      <dialog
        ref={dialog}
        aria-labelledby={title}
        className={styles.modal}
        onClose={() => setEditor(null)}
      >
        {editor && (
          <form
            action={async (data) => {
              const upload = data.get("photo");
              if (upload instanceof File && !upload.name && !upload.size) {
                data.delete("photo");
              }
              try {
                await (removing ? removeItem : saveItem)(data);
              } finally {
                setFilter("All");
                dialog.current?.close();
              }
            }}
          >
            <h2 id={title}>
              {removing
                ? `Remove ${selected?.name}?`
                : selected
                  ? "Edit item"
                  : "Add item"}
            </h2>
            {selected && (
              <>
                <input type="hidden" name="id" value={selected.id} />
                <input type="hidden" name="version" value={selected.version} />
              </>
            )}
            {removing ? (
              <p>
                This removes the item from your inventory. You can’t undo this
                action.
              </p>
            ) : (
              <>
                <label>
                  Item name
                  <input
                    name="name"
                    required
                    minLength={2}
                    maxLength={60}
                    defaultValue={selected?.name}
                    placeholder="e.g. Tomatoes"
                  />
                </label>
                <label>
                  Category
                  <select
                    name="category"
                    defaultValue={selected?.category ?? "other"}
                  >
                    {Object.entries(categories).map(([key, label]) => (
                      <option key={key} value={key}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Unit
                  <select name="unit" defaultValue={selected?.unit ?? "kg"}>
                    <option value="kg">Kilogram (kg)</option>
                    <option value="piece">Piece</option>
                    <option value="bunch">Bunch</option>
                  </select>
                </label>
                <label>
                  Quantity (whole units)
                  <input
                    name="quantity"
                    type="number"
                    required
                    min={0}
                    max={9999}
                    step={1}
                    defaultValue={selected?.quantity}
                    inputMode="numeric"
                  />
                </label>
                <label>
                  Price per unit (₹)
                  <input
                    name="price"
                    type="number"
                    required
                    min="0.01"
                    max="99999.99"
                    step="0.01"
                    defaultValue={
                      selected
                        ? (selected.pricePaise / 100).toFixed(2)
                        : undefined
                    }
                    inputMode="decimal"
                  />
                </label>
                <label>
                  {selected?.photo
                    ? "Replace photo"
                    : "Product photo (optional)"}
                  <input
                    name="photo"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(event) => {
                      const input = event.currentTarget;
                      input.setCustomValidity(
                        (input.files?.[0]?.size ?? 0) > maxUploadBytes
                          ? "Choose a photo up to 900 KB."
                          : "",
                      );
                      input.reportValidity();
                    }}
                  />
                  <small>
                    JPEG, PNG or WebP · Up to 900 KB and 24 megapixels
                  </small>
                </label>
                {selected?.photo && (
                  <label className={styles.check}>
                    <input type="checkbox" name="removePhoto" />
                    Remove current photo
                  </label>
                )}
                <label className={styles.check}>
                  <input
                    type="checkbox"
                    name="active"
                    defaultChecked={selected?.active ?? true}
                  />
                  Active in inventory
                </label>
                <label className={styles.check}>
                  <input
                    type="checkbox"
                    name="published"
                    defaultChecked={selected?.published ?? false}
                  />
                  Publish on the marketplace
                </label>
                <small>
                  When your stall is open, active items with stock show publicly
                  with their photo, quantity and price.
                </small>
              </>
            )}
            <Actions
              removing={removing}
              cancel={() => dialog.current?.close()}
            />
          </form>
        )}
      </dialog>
    </>
  );
}
