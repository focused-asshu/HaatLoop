import { expect, it } from "vitest";
import { application } from "@/app/rider/profile";
it("requires delivery consent and a valid local contact", () => {
  const form = new FormData();
  form.set("name", " Test Rider ");
  form.set("city", " Pune ");
  form.set("phone", "9000000000");
  expect(application(form)).toBeNull();
  form.set("consent", "yes");
  form.set("status", "approved");
  expect(application(form)).toEqual({
    rname: "Test Rider",
    rcity: "Pune",
    rphone: "9000000000",
  });
  form.set("phone", "0123456789");
  expect(application(form)).toBeNull();
});
