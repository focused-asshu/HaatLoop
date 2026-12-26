import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it } from "vitest";
import { LiveMarket } from "@/app/marketplace/live-market";

it("scopes markets to the stall city, combines fulfilment filters and resets", async () => {
  const user = userEvent.setup();
  const item = {
    id: "1",
    stall_id: "1",
    name: "Peas",
    category: "vegetables",
    unit: "kg",
    quantity: 2,
    price_paise: 9000,
    photo: null,
    stall_name: "Produce",
    market: "Unit 1 & 2",
    city: "Bhubaneswar",
    state: "Odisha",
    description: "",
    hours: "",
    pickup: true,
    delivery: false,
  };
  render(
    <LiveMarket
      items={[
        item,
        {
          ...item,
          id: "2",
          name: "Beans",
          city: " bhubaneswar ",
          market: "Old",
          delivery: true,
        },
        {
          ...item,
          id: "3",
          name: "Mint",
          city: "Cuttack",
          market: "Main",
          delivery: true,
        },
      ]}
    />,
  );
  const city = screen.getByLabelText("Stall city");
  const market = screen.getByLabelText("Local market");
  expect(within(city).getAllByRole("option")).toHaveLength(3);
  await user.selectOptions(city, "Bhubaneswar, Odisha");
  expect(within(market).queryByText("Main")).toBeNull();
  await user.selectOptions(market, "unit 1 & 2");
  expect(screen.getByRole("status")).toHaveTextContent("1 of 3");
  expect(screen.getByText(/Find market/).getAttribute("href")).toContain(
    "Unit%201%20%26%202%2C%20Bhubaneswar",
  );
  await user.selectOptions(screen.getByLabelText("How to get it"), "delivery");
  expect(screen.getByText("No items match.")).toBeVisible();
  await user.selectOptions(city, "Cuttack, Odisha");
  expect(market).toHaveValue("");
  expect(screen.getByText("Mint")).toBeVisible();
  await user.click(screen.getByText("Reset all"));
  expect(screen.getByRole("status")).toHaveTextContent("3 of 3");
});
